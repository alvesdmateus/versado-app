import { describe, expect, test } from "bun:test";
import { parseEnv } from "../env";

const production = {
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://user:hunter2@db.example.com/versado",
  JWT_SECRET: "a-production-secret-with-32-characters",
  WEB_URL: "https://app.example.com",
  API_URL: "https://api.example.com",
  STRIPE_SECRET_KEY: "sk_test_1",
  RESEND_API_KEY: "re_1",
  GOOGLE_CLIENT_ID: "client",
  GOOGLE_CLIENT_SECRET: "secret",
};

const errorsFor = (changes: Record<string, string | undefined>) => {
  const result = parseEnv({ ...production, ...changes });
  return result.ok ? [] : result.errors;
};

describe("parseEnv", () => {
  test("accepts a complete production environment and lists the features that are off", () => {
    const result = parseEnv(production);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.env.WEB_URL).toBe("https://app.example.com");
    expect(result.warnings).toContain("CAPTCHA on sign-up is off: TURNSTILE_SECRET_KEY not set");
    expect(result.warnings).toContain(
      "Email to anyone but the Resend account owner is off: EMAIL_FROM not set"
    );
  });

  test.each(Object.keys(production).filter((key) => key !== "NODE_ENV"))(
    "production does not start without %s",
    (key) => {
      expect(errorsFor({ [key]: undefined })).toEqual([`${key}: is not set`]);
      expect(errorsFor({ [key]: "" })).toEqual([`${key}: is not set`]);
    }
  );

  test("reports every problem at once", () => {
    expect(errorsFor({ JWT_SECRET: undefined, WEB_URL: undefined, API_URL: undefined })).toHaveLength(3);
  });

  test("production rejects a localhost address", () => {
    expect(errorsFor({ API_URL: "http://localhost:3000" })).toEqual([
      "API_URL: must start with https:// in production",
    ]);
  });

  test("never prints a value", () => {
    const errors = errorsFor({ JWT_SECRET: "too-short", RESEND_API_KEY: "wrong-key", DATABASE_URL: "hunter2" });
    expect(errors).toHaveLength(3);
    expect(errors.join()).not.toMatch(/too-short|wrong-key|hunter2/);
  });

  test("development needs only the database, the JWT secret and a Stripe placeholder", () => {
    const result = parseEnv({
      DATABASE_URL: production.DATABASE_URL,
      JWT_SECRET: production.JWT_SECRET,
      STRIPE_SECRET_KEY: "sk_placeholder",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.warnings).toEqual([]);
  });
});
