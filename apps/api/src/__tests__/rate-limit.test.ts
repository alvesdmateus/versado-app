import { describe, expect, test, setDefaultTimeout } from "bun:test";
import { Hono } from "hono";
import { cleanDatabase, createTestUser } from "./setup";
import { createApp } from "../app";
import {
  clearFailedLogins,
  clientIp,
  isAccountLocked,
  LOCKOUT,
  rateLimitMiddleware,
  recordFailedLogin,
} from "../middleware/rate-limit";

// Several bcrypt rounds per test are slow on a busy machine.
setDefaultTimeout(20_000);

const ipApp = new Hono().get("/", (c) => c.text(clientIp(c)));
const ipFor = async (headers: Record<string, string>) => (await ipApp.request("/", { headers })).text();

describe("clientIp", () => {
  test("prefers the address Cloudflare sets over one the caller can forge", async () => {
    expect(await ipFor({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "1.2.3.4, 10.0.0.1" })).toBe("203.0.113.7");
  });

  test("falls back to the first address of X-Forwarded-For, never the whole chain", async () => {
    expect(await ipFor({ "x-forwarded-for": "203.0.113.7, 172.68.0.1, 10.0.0.9" })).toBe("203.0.113.7");
    expect(await ipFor({})).toBe("unknown");
  });
});

describe("rateLimitMiddleware", () => {
  test("counts one caller together when the proxy part of the chain changes", async () => {
    const app = new Hono();
    app.use("*", rateLimitMiddleware(2, 60_000));
    app.get("/", (c) => c.text("ok"));
    const statuses: number[] = [];
    for (const proxy of ["172.68.0.1", "172.68.0.2", "172.68.0.3"]) {
      const res = await app.request("/", { headers: { "x-forwarded-for": `203.0.113.50, ${proxy}` } });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([200, 200, 429]);
  });
});

describe("a forged X-Forwarded-For", () => {
  test("does not buy more requests", async () => {
    const app = new Hono();
    app.use("*", rateLimitMiddleware(2, 60_000));
    app.get("/", (c) => c.text("ok"));
    const statuses: number[] = [];
    for (const forged of ["1.1.1.1", "2.2.2.2", "3.3.3.3"]) {
      const headers = { "cf-connecting-ip": "203.0.113.60", "x-forwarded-for": `${forged}, 203.0.113.60` };
      statuses.push((await app.request("/", { headers })).status);
    }
    expect(statuses).toEqual([200, 200, 429]);
  });
});

describe("account lockout", () => {
  const fail = (email: string, ip: string, times: number) => {
    for (let i = 0; i < times; i++) recordFailedLogin(email, ip);
  };

  test("stops the guessing address and leaves the owner's address alone", () => {
    fail("Owner@example.com", "stranger", LOCKOUT.perAddress);
    expect(isAccountLocked("owner@example.com", "stranger").locked).toBe(true);
    expect(isAccountLocked("owner@example.com", "stranger").retryAfterSeconds).toBeGreaterThan(0);
    expect(isAccountLocked("owner@example.com", "home").locked).toBe(false);
  });

  test("stops guessing spread over many addresses", () => {
    const addresses = LOCKOUT.perAccount / LOCKOUT.perAddress;
    for (let i = 0; i < addresses; i++) {
      expect(isAccountLocked("spread@example.com", "fresh").locked).toBe(false);
      fail("spread@example.com", `bot-${i}`, LOCKOUT.perAddress);
    }
    expect(isAccountLocked("spread@example.com", "fresh").locked).toBe(true);
  });

  test("a sign-in clears its own address; a password reset clears them all", () => {
    fail("reset@example.com", "stranger", LOCKOUT.perAddress);
    fail("reset@example.com", "home", LOCKOUT.perAddress);
    clearFailedLogins("reset@example.com", "home");
    expect(isAccountLocked("reset@example.com", "home").locked).toBe(false);
    expect(isAccountLocked("reset@example.com", "stranger").locked).toBe(true);
    clearFailedLogins("reset@example.com");
    expect(isAccountLocked("reset@example.com", "stranger").locked).toBe(false);
  });
});

describe("20 testers on one Wi-Fi", () => {
  const wifi = { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.99" };
  const testers = Array.from({ length: 20 }, (_, i) => i);

  test("can all sign in and start a lesson within the same minute", async () => {
    await cleanDatabase();
    const app = createApp();
    const { token } = await createTestUser();

    const logins = await Promise.all(
      testers.map((i) =>
        app.request("/auth/login", {
          method: "POST",
          headers: wifi,
          body: JSON.stringify({ email: `tester-${i}@example.com`, password: "Password1" }),
        })
      )
    );
    expect(logins.map((r) => r.status)).not.toContain(429);

    // Opening the app and finishing a lesson takes about 27 API calls. No token is sent: the address
    // limit runs before sign-in is checked, so 401 means the request was let through.
    const calls = await Promise.all(
      testers.flatMap(() => Array.from({ length: 27 }, () => app.request("/api/learn/tracks", { headers: wifi })))
    );
    expect(new Set(calls.map((r) => r.status))).toEqual(new Set([401]));
    const me = await app.request("/auth/me", { headers: { ...wifi, Authorization: `Bearer ${token}` } });
    expect(me.status).toBe(200);
  });

  test("password guessing on one account stops after 5 failures, and the owner can still sign in", async () => {
    await cleanDatabase();
    const app = createApp();
    const { user } = await createTestUser();
    const guess = () =>
      app.request("/auth/login", {
        method: "POST",
        headers: wifi,
        body: JSON.stringify({ email: user.email, password: "WrongPass1" }),
      });
    for (let i = 0; i < 5; i++) expect((await guess()).status).toBe(401);
    const blocked = await guess();
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).code).toBe("ACCOUNT_LOCKED");

    const owner = await app.request("/auth/login", {
      method: "POST",
      headers: { ...wifi, "x-forwarded-for": "198.51.100.20" },
      body: JSON.stringify({ email: user.email, password: "Password1" }),
    });
    expect(owner.status).toBe(200);
  });
});
