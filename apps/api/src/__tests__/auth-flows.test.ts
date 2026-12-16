import { eq } from "drizzle-orm";
import { describe, test, expect, beforeEach, afterEach, setDefaultTimeout, spyOn } from "bun:test";
import { testRequest, cleanDatabase } from "./setup";
import { env } from "../env";
import { db } from "../db";
import { emailVerificationTokens, passwordResetTokens, refreshTokens, users } from "../db/schema";
import { LOCKOUT, clearFailedLogins, recordFailedLogin } from "../middleware/rate-limit";

// Several bcrypt rounds per test are slow on a busy machine.
setDefaultTimeout(20_000);

const EMAIL = "flows@example.com";
const PASSWORD = "Password1";

interface SentEmail {
  to: string;
  from: string;
  html: string;
}

let sent: SentEmail[];
let googleProfileStatus: number;
let googleEmailVerified: boolean;
let googleEmail: string;
let fetchSpy: ReturnType<typeof spyOn>;

/** Resend and Google are the only outside services; both are reached through fetch. */
function fakeFetch(input: unknown, init?: RequestInit): Promise<Response> {
  const url = input instanceof Request ? input.url : String(input);
  if (url.includes("resend.com")) {
    sent.push(JSON.parse(String(init?.body)) as SentEmail);
    return Promise.resolve(Response.json({ id: "email-id" }));
  }
  if (url.includes("oauth2.googleapis.com/token")) {
    return Promise.resolve(Response.json({ access_token: "google-token" }));
  }
  if (url.includes("googleapis.com/oauth2/v2/userinfo")) {
    return Promise.resolve(
      Response.json(
        { id: "google-1", email: googleEmail, verified_email: googleEmailVerified, name: "Google Learner" },
        { status: googleProfileStatus }
      )
    );
  }
  return Promise.reject(new Error(`Unexpected request to ${url}`));
}

