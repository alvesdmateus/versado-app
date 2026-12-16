import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, setDefaultTimeout, spyOn, test } from "bun:test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { configureTelemetry, reportError, setConsent, startTelemetry, telemetryConfigured, trackEvent } from ".";
import { authApi } from "../auth-api";
import { ApiError, setAccessToken } from "../api-client";
import { learningApi } from "../learning-api";
import { profileApi } from "../profile-api";

// Several tests wait out the real delay between batches.
setDefaultTimeout(20_000);

const EMAIL = "maria.silva@example.com";
const NAME = "Maria Silva";

/** What reached our events endpoint, and the raw envelopes that reached the fake Sentry. */
const events: any[] = [];
const envelopes: string[] = [];
const eventAuth: (string | undefined)[] = [];
let eventsStatus = 200;
let apiReply: unknown = {};
let apiStatus = 200;
let server: Server;
let port = 0;
let fetchSpy: ReturnType<typeof spyOn>;
const realFetch = Bun.fetch;

// node:http rather than Bun.serve: happy-dom replaces the Response that Bun.serve expects.
beforeAll(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      if (req.url!.includes("/envelope")) {
        envelopes.push(body);
        res.writeHead(200).end("{}");
        return;
      }
      eventAuth.push(req.headers.authorization);
      if (eventsStatus === 200) events.push(...JSON.parse(body).events);
      res.writeHead(eventsStatus).end("{}");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  port = (server.address() as AddressInfo).port;
  // Events and envelopes go over real HTTP; every other call to the app's API gets a canned reply.
  // One stand-in for the whole file: the Sentry SDK keeps the first fetch it sees.
  fetchSpy = spyOn(globalThis, "fetch").mockImplementation(((url: string, init?: RequestInit) => {
    const target = url.endsWith("/api/events") ? `http://localhost:${port}/api/events` : url.includes("/envelope") ? url : null;
    return target
      ? realFetch(target, { method: init?.method, headers: init?.headers, body: init?.body })
      : Promise.resolve(new Response(JSON.stringify(apiReply), { status: apiStatus }));
  }) as typeof fetch);
});
afterAll(() => {
  fetchSpy.mockRestore();
  server.close();
});

const config = () => ({ dsn: `http://publickey@localhost:${port}/1`, events: true });

beforeEach(() => {
  events.length = 0;
  envelopes.length = 0;
  eventAuth.length = 0;
  eventsStatus = 200;
  apiReply = {};
  apiStatus = 200;
  localStorage.clear();
  setConsent("unset");
  setAccessToken("token");
  configureTelemetry(config());
});
afterEach(() => {
  configureTelemetry({});
  setAccessToken(null);
});

/** Just longer than the delay that groups events into one request. */
const FLUSH = 2_100;
async function until(done: () => boolean) {
  for (let i = 0; i < 400 && !done(); i++) await Bun.sleep(10);
  await Bun.sleep(30);
}
const names = () => events.map((e) => e.event.name);
const crashes = () => envelopes.map((raw) => JSON.parse(raw.split("\n")[2]!));

describe("off by default", () => {
  test("sends nothing when the build sets no destination, even with consent", async () => {
    configureTelemetry({});
    startTelemetry({ dsn: "", events: false });
    setConsent("granted");
    trackEvent({ name: "lesson_started", moduleId: "area-product" });
    reportError(new Error("boom"));
    await Bun.sleep(FLUSH);
    expect(telemetryConfigured()).toBe(false);
    expect([...events, ...envelopes]).toEqual([]);
  });

  test("each destination works without the other", async () => {
    configureTelemetry({ events: true });
    setConsent("granted");
    reportError(new Error("boom"));
    trackEvent({ name: "lesson_started", moduleId: "area-product" });
    await until(() => events.length === 1);
    expect(names()).toEqual(["lesson_started"]);
    expect(envelopes).toEqual([]);
  });
});

