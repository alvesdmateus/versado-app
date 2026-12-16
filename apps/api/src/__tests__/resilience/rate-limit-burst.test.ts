import { describe, test, expect, beforeEach } from "bun:test";
import { cleanDatabase, createTestUser } from "../setup";
import { createApp } from "../../app";
import { RATE_LIMITS } from "../../middleware/rate-limit";

describe("Rate Limit Burst Resilience", () => {
  beforeEach(async () => {
    await cleanDatabase();
  });

  test("login attempts are limited per IP", async () => {
    const app = createApp();
    const ip = `burst-${crypto.randomUUID()}`;

    // Five more rapid requests than the limit, from the same IP
    const results = await Promise.all(
      Array.from({ length: RATE_LIMITS.credentialsPerIp + 5 }, (_, i) =>
        app.request("/auth/login", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": ip,
          },
          body: JSON.stringify({
            email: `test-${i}@example.com`, // distinct, so the account lockout stays out of it
            password: "pass",
          }),
        })
      )
    );

    const statuses = results.map((r) => r.status);
    const successCount = statuses.filter((s) => s !== 429).length;
    const rateLimitedCount = statuses.filter((s) => s === 429).length;

    expect(successCount).toBe(RATE_LIMITS.credentialsPerIp);
    expect(rateLimitedCount).toBe(5);

    // Rate limited responses should have Retry-After header
    for (const res of results) {
      if (res.status === 429) {
        expect(res.headers.get("Retry-After")).toBeDefined();
      }
    }
  });

  test("API requests are limited per account", async () => {
    const { token } = await createTestUser();
    const app = createApp();
    const ip = `api-burst-${crypto.randomUUID()}`;

    const results = await Promise.all(
      Array.from({ length: RATE_LIMITS.apiPerUser + 5 }, () =>
        app.request("/api/decks", {
          headers: {
            Authorization: `Bearer ${token}`,
            "x-forwarded-for": ip,
          },
        })
      )
    );

    const statuses = results.map((r) => r.status);
    const successCount = statuses.filter((s) => s === 200).length;
    const rateLimitedCount = statuses.filter((s) => s === 429).length;

    expect(successCount).toBe(RATE_LIMITS.apiPerUser);
    expect(rateLimitedCount).toBe(5);
  });

  test("IP limiters keep separate counters (API traffic does not throttle auth)", async () => {
    const { token } = await createTestUser();
    const app = createApp();
    const ip = `shared-${crypto.randomUUID()}`;

    for (let i = 0; i < RATE_LIMITS.registerPerIp + 5; i++) {
      const res = await app.request("/api/decks", {
        headers: { Authorization: `Bearer ${token}`, "x-forwarded-for": ip },
      });
      expect(res.status).toBe(200);
    }

    const register = await app.request("/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({
        email: `fresh-${crypto.randomUUID()}@example.com`,
        password: "Password123!",
        displayName: "Fresh",
      }),
    });
    expect(register.status).not.toBe(429);
  });

  test("session endpoints are not held to the credential limit", async () => {
    const { token } = await createTestUser();
    const app = createApp();
    const ip = `session-${crypto.randomUUID()}`;

    for (let i = 0; i < RATE_LIMITS.credentialsPerIp + 5; i++) {
      const res = await app.request("/auth/me", {
        headers: { Authorization: `Bearer ${token}`, "x-forwarded-for": ip },
      });
      expect(res.status).toBe(200);
    }
  });
});