/** Each request comes from its own address unless `ip` is given, so IP limits stay out of the way. */
function post(path: string, body?: unknown, cookie?: string, ip: string = crypto.randomUUID()) {
  return testRequest(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** The refresh cookie a response sets, as a request header value. */
function refreshCookie(res: Response): string {
  const match = (res.headers.get("set-cookie") ?? "").match(/versado_refresh_token=([^;]+)/);
  if (!match) throw new Error("no refresh cookie in the response");
  return `versado_refresh_token=${match[1]}`;
}

async function register() {
  const res = await post("/auth/register", {
    email: EMAIL,
    password: PASSWORD,
    displayName: "Flow Learner",
    acceptedTerms: true,
  });
  expect(res.status).toBe(201);
  return res;
}

const login = (password = PASSWORD, ip?: string) =>
  post("/auth/login", { email: EMAIL, password }, undefined, ip);

/** Wait for the last email, which the API sends without holding the response. */
async function emailedLink(count = 1): Promise<URL> {
  for (let i = 0; i < 100 && sent.length < count; i++) await Bun.sleep(10);
  expect(sent).toHaveLength(count);
  return new URL(sent[count - 1]!.html.match(/href="([^"]+)"/)![1]!);
}

beforeEach(async () => {
  await cleanDatabase();
  clearFailedLogins(EMAIL);
  sent = [];
  googleProfileStatus = 200;
  googleEmailVerified = true;
  googleEmail = EMAIL;
  fetchSpy = spyOn(globalThis, "fetch").mockImplementation(fakeFetch as typeof fetch);
});

afterEach(() => fetchSpy.mockRestore());

describe("email verification", () => {
  test("sign-up emails a link on the app's own host that verifies the account", async () => {
    const { accessToken } = await (await register()).json();
    const link = await emailedLink();
    expect(link.origin + link.pathname).toBe(`${env.WEB_URL}/auth/verify-email`);
    expect(sent[0]!.from).toBe(env.EMAIL_FROM);

    expect((await post("/auth/verify-email", { token: link.searchParams.get("token") })).status).toBe(200);
    const me = await testRequest("/auth/me", { headers: { Authorization: `Bearer ${accessToken}` } });
    expect((await me.json()).emailVerified).toBe(true);
  });

  test("opening the link a second time is still a success", async () => {
    await register();
    const token = (await emailedLink()).searchParams.get("token");
    await post("/auth/verify-email", { token });
    expect((await post("/auth/verify-email", { token })).status).toBe(200);
  });

  test("an expired link fails, and a resent one works", async () => {
    await register();
    const expired = (await emailedLink()).searchParams.get("token");
    await db.update(emailVerificationTokens).set({ expiresAt: new Date(Date.now() - 1000) });
    const res = await post("/auth/verify-email", { token: expired });
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("INVALID_VERIFICATION_TOKEN");

    await post("/auth/resend-verification", { email: EMAIL });
    const fresh = (await emailedLink(2)).searchParams.get("token");
    expect((await post("/auth/verify-email", { token: fresh })).status).toBe(200);
  });

  test("a link replaced by a resend no longer verifies", async () => {
    await register();
    const first = (await emailedLink()).searchParams.get("token");
    await post("/auth/resend-verification", { email: EMAIL });
    await emailedLink(2);
    expect((await post("/auth/verify-email", { token: first })).status).toBe(400);
  });
});

describe("password reset", () => {
  async function requestReset() {
    const before = sent.length;
    expect((await post("/auth/forgot-password", { email: EMAIL })).status).toBe(200);
    return emailedLink(before + 1);
  }

  const reset = (token: string | null) =>
    post("/auth/reset-password", { token, newPassword: "NewPassword2", confirmPassword: "NewPassword2" });

  test("the emailed link sets a new password and ends open sessions", async () => {
    const session = refreshCookie(await register());
    await emailedLink();
    const link = await requestReset();
    expect(link.origin + link.pathname).toBe(`${env.WEB_URL}/auth/reset-password`);

    expect((await reset(link.searchParams.get("token"))).status).toBe(200);
    expect((await login("NewPassword2")).status).toBe(200);
    expect((await login()).status).toBe(401);
    expect((await post("/auth/refresh", undefined, session)).status).toBe(401);
  });

  test("a link that expired before submit is rejected with its own code", async () => {
    await register();
    await emailedLink();
    const token = (await requestReset()).searchParams.get("token");
    await db.update(passwordResetTokens).set({ expiresAt: new Date(Date.now() - 1000) });
    const res = await reset(token);
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("INVALID_RESET_TOKEN");
  });

  test("lifts the lockout caused by guessing the old password", async () => {
    await register();
    await emailedLink();
    for (let i = 0; i < LOCKOUT.perAddress; i++) recordFailedLogin(EMAIL, "home");
    expect((await (await login(PASSWORD, "home")).json()).code).toBe("ACCOUNT_LOCKED");

    await reset((await requestReset()).searchParams.get("token"));
    expect((await login("NewPassword2", "home")).status).toBe(200);
  });

  test("answers the same for an unknown address, and sends nothing", async () => {
    const res = await post("/auth/forgot-password", { email: "nobody@example.com" });
    expect(res.status).toBe(200);
    await Bun.sleep(30);
    expect(sent).toHaveLength(0);
  });

  test("does not reveal an account when the email provider refuses", async () => {
    await register();
    await emailedLink();
    const log = spyOn(console, "error").mockImplementation(() => {});
    fetchSpy.mockImplementation((() =>
      Promise.resolve(
        Response.json({ statusCode: 403, name: "validation_error", message: "domain not verified" }, { status: 403 })
      )) as unknown as typeof fetch);
    expect((await post("/auth/forgot-password", { email: EMAIL })).status).toBe(200);
    for (let i = 0; i < 50 && log.mock.calls.length === 0; i++) await Bun.sleep(10);
    expect(String(log.mock.calls[0]?.[0])).toContain("domain not verified");
    log.mockRestore();
  });
});

describe("session renewal", () => {
  test("renewals at once all keep the session, on the same new token", async () => {
    const old = refreshCookie(await register());
    const results = await Promise.all([1, 2, 3].map(() => post("/auth/refresh", undefined, old)));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    const next = new Set(results.map(refreshCookie));
    expect(next.size).toBe(1);
    expect(next.has(old)).toBe(false);
    expect((await post("/auth/refresh", undefined, [...next][0])).status).toBe(200);
  });

  test("a response the phone never received does not sign the learner out", async () => {
    const old = refreshCookie(await register());
    await post("/auth/refresh", undefined, old); // response lost
    const retry = await post("/auth/refresh", undefined, old);
    expect(retry.status).toBe(200);
    expect((await post("/auth/refresh", undefined, refreshCookie(retry))).status).toBe(200);
  });

  test("an old token is dead once its successor has been used", async () => {
    const first = refreshCookie(await register());
    const second = refreshCookie(await post("/auth/refresh", undefined, first));
    await post("/auth/refresh", undefined, second);
    expect((await post("/auth/refresh", undefined, first)).status).toBe(401);
  });

  test("an expired token is refused", async () => {
    const cookie = refreshCookie(await register());
    await db.update(refreshTokens).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await post("/auth/refresh", undefined, cookie)).status).toBe(401);
  });
});

