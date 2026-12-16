import { describe, expect, test } from "bun:test";
import { FUNNEL_STEPS, funnelBatchSchema, funnelEventSchema, scrubMessage, scrubPath, stripCrashEvent, toError, toFunnelEvent } from "./telemetry";

const EMAIL = "maria.silva@example.com";
const UUID = "3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a1b";
const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc-DEF_123";

describe("toFunnelEvent", () => {
  test("keeps declared fields and drops everything else", () => {
    const event = toFunnelEvent({
      name: "prediction_committed",
      moduleId: "area-product",
      correct: true,
      email: EMAIL,
      displayName: "Maria Silva",
      user: { id: UUID },
    });
    expect(event).toEqual({ name: "prediction_committed", moduleId: "area-product", correct: true });
  });

  test("refuses personal data placed in a declared field", () => {
    for (const value of [EMAIL, "Maria Silva", JWT, "", 5, null, undefined]) {
      expect(toFunnelEvent({ name: "lesson_started", moduleId: value })).toBeNull();
      expect(toFunnelEvent({ name: "track_selected", trackId: value })).toBeNull();
    }
    expect(toFunnelEvent({ name: "sign_up", method: EMAIL })).toBeNull();
    expect(toFunnelEvent({ name: "profile_viewed" })).toBeNull();
  });

  test("the ordered funnel lists every event once", () => {
    expect([...FUNNEL_STEPS].sort()).toEqual(funnelEventSchema.options.map((o) => o.shape.name.value).sort());
  });
});

describe("scrubMessage", () => {
  test.each([
    [`User ${EMAIL} not found`, "User [email] not found"],
    ["GET /u?email=maria%40example.com failed", "GET /u?email=[email] failed"],
    [`Bad token ${JWT}`, "Bad token [token]"],
    ["Authorization: Bearer abc123", "Authorization: [token]"],
    [`Deck ${UUID} missing`, "Deck [id] missing"],
    ["Call +351 912 345 678 now", "Call [number] now"],
    ["Key (display_name)=(Maria Silva) already exists", "Key (display_name)=([removed]) already exists"],
    [`Failed query: insert into users values ($1)\nparams: ${EMAIL},Maria`, "Failed query: insert into users values ($1)\nparams: [removed]"],
    [`Unexpected token 'M', "Maria said"... is not valid JSON`, `Unexpected token 'M', "[removed]"... is not valid JSON`],
    [`invalid input syntax for type uuid: "maria"`, `invalid input syntax for type uuid: "[removed]"`],
    ["Cannot parse 'Maria Silva'", "Cannot parse '[removed]'"],
  ])("%s", (input, expected) => {
    expect(scrubMessage(input)).toBe(expected);
  });

  test("keeps what a developer needs", () => {
    for (const text of [
      "Cannot read properties of undefined (reading 'spec')",
      'duplicate key value violates unique constraint "users_email_unique"',
      'column "deleted_at" does not exist',
      "Request failed with status 500",
    ]) {
      expect(scrubMessage(text)).toBe(text);
    }
  });
});

describe("scrubPath", () => {
  test.each([
    ["/tracks/mathematics/chapters/algebra/lessons/area-product", "/tracks/mathematics/chapters/algebra/lessons/area-product"],
    [`/decks/${UUID}`, "/decks/:id"],
    [`/auth/callback?x=1#token=${JWT}`, "/auth/callback"],
    [`/users/${EMAIL}/12345`, "/users/:id/:id"],
    ["/", "/"],
  ])("%s", (input, expected) => {
    expect(scrubPath(input)).toBe(expected);
  });
});

describe("stripCrashEvent", () => {
  const frame = { filename: `https://versado.live/assets/index-a1.js?u=${EMAIL}`, function: "f", lineno: 1, colno: 234567, in_app: true };

  test("keeps what finds the bug and nothing else the SDK collected", () => {
    const stripped = stripCrashEvent({
      event_id: "e1",
      release: "versado@1.0.0",
      debug_meta: { images: [{ type: "sourcemap", debug_id: "d1" }] },
      tags: { path: `/decks/${UUID}?q=${EMAIL}`, owner: "Maria" },
      exception: { values: [{ type: "TypeError", value: `bad ${EMAIL}`, stacktrace: { frames: [{ ...frame, vars: { name: "Maria" } }] } }] },
      user: { id: UUID, email: EMAIL, ip_address: "203.0.113.9" },
      request: { url: `https://versado.live/?email=${EMAIL}`, headers: { Cookie: "a=b" }, data: { displayName: "Maria" } },
      breadcrumbs: [{ message: EMAIL }],
      contexts: { device: { name: "Maria's phone" } },
      extra: { Maria: 1 },
      server_name: "maria-laptop",
    });
    expect(stripped as unknown).toMatchObject({
      event_id: "e1",
      release: "versado@1.0.0",
      debug_meta: { images: [{ type: "sourcemap", debug_id: "d1" }] },
      tags: { path: "/decks/:id" },
      exception: { values: [{ type: "TypeError", value: "bad [email]", stacktrace: { frames: [{ ...frame, filename: "https://versado.live/assets/index-a1.js" }] } }] },
    });
    expect(Object.keys(stripped).sort()).toEqual(["debug_meta", "environment", "event_id", "exception", "level", "platform", "release", "tags", "timestamp"]);
    expect(JSON.stringify(stripped)).not.toMatch(/maria|203\.0|Cookie/i);
  });

  test.each([
    ["C:\\Users\\maria\\repos\\versado\\apps\\api\\src\\app.ts", "apps\\api\\src\\app.ts"],
    ["/home/maria/versado/packages/core/src/index.ts", "packages/core/src/index.ts"],
    ["/app/apps/api/src/app.ts", "apps/api/src/app.ts"],
  ])("starts %s at the repository", (filename, expected) => {
    const stripped = stripCrashEvent({ exception: { values: [{ stacktrace: { frames: [{ filename }] } }] } });
    expect(stripped.exception.values[0]!.stacktrace.frames[0]!.filename).toBe(expected);
  });
});

test("toError never keeps the content of a thrown value", () => {
  const error = new RangeError("x");
  expect(toError(error)).toBe(error);
  expect(toError({ email: EMAIL }).message).toBe("Thrown object");
  expect(toError("Maria Silva").message).toBe("Thrown string");
  expect(toError(null).message).toBe("Thrown null");
});

describe("funnelBatchSchema", () => {
  const item = { id: UUID, at: "2026-12-16T10:00:00.000Z", release: "versado@0.1.34+9f7a96b", event: { name: "lesson_started", moduleId: "area-product" } };

  test("drops undeclared fields and refuses free text", () => {
    expect(funnelBatchSchema.parse({ events: [{ ...item, email: EMAIL, userId: UUID }] })).toEqual({ events: [item as never] });
    for (const bad of [{ release: EMAIL }, { at: "yesterday" }, { id: "1" }, { event: { name: "lesson_started", moduleId: EMAIL } }]) {
      expect(funnelBatchSchema.safeParse({ events: [{ ...item, ...bad }] }).success).toBe(false);
    }
    expect(funnelBatchSchema.safeParse({ events: Array(51).fill(item) }).success).toBe(false);
  });
});