describe("consent", () => {
  test("holds everything until the learner agrees, then sends it with the original time", async () => {
    trackEvent({ name: "sign_up", method: "email" });
    reportError(new Error("early crash"));
    const before = new Date().toISOString();
    await Bun.sleep(FLUSH);
    expect([...events, ...envelopes]).toEqual([]);
    expect(localStorage.length).toBe(0);

    setConsent("granted");
    await until(() => events.length === 1 && envelopes.length === 1);
    expect(names()).toEqual(["sign_up"]);
    expect(events[0].at <= before).toBe(true);
    expect(crashes()[0].exception.values[0].value).toBe("early crash");
  });

  test("a refusal drops what was waiting and everything after it", async () => {
    trackEvent({ name: "sign_up", method: "email" });
    reportError(new Error("early crash"));
    setConsent("denied");
    trackEvent({ name: "track_selected", trackId: "mathematics" });
    reportError(new Error("late crash"));
    setConsent("granted");
    await Bun.sleep(FLUSH);
    expect([...events, ...envelopes]).toEqual([]);
  });

  test("withdrawing stops events that were about to go", async () => {
    setConsent("granted");
    trackEvent({ name: "lesson_started", moduleId: "area-product" });
    setConsent("denied");
    await Bun.sleep(FLUSH);
    expect(events).toEqual([]);
  });

  test("signing out sends what was agreed to, and the next person is asked again", async () => {
    setConsent("granted");
    trackEvent({ name: "lesson_started", moduleId: "area-product" });
    await authApi.logout();
    trackEvent({ name: "sign_up", method: "email" });
    await Bun.sleep(FLUSH);
    expect(names()).toEqual(["lesson_started"]);
    expect(localStorage.getItem("versado:telemetry-consent")).toBeNull();
  });
});

describe("sending events", () => {
  beforeEach(() => setConsent("granted"));

  test("waits for sign-in, and sends one request for a burst", async () => {
    setAccessToken(null);
    trackEvent({ name: "sign_up", method: "email" });
    await Bun.sleep(FLUSH);
    expect(eventAuth).toEqual([]);
    setAccessToken("token");
    trackEvent({ name: "track_selected", trackId: "mathematics" });
    await until(() => events.length === 2);
    expect(names()).toEqual(["sign_up", "track_selected"]);
    expect(eventAuth).toEqual(["Bearer token"]);
  });

  test("a failed batch goes again with the same ids; a refused one does not", async () => {
    eventsStatus = 503;
    trackEvent({ name: "lesson_started", moduleId: "area-product" });
    await until(() => eventAuth.length === 1);
    eventsStatus = 200;
    trackEvent({ name: "lesson_completed", moduleId: "area-product" });
    await until(() => events.length === 2);
    expect(names()).toEqual(["lesson_started", "lesson_completed"]);

    eventsStatus = 400;
    trackEvent({ name: "lesson_started", moduleId: "bad" });
    await until(() => eventAuth.length === 3);
    eventsStatus = 200;
    trackEvent({ name: "lesson_started", moduleId: "slope-intercept" });
    await until(() => events.length === 3);
    expect(events[2].event.moduleId).toBe("slope-intercept");
  });
});