describe("logout", () => {
  test("revokes the session and deletes the cookie", async () => {
    const cookie = refreshCookie(await register());
    const res = await post("/auth/logout", undefined, cookie);
    expect(res.status).toBe(200);
    const header = res.headers.get("set-cookie") ?? "";
    expect(header).toContain("versado_refresh_token=;");
    expect(header).toContain("Max-Age=0");
    expect(header).toContain("Path=/auth");
    expect(header).toContain("SameSite=");
    expect((await post("/auth/refresh", undefined, cookie)).status).toBe(401);
  });

  test("also ends a renewal that overtook it", async () => {
    const old = refreshCookie(await register());
    const next = refreshCookie(await post("/auth/refresh", undefined, old));
    await post("/auth/logout", undefined, old);
    expect((await post("/auth/refresh", undefined, next)).status).toBe(401);
    expect((await post("/auth/refresh", undefined, old)).status).toBe(401);
  });

  test("leaves nothing alive when it races a renewal", async () => {
    const old = refreshCookie(await register());
    await Promise.all([post("/auth/refresh", undefined, old), post("/auth/logout", undefined, old)]);
    const rows = await db.select().from(refreshTokens);
    expect(rows.filter((row) => row.revokedAt === null)).toHaveLength(0);
  });
});

describe("Google sign-in", () => {
  beforeEach(() => {
    env.GOOGLE_CLIENT_ID = "test-client";
    env.GOOGLE_CLIENT_SECRET = "test-secret";
  });
  afterEach(() => {
    env.GOOGLE_CLIENT_ID = "";
    env.GOOGLE_CLIENT_SECRET = "";
  });

  async function start() {
    const res = await testRequest("/auth/google");
    const url = new URL((await res.json()).url);
    const cookie = (res.headers.get("set-cookie") ?? "").split(";")[0]!;
    return { state: url.searchParams.get("state")!, cookie, url };
  }

  const callback = (query: string, cookie = "") =>
    testRequest(`/auth/google/callback?${query}`, { headers: { Cookie: cookie } });

  test("returns to the app's callback with a token and a session cookie", async () => {
    const { state, cookie, url } = await start();
    expect(url.searchParams.get("redirect_uri")).toBe(`${env.API_URL}/auth/google/callback`);

    const res = await callback(`code=abc&state=${state}`, cookie);
    expect(res.status).toBe(302);
    const target = new URL(res.headers.get("location")!);
    expect(target.origin + target.pathname).toBe(`${env.WEB_URL}/auth/callback`);

    const token = new URLSearchParams(target.hash.slice(1)).get("token");
    const me = await testRequest("/auth/me", { headers: { Authorization: `Bearer ${token}` } });
    expect((await me.json()).email).toBe(EMAIL);
    expect((await post("/auth/refresh", undefined, refreshCookie(res))).status).toBe(200);
  });

  /** Sign in with Google and return the response and the profile it signed in to. */
  async function signIn() {
    const { state, cookie } = await start();
    const res = await callback(`code=abc&state=${state}`, cookie);
    const token = new URL(res.headers.get("location")!).hash.replace("#token=", "");
    const me = await testRequest("/auth/me", { headers: { Authorization: `Bearer ${token}` } });
    return { res, profile: await me.json() };
  }

  test("linking an account with an unproven email shuts out whoever registered it", async () => {
    const registered = await register();
    const { user } = await registered.clone().json();
    await emailedLink();
    await post("/auth/forgot-password", { email: EMAIL });
    const resetToken = (await emailedLink(2)).searchParams.get("token");

    const { res, profile } = await signIn();
    expect(profile.id).toBe(user.id);
    expect(profile.emailVerified).toBe(true);

    const oldLogin = await login();
    expect(oldLogin.status).toBe(401);
    expect((await oldLogin.json()).code).toBe("OAUTH_ONLY_ACCOUNT");
    expect((await post("/auth/refresh", undefined, refreshCookie(registered))).status).toBe(401);
    const reset = { token: resetToken, newPassword: "NewPassword2", confirmPassword: "NewPassword2" };
    expect((await post("/auth/reset-password", reset)).status).toBe(400);
    const [verification] = await db.select().from(emailVerificationTokens);
    expect(verification!.usedAt).not.toBeNull();

    // The Google session itself stays, and a new password can be created.
    expect((await post("/auth/refresh", undefined, refreshCookie(res))).status).toBe(200);
    await post("/auth/forgot-password", { email: EMAIL });
    const token = (await emailedLink(3)).searchParams.get("token");
    expect((await post("/auth/reset-password", { ...reset, token })).status).toBe(200);
    expect((await login("NewPassword2")).status).toBe(200);
  });

  test("linking a verified account keeps its password and sessions", async () => {
    const registered = await register();
    const { user } = await registered.clone().json();
    await post("/auth/verify-email", { token: (await emailedLink()).searchParams.get("token") });

    const { profile } = await signIn();
    expect(profile.id).toBe(user.id);
    expect(profile.emailVerified).toBe(true);
    expect((await login()).status).toBe(200);
    expect((await post("/auth/refresh", undefined, refreshCookie(registered))).status).toBe(200);
  });

  test("a later Google sign-in keeps a password created after linking", async () => {
    await register();
    await emailedLink();
    await signIn();
    await post("/auth/forgot-password", { email: EMAIL });
    const token = (await emailedLink(2)).searchParams.get("token");
    await post("/auth/reset-password", { token, newPassword: "NewPassword2", confirmPassword: "NewPassword2" });

    await signIn();
    expect((await login("NewPassword2")).status).toBe(200);
  });

  test("an old session renewing while the account is linked does not survive", async () => {
    const old = refreshCookie(await register());
    const { state, cookie } = await start();
    const [, linked] = await Promise.all([
      post("/auth/refresh", undefined, old),
      callback(`code=abc&state=${state}`, cookie),
    ]);
    const open = (await db.select().from(refreshTokens)).filter((row) => row.revokedAt === null);
    expect(open).toHaveLength(1);
    expect((await post("/auth/refresh", undefined, refreshCookie(linked))).status).toBe(200);
  });

  describe("on an account linked before linking proved the email", () => {
    /** An account in the state the old linking left behind: both ways in, email unproven. */
    async function registerLinked() {
      const res = await register();
      const { user } = await res.clone().json();
      await emailedLink();
      await db.update(users).set({ googleId: "google-1" }).where(eq(users.id, user.id));
      return { id: user.id as string, session: refreshCookie(res) };
    }

    async function setPasswordByEmail(newPassword: string) {
      const before = sent.length;
      expect((await post("/auth/forgot-password", { email: EMAIL })).status).toBe(200);
      const token = (await emailedLink(before + 1)).searchParams.get("token");
      const res = await post("/auth/reset-password", { token, newPassword, confirmPassword: newPassword });
      expect(res.status).toBe(200);
    }

    const account = async () => (await db.select().from(users))[0]!;

    test("the next sign-in shuts out the old password and sessions, and proves the email", async () => {
      const { id, session } = await registerLinked();
      await post("/auth/forgot-password", { email: EMAIL });
      const resetToken = (await emailedLink(2)).searchParams.get("token");

      const { res, profile } = await signIn();
      expect(profile.id).toBe(id);
      expect(profile.emailVerified).toBe(true);
      expect((await (await login()).json()).code).toBe("OAUTH_ONLY_ACCOUNT");
      expect((await post("/auth/refresh", undefined, session)).status).toBe(401);
      const reset = { token: resetToken, newPassword: "NewPassword2", confirmPassword: "NewPassword2" };
      expect((await post("/auth/reset-password", reset)).status).toBe(400);
      expect((await db.select().from(emailVerificationTokens))[0]!.usedAt).not.toBeNull();
      expect((await post("/auth/refresh", undefined, refreshCookie(res))).status).toBe(200);
    });

    test("a password created with the reset email works, and later sign-ins keep it", async () => {
      await registerLinked();
      await signIn();
      await setPasswordByEmail("NewPassword2");
      const loggedIn = await login("NewPassword2");
      expect(loggedIn.status).toBe(200);

      const before = await account();
      await signIn();
      expect(await account()).toEqual(before);
      expect((await login("NewPassword2")).status).toBe(200);
      expect((await post("/auth/refresh", undefined, refreshCookie(loggedIn))).status).toBe(200);
    });

    test("a verified account keeps its password and sessions", async () => {
      const { session } = await registerLinked();
      await db.update(users).set({ emailVerified: true });
      const before = await account();
      await signIn();
      expect(await account()).toEqual(before);
      expect((await login()).status).toBe(200);
      expect((await post("/auth/refresh", undefined, session)).status).toBe(200);
    });

    test("two sign-ins at once both stay signed in, and the old session does not", async () => {
      const { session } = await registerLinked();
      const [first, second] = await Promise.all([signIn(), signIn()]);
      for (const { res, profile } of [first, second]) {
        expect(profile.emailVerified).toBe(true);
        expect((await post("/auth/refresh", undefined, refreshCookie(res))).status).toBe(200);
      }
      expect((await post("/auth/refresh", undefined, session)).status).toBe(401);
      expect((await account()).passwordHash).toBeNull();
    });

    test("a Google email that differs only in case is the same address", async () => {
      await registerLinked();
      googleEmail = "Flows@Example.com";
      expect((await signIn()).profile.emailVerified).toBe(true);
    });

    test("a different Google email proves nothing, so the account is left alone", async () => {
      const { id, session } = await registerLinked();
      googleEmail = "moved@example.com";
      const before = await account();
      const { profile } = await signIn();
      expect(profile.id).toBe(id);
      expect(profile.email).toBe(EMAIL);
      expect(profile.emailVerified).toBe(false);
      expect(await account()).toEqual(before);
      expect((await login()).status).toBe(200);
      expect((await post("/auth/refresh", undefined, session)).status).toBe(200);
    });
  });

  test("refuses a Google email that Google has not verified", async () => {
    const registered = await register();
    googleEmailVerified = false;
    const { state, cookie } = await start();
    const res = await callback(`code=abc&state=${state}`, cookie);
    expect(res.headers.get("location")).toBe(`${env.WEB_URL}/auth/callback?error=oauth_email_unverified`);
    expect(res.headers.get("set-cookie") ?? "").not.toContain("versado_refresh_token");

    // The account with that address is untouched.
    expect((await login()).status).toBe(200);
    expect((await post("/auth/refresh", undefined, refreshCookie(registered))).status).toBe(200);
  });

  test("every failure lands on the callback page with its reason", async () => {
    const { state, cookie } = await start();
    const target = async (query: string, withCookie = cookie) =>
      (await callback(query, withCookie)).headers.get("location");
    const reason = (code: string) => `${env.WEB_URL}/auth/callback?error=${code}`;

    expect(await target("error=access_denied")).toBe(reason("oauth_denied"));
    expect(await target(`code=abc&state=${state}`, "")).toBe(reason("oauth_state_mismatch"));
    expect(await target(`state=${state}`)).toBe(reason("oauth_no_code"));
    googleProfileStatus = 500;
    expect(await target(`code=abc&state=${state}`)).toBe(reason("oauth_profile_failed"));
  });
});

describe("CORS", () => {
  const preflight = (origin: string) =>
    testRequest("/auth/refresh", {
      method: "OPTIONS",
      headers: { Origin: origin, "Access-Control-Request-Method": "POST" },
    });

  // The Android app is a Trusted Web Activity: its requests carry the website's origin.
  test("accepts the web app's origin with credentials, and no other", async () => {
    const own = await preflight(env.WEB_URL);
    expect(own.headers.get("access-control-allow-origin")).toBe(env.WEB_URL);
    expect(own.headers.get("access-control-allow-credentials")).toBe("true");
    expect((await preflight("https://example.com")).headers.get("access-control-allow-origin")).not.toBe(
      "https://example.com"
    );
  });
});
