import type { Context, Next } from "hono";
import { env } from "../env";

interface RateLimitWindow {
  count: number;
  resetAt: number;
}

interface RateLimitOptions {
  maxRequests?: number;
  windowMs?: number;
  keyExtractor?: (c: Context) => string;
}

/**
 * Requests per minute, sized for a closed test: 20 people who may all share one Wi-Fi, and so
 * one IP address. Opening the app and finishing one lesson takes 2 auth calls and about 27 API
 * calls, so even if all 20 did it inside the same minute the address would send 540. See
 * docs/runbook-production.md.
 */
export const RATE_LIMITS = {
  /** All /api traffic from one address. */
  apiPerIp: 1200,
  /** All /api traffic from one account. This is the limit that stops a runaway client. */
  apiPerUser: 200,
  /** /auth/me, /refresh and /logout: two calls per app open. */
  sessionPerIp: 240,
  /** Every other /auth call, Google sign-in included (two calls each). */
  authPerIp: 120,
  /** Password and token guesses. See also LOCKOUT. */
  credentialsPerIp: 30,
  registerPerIp: 20,
  /** Endpoints that send an email. */
  emailPerIp: 10,
  /** Sample-lesson counts per hour: a class of 20 on one Wi-Fi sends 60. */
  visitsPerIpPerHour: 60,
} as const;

const windows = new Map<string, RateLimitWindow>();
let ipLimiterSeq = 0;

// --- Account Lockout ---

interface FailedLogins {
  count: number;
  expiresAt: number;
}

/**
 * Wrong passwords per account and caller address. An address is stopped after 5, so nobody can
 * lock the owner out from somewhere else. The total per account is a backstop for guessing
 * spread over many addresses; one address cannot reach it alone.
 */
const failedLogins = new Map<string, Map<string, FailedLogins>>();
export const LOCKOUT = {
  perAddress: 5,
  perAccount: 50,
  durationMs: 15 * 60 * 1000,
} as const;

export function isAccountLocked(
  email: string,
  ip: string
): { locked: boolean; retryAfterSeconds?: number } {
  const now = Date.now();
  const byAddress = failedLogins.get(email.toLowerCase());
  const live = [...(byAddress?.values() ?? [])].filter((entry) => entry.expiresAt > now);
  const own = byAddress?.get(ip);

  let until: number | null = null;
  if (own && own.expiresAt > now && own.count >= LOCKOUT.perAddress) {
    until = own.expiresAt;
  } else if (live.reduce((sum, entry) => sum + entry.count, 0) >= LOCKOUT.perAccount) {
    until = Math.min(...live.map((entry) => entry.expiresAt));
  }
  return until === null
    ? { locked: false }
    : { locked: true, retryAfterSeconds: Math.ceil((until - now) / 1000) };
}

export function recordFailedLogin(email: string, ip: string): void {
  const key = email.toLowerCase();
  const now = Date.now();
  const byAddress = failedLogins.get(key) ?? new Map<string, FailedLogins>();
  const entry = byAddress.get(ip);
  const count = entry && entry.expiresAt > now ? entry.count + 1 : 1;
  byAddress.set(ip, { count, expiresAt: now + LOCKOUT.durationMs });
  failedLogins.set(key, byAddress);
}

/** Forgets the failures from one address, or from every address when none is given. */
export function clearFailedLogins(email: string, ip?: string): void {
  const key = email.toLowerCase();
  if (ip === undefined) failedLogins.delete(key);
  else failedLogins.get(key)?.delete(ip);
}

// Clean up expired entries periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, window] of windows) {
    if (window.resetAt < now) {
      windows.delete(key);
    }
  }
  for (const [email, byAddress] of failedLogins) {
    for (const [ip, entry] of byAddress) {
      if (entry.expiresAt <= now) byAddress.delete(ip);
    }
    if (byAddress.size === 0) failedLogins.delete(email);
  }
}, 60_000);

let warnedAboutFallback = false;

/**
 * The caller's own address. Render's traffic arrives through Cloudflare, which sets
 * CF-Connecting-IP and answers 403 to a caller who sends their own (checked 2026-12-15).
 * X-Forwarded-For is a fallback only: it gains a different proxy address from one request to
 * the next, so the whole header is useless as a key, and a caller can forge its first entry.
 */
export function clientIp(c: Context): string {
  const trusted = c.req.header("cf-connecting-ip")?.trim();
  if (trusted) return trusted;

  if (env.NODE_ENV === "production" && !warnedAboutFallback) {
    warnedAboutFallback = true;
    console.warn("[rate-limit] CF-Connecting-IP is missing: IP limits can be bypassed with a forged X-Forwarded-For");
  }
  return (
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
    c.req.header("x-real-ip")?.trim() ||
    "unknown"
  );
}

export function rateLimitMiddleware(
  optionsOrMax: RateLimitOptions | number = 100,
  windowMsParam?: number
) {
  const options: RateLimitOptions =
    typeof optionsOrMax === "number"
      ? { maxRequests: optionsOrMax, windowMs: windowMsParam }
      : optionsOrMax;

  const maxRequests = options.maxRequests ?? 100;
  const windowMs = options.windowMs ?? 60_000;
  const keyExtractor = options.keyExtractor;
  // IP-keyed limiters share the `windows` map, so each instance needs its own
  // namespace; otherwise e.g. API traffic counts against the register limit.
  const ipScope = `ip${++ipLimiterSeq}:`;

  return async (c: Context, next: Next) => {
    const key = keyExtractor ? keyExtractor(c) : ipScope + clientIp(c);
    const now = Date.now();
    const window = windows.get(key);

    if (!window || window.resetAt < now) {
      windows.set(key, { count: 1, resetAt: now + windowMs });
    } else if (window.count >= maxRequests) {
      const retryAfter = Math.ceil((window.resetAt - now) / 1000);
      c.header("Retry-After", String(retryAfter));
      c.header("X-RateLimit-Limit", String(maxRequests));
      c.header("X-RateLimit-Remaining", "0");
      c.header("X-RateLimit-Reset", String(Math.ceil(window.resetAt / 1000)));
      return c.json({ error: "Too many requests" }, 429);
    } else {
      window.count++;
    }

    await next();

    // Set rate limit headers on successful responses
    const current = windows.get(key);
    if (current) {
      c.header("X-RateLimit-Limit", String(maxRequests));
      c.header("X-RateLimit-Remaining", String(Math.max(0, maxRequests - current.count)));
      c.header("X-RateLimit-Reset", String(Math.ceil(current.resetAt / 1000)));
    }
  };
}