describe("funnel events from the API client", () => {
  const unsignedToken = (iat: number) => `h.${btoa(JSON.stringify({ iat, email: EMAIL }))}.s`;
  const profile = (createdAt: number) => ({ id: "u1", email: EMAIL, displayName: NAME, createdAt: new Date(createdAt).toISOString() });

  beforeEach(() => setConsent("granted"));

  test("the whole funnel, in order, without personal data", async () => {
    apiReply = { accessToken: "t", user: { email: EMAIL, displayName: NAME } };
    await authApi.register(EMAIL, "Password1", NAME, true);
    await profileApi.updatePreferences({ activeLearningTrackId: "mathematics", onboardingCompleted: true });
    apiReply = { module: { id: "area-product", progress: null } };
    await learningApi.getModule("area-product");
    apiReply = { progress: {} };
    await learningApi.updateProgress("area-product", { stage: 2 });
    await learningApi.updateProgress("area-product", { stage: 3, predictionAttempt: { correct: false, number: 1 } });
    await learningApi.updateProgress("area-product", { stage: 4, completed: true });
    await learningApi.submitReview("area-product", { correct: true, attempts: 1 });
    await until(() => events.length === 6);

    expect(events.map((e) => e.event)).toEqual([
      { name: "sign_up", method: "email" },
      { name: "track_selected", trackId: "mathematics" },
      { name: "lesson_started", moduleId: "area-product" },
      { name: "prediction_committed", moduleId: "area-product", correct: false },
      { name: "lesson_completed", moduleId: "area-product" },
      { name: "review_done", moduleId: "area-product", correct: true },
    ]);
    for (const e of events) expect(Object.keys(e).sort()).toEqual(["at", "event", "id", "release"]);
    const wire = JSON.stringify(events);
    for (const secret of [EMAIL, "maria", "Maria", "Password1"]) expect(wire).not.toContain(secret);
  });

  test("a resumed lesson, another preference or a failed call is not a step", async () => {
    apiReply = { module: { id: "area-product", progress: { stage: 3 } } };
    await learningApi.getModule("area-product");
    await profileApi.updatePreferences({ soundFeedback: false });
    apiStatus = 500;
    await learningApi.updateProgress("area-product", { stage: 4, completed: true }).catch(() => {});
    await Bun.sleep(FLUSH);
    expect(events).toEqual([]);
  });

  test("a new Google account counts as a sign-up; a returning one does not", async () => {
    const now = Date.now();
    const original = window.location.href;
    (window as any).happyDOM.setURL("http://localhost/auth/callback");
    setAccessToken(unsignedToken(now / 1000));
    apiReply = profile(now - 86_400_000);
    await authApi.getMe();
    apiReply = profile(now - 500);
    await authApi.getMe();
    (window as any).happyDOM.setURL("http://localhost/profile");
    await authApi.getMe();
    (window as any).happyDOM.setURL(original);
    await until(() => events.length > 0);
    expect(events.map((r) => r.event)).toEqual([{ name: "sign_up", method: "google" }]);
  });
});

describe("crash reports", () => {
  beforeEach(() => setConsent("granted"));

  test("are stripped, tagged with a release and sent once, with no account or address", async () => {
    const original = window.location.href;
    (window as any).happyDOM.setURL("http://localhost/decks/3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a1b?q=maria");
    const error = new TypeError(`Cannot greet ${EMAIL}`);
    reportError(error);
    reportError(error);
    (window as any).happyDOM.setURL(original);
    await until(() => envelopes.length === 1);
    expect(envelopes).toHaveLength(1);
    const [crash] = crashes();
    expect(crash).toMatchObject({ platform: "javascript", exception: { values: [{ type: "TypeError", value: "Cannot greet [email]" }] } });
    expect(crash.release).toStartWith("versado@");
    expect(crash.tags.path).toBe("/decks/:id");
    expect(crash.exception.values[0].stacktrace.frames.at(-1).filename).toContain("telemetry.test.ts");
    // Tells Sentry not to work out the sender's IP address.
    expect(crash.sdk.settings.infer_ip).toBe("never");
    for (const field of ["user", "request", "breadcrumbs", "contexts", "extra"]) expect(crash).not.toHaveProperty(field);
    expect(envelopes[0]).not.toMatch(/maria/i);
  });

  test("leave out failed requests and stop after 20 different errors", async () => {
    reportError(new ApiError(500, "Request failed"));
    for (let i = 0; i < 40; i++) reportError(new Error(`loop ${String.fromCharCode(65 + i)}`));
    await until(() => envelopes.length === 20);
    expect(envelopes).toHaveLength(20);
  });

  test("a bad DSN never reaches the caller", async () => {
    configureTelemetry({ dsn: "not a dsn" });
    expect(() => reportError(new Error("x"))).not.toThrow();
    await Bun.sleep(50);
  });
});
