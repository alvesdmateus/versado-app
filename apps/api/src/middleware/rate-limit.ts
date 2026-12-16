import type { Context, Next } from "hono";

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
  /** Password and token guesses. Each account also locks after 5 failed logins. */
  credentialsPerIp: 30,
  registerPerIp: 20,
  /** Endpoints that send an email. */
  emailPerIp: 10,
} as const;

const windows = new Map<string, RateLimitWindow>();
let ipLimiterSeq = 0;

// --- Account Lockout ---

interface LockoutEntry {
  failedAttempts: number;
  lockedUntil: number | null;
}

const lockouts = new Map<string, LockoutEntry>();
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes

export function isAccountLocked(email: string): { locked: boolean; retryAfterSeconds?: number } {
  const entry = lockouts.get(email.toLowerCase());
  if (!entry?.lockedUntil) return { locked: false };
  const now = Date.now();
  if (entry.lockedUntil < now) {
    lockouts.delete(email.toLowerCase());
    return { locked: false };
  }
  return {
    locked: true,
    retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000),
  };
}

export function recordFailedLogin(email: string): void {
  const key = email.toLowerCase();
  const entry = lockouts.get(key) ?? { failedAttempts: 0, lockedUntil: null };
  entry.failedAttempts += 1;
  if (entry.failedAttempts >= MAX_FAILED_ATTEMPTS) {
    entry.lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
  }
  lockouts.set(key, entry);
}

export function clearFailedLogins(email: string): void {
  lockouts.delete(email.toLowerCase());
}

// Clean up expired entries periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, window] of windows) {
    if (window.resetAt < now) {
      windows.delete(key);
    }
  }
  for (const [key, entry] of lockouts) {
    if (entry.lockedUntil && entry.lockedUntil < now) {
      lockouts.delete(key);
    }
  }
}, 60_000);

/**
 * The caller's own address. Render sits behind Cloudflare, which sets CF-Connecting-IP itself
 * and discards any value the caller sends. X-Forwarded-For is only a fallback: it is a list
 * that gains a different proxy address from one request to the next, so the whole header must
 * never be used as a key, and its first entry can be forged by the caller.
 */
export function clientIp(c: Context): string {
  return (
    c.req.header("cf-connecting-ip")?.trim() ||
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
  // namespace; otherwise e.g. API traffic counts against the 3/min register limit.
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
