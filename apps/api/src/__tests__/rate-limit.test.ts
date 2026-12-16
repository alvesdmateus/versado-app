import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import { cleanDatabase, createTestUser } from "./setup";
import { createApp } from "../app";
import { clientIp, rateLimitMiddleware } from "../middleware/rate-limit";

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

  test("password guessing on one account still stops after 5 failures", async () => {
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
  });
});
