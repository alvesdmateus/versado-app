import { Hono } from "hono";
import { setCookie, getCookie, deleteCookie } from "hono/cookie";
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  resendVerificationSchema,
} from "@versado/validation";
import { REFRESH_TOKEN_COOKIE, REFRESH_TOKEN_EXPIRY } from "@versado/auth";
import {
  RATE_LIMITS,
  clientIp,
  rateLimitMiddleware,
  isAccountLocked,
  recordFailedLogin,
  clearFailedLogins,
} from "../middleware/rate-limit";
import { authMiddleware } from "../middleware/auth";
import * as authService from "../services/auth-service";
import { AppError } from "../middleware/error-handler";
import { validate } from "../lib/validate";
import { env } from "../env";

export const authRoutes = new Hono();

// Stricter rate limiting for auth endpoints
// Session endpoints (/me, /refresh, /logout) run on every page load, so they get a
// general limit; the strict brute-force limit only guards credential/token guesses.
// Session endpoints cost two calls per page load and are shared by everyone behind one IP
// (a school or office network), so they get a separate, larger budget; tripping it would
// otherwise look like an expired session to the app.
const SESSION_PATHS = new Set(["me", "refresh", "logout"]);
const sessionLimit = rateLimitMiddleware(RATE_LIMITS.sessionPerIp, 60_000);
const generalLimit = rateLimitMiddleware(RATE_LIMITS.authPerIp, 60_000);
authRoutes.use("*", (c, next) => {
  const last = c.req.path.replace(/\/+$/, "").split("/").pop() ?? "";
  return (SESSION_PATHS.has(last) ? sessionLimit : generalLimit)(c, next);
});
const credentialLimit = rateLimitMiddleware(RATE_LIMITS.credentialsPerIp, 60_000);
authRoutes.use("/login", credentialLimit);
authRoutes.use("/reset-password", credentialLimit);
authRoutes.use("/verify-email", credentialLimit);

const isProd = env.NODE_ENV === "production";
const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: isProd,
  // Cross-domain (Vercel frontend + Render API): must use None in production
  sameSite: isProd ? "None" : "Strict",
  path: "/auth",
} as const;

function setRefreshCookie(c: any, refreshToken: string) {
  setCookie(c, REFRESH_TOKEN_COOKIE, refreshToken, {
    ...REFRESH_COOKIE_OPTIONS,
    maxAge: REFRESH_TOKEN_EXPIRY,
  });
}

function clearRefreshCookie(c: any) {
  // Same attributes as when it was set, or a cross-site response cannot delete it.
  deleteCookie(c, REFRESH_TOKEN_COOKIE, REFRESH_COOKIE_OPTIONS);
}

async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return true;

  const res = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        secret: env.TURNSTILE_SECRET_KEY,
        response: token,
        remoteip: ip,
      }),
    }
  );
  const data = (await res.json()) as { success: boolean };
  return data.success;
}

async function requireTurnstile(c: any, body: any): Promise<void> {
  if (!env.TURNSTILE_SECRET_KEY) return;

  const turnstileToken = body.turnstileToken as string | undefined;
  if (!turnstileToken) {
    throw new AppError(400, "CAPTCHA verification required", "TURNSTILE_REQUIRED");
  }

  const valid = await verifyTurnstile(turnstileToken, clientIp(c));
  if (!valid) {
    throw new AppError(400, "CAPTCHA verification failed", "TURNSTILE_FAILED");
  }
}

authRoutes.post(
  "/register",
  rateLimitMiddleware(RATE_LIMITS.registerPerIp, 60_000),
  async (c) => {
    const body = await c.req.json();
    const { email, password, displayName } = validate(registerSchema, body);

    await requireTurnstile(c, body);

    const { auth, refreshToken } = await authService.register(
      email,
      password,
      displayName
    );

    setRefreshCookie(c, refreshToken);
    return c.json(auth, 201);
  }
);

authRoutes.post("/login", async (c) => {
  const body = await c.req.json();
  const { email, password } = validate(loginSchema, body);

  // Check account lockout
  const ip = clientIp(c);
  const lockout = isAccountLocked(email, ip);
  if (lockout.locked) {
    c.header("Retry-After", String(lockout.retryAfterSeconds));
    return c.json(
      {
        error: "Account temporarily locked due to too many failed login attempts. Try again later.",
        code: "ACCOUNT_LOCKED",
        retryAfterSeconds: lockout.retryAfterSeconds,
      },
      429
    );
  }

  try {
    const { auth, refreshToken } = await authService.login(email, password);
    clearFailedLogins(email, ip);
    setRefreshCookie(c, refreshToken);
    return c.json(auth);
  } catch (error) {
    if (error instanceof AppError && error.code === "INVALID_CREDENTIALS") {
      recordFailedLogin(email, ip);
    }
    throw error;
  }
});

authRoutes.post("/refresh", async (c) => {
  const token = getCookie(c, REFRESH_TOKEN_COOKIE);
  if (!token) {
    throw new AppError(401, "No refresh token provided", "NO_REFRESH_TOKEN");
  }

  const { accessToken, refreshToken } = await authService.refresh(token);

  setRefreshCookie(c, refreshToken);
  return c.json({ accessToken });
});

authRoutes.post("/logout", async (c) => {
  const token = getCookie(c, REFRESH_TOKEN_COOKIE);
  if (token) {
    await authService.logout(token);
  }

  clearRefreshCookie(c);
  return c.json({ success: true });
});

authRoutes.post(
  "/forgot-password",
  rateLimitMiddleware(RATE_LIMITS.emailPerIp, 60_000),
  async (c) => {
    const body = await c.req.json();
    const { email } = validate(forgotPasswordSchema, body);

    await requireTurnstile(c, body);

    await authService.forgotPassword(email);
    return c.json({ success: true });
  }
);

authRoutes.post("/reset-password", async (c) => {
  const body = await c.req.json();
  const { token, newPassword } = validate(resetPasswordSchema, body);
  const email = await authService.resetPassword(token, newPassword);
  // Whoever forgot their password may have locked the account guessing it.
  clearFailedLogins(email);
  return c.json({ success: true });
});

authRoutes.post("/verify-email", async (c) => {
  const body = await c.req.json();
  const { token } = validate(verifyEmailSchema, body);
  await authService.verifyEmail(token);
  return c.json({ success: true });
});

authRoutes.post(
  "/resend-verification",
  rateLimitMiddleware(RATE_LIMITS.emailPerIp, 60_000),
  async (c) => {
    const body = await c.req.json();
    const { email } = validate(resendVerificationSchema, body);
    await authService.resendVerificationEmail(email);
    return c.json({ success: true });
  }
);

// Google OAuth
authRoutes.get("/google", (c) => {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new AppError(501, "Google OAuth is not configured", "OAUTH_NOT_CONFIGURED");
  }

  const state = crypto.randomUUID();

  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `${env.API_URL}/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    access_type: "online",
    prompt: "select_account",
  });

  setCookie(c, "oauth_state", state, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "Lax",
    maxAge: 600,
    path: "/auth/google",
  });

  return c.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` });
});

authRoutes.get("/google/callback", async (c) => {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return c.redirect(`${env.WEB_URL}/auth/callback?error=oauth_not_configured`);
  }

  const code = c.req.query("code");
  const state = c.req.query("state");
  const error = c.req.query("error");
  const storedState = getCookie(c, "oauth_state");

  deleteCookie(c, "oauth_state", { path: "/auth/google" });

  if (error) {
    return c.redirect(`${env.WEB_URL}/auth/callback?error=oauth_denied`);
  }

  if (!state || state !== storedState) {
    return c.redirect(`${env.WEB_URL}/auth/callback?error=oauth_state_mismatch`);
  }

  if (!code) {
    return c.redirect(`${env.WEB_URL}/auth/callback?error=oauth_no_code`);
  }

  try {
    // Exchange authorization code for tokens
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${env.API_URL}/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return c.redirect(`${env.WEB_URL}/auth/callback?error=oauth_token_failed`);
    }

    const tokenData = (await tokenRes.json()) as { access_token: string };

    // Fetch user profile from Google
    const profileRes = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      { headers: { Authorization: `Bearer ${tokenData.access_token}` } }
    );

    if (!profileRes.ok) {
      return c.redirect(`${env.WEB_URL}/auth/callback?error=oauth_profile_failed`);
    }

    const googleProfile = (await profileRes.json()) as {
      id: string;
      email: string;
      verified_email?: boolean;
      name: string;
      picture?: string;
    };

    // Signing in links by email, so the address must be proven. Google documents the field
    // as true by default; only an explicit false is a refusal.
    if (googleProfile.verified_email === false) {
      return c.redirect(`${env.WEB_URL}/auth/callback?error=oauth_email_unverified`);
    }

    const { auth, refreshToken } = await authService.findOrCreateGoogleUser(
      googleProfile.id,
      googleProfile.email,
      googleProfile.name,
      googleProfile.picture ?? null
    );

    setRefreshCookie(c, refreshToken);

    // Pass access token via URL fragment (not visible to server on redirect)
    return c.redirect(
      `${env.WEB_URL}/auth/callback#token=${auth.accessToken}`
    );
  } catch (err) {
    console.error("Google sign-in failed:", err);
    return c.redirect(`${env.WEB_URL}/auth/callback?error=oauth_failed`);
  }
});


// Get current user profile (protected)
authRoutes.get("/me", authMiddleware(), async (c) => {
  const user = c.get("user");
  const profile = await authService.getUserProfile(user.id);
  if (!profile) {
    throw new AppError(404, "User not found", "USER_NOT_FOUND");
  }
  return c.json(profile);
});
