import { toError, toFunnelEvent, type FunnelEvent, type FunnelRecord } from "@versado/validation";
import { ApiError, apiClient, getAccessToken } from "../api-client";
import { getConsent, onConsentChange, setConsent } from "./consent";
import type { CrashReporter } from "./sentry";

/**
 * Funnel events go to our own API, under the signed-in account. Crash reports go to Sentry, with no
 * account. Each is off unless its build variable is set, and even then nothing is sent before the
 * learner agrees. The rest of the app calls `trackEvent` and `reportError` only.
 */
interface TelemetryConfig {
  /** Sentry project address (`VITE_SENTRY_DSN`). */
  dsn?: string;
  /** Whether funnel events are recorded (`VITE_FUNNEL_EVENTS=true`). */
  events?: boolean;
}

const MAX_EVENTS = 50;
const MAX_ERRORS_PER_PAGE = 20;
const FLUSH_DELAY_MS = 2_000;

export const RELEASE = typeof __RELEASE__ === "undefined" ? "versado@dev" : __RELEASE__;

let config: TelemetryConfig = {};
let events: FunnelRecord[] = [];
let sending = false;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Crashes from before the learner answered. */
let heldCrashes: { error: Error; path: string }[] = [];
let reported = new Set<string>();
let reporter: Promise<CrashReporter> | null = null;

export function configureTelemetry(next: TelemetryConfig): void {
  config = next;
  reported = new Set();
  reporter = null;
  drop();
  if (getConsent() === "granted") loadReporter();
}

/** Whether this build can send anything at all; the consent controls are hidden when it cannot. */
export function telemetryConfigured(): boolean {
  return Boolean(config.dsn || config.events);
}

function drop(): void {
  clearTimeout(timer);
  timer = undefined;
  events = [];
  heldCrashes = [];
}

function loadReporter(): void {
  const { dsn } = config;
  if (!dsn) return;
  reporter ??= import("./sentry").then(({ createCrashReporter }) => createCrashReporter(dsn, RELEASE));
  // Offline, or an old page after a deploy: try again at the next crash.
  reporter.catch(() => (reporter = null));
}

function sendCrash(error: Error, path: string): void {
  loadReporter();
  reporter?.then((report) => report(error, path)).catch(() => {});
}

/**
 * Posts waiting events in one request. They stay queued while the learner is signed out or the
 * request fails, and go with the next batch; ids keep the API from storing one twice.
 */
async function flush(): Promise<void> {
  clearTimeout(timer);
  timer = undefined;
  if (sending || events.length === 0 || getConsent() !== "granted" || !getAccessToken()) return;
  const batch = events;
  sending = true;
  let done = true;
  try {
    await apiClient("/api/events", { method: "POST", body: JSON.stringify({ events: batch }), keepalive: true });
  } catch (err) {
    // A refused batch would be refused again.
    done = err instanceof ApiError && err.status === 400;
  } finally {
    sending = false;
  }
  if (done) events = events.filter((event) => !batch.includes(event));
  if (done && events.length > 0) scheduleFlush();
}

function scheduleFlush(): void {
  timer ??= setTimeout(() => void flush(), FLUSH_DELAY_MS);
}

onConsentChange(() => {
  if (getConsent() !== "granted") {
    drop();
    return;
  }
  const crashes = heldCrashes;
  heldCrashes = [];
  loadReporter();
  crashes.forEach(({ error, path }) => sendCrash(error, path));
  void flush();
});

export function trackEvent(input: FunnelEvent): void {
  if (!config.events || getConsent() === "denied") return;
  const event = toFunnelEvent(input);
  if (!event || events.length >= MAX_EVENTS) return;
  events = [...events, { id: crypto.randomUUID(), at: new Date().toISOString(), release: RELEASE, event }];
  scheduleFlush();
}

export function reportError(thrown: unknown): void {
  if (!config.dsn) return;
  const consent = getConsent();
  // Failed requests are handled on screen, and the API reports its own 500s.
  if (consent === "denied" || thrown instanceof ApiError) return;
  const error = toError(thrown);
  // React and the window handler can both see one crash; a render loop can throw forever.
  const key = `${error.name}|${error.message}|${error.stack?.split("\n").find((line) => /:\d+:\d+/.test(line))}`;
  if (reported.has(key) || reported.size >= MAX_ERRORS_PER_PAGE) return;
  reported.add(key);
  const path = window.location.pathname;
  if (consent === "granted") sendCrash(error, path);
  else heldCrashes.push({ error, path });
}

/**
 * Call when the learner signs out: sends what is waiting under their account, then forgets their
 * answer, so the next person on this device is asked for themselves.
 */
export function endTelemetrySession(): void {
  void flush();
  setConsent("unset");
}

/** Call once at start-up. Does nothing unless a build variable switches it on. */
export function startTelemetry(
  next: TelemetryConfig = {
    dsn: import.meta.env.VITE_SENTRY_DSN,
    events: import.meta.env.VITE_FUNNEL_EVENTS === "true",
  }
): void {
  configureTelemetry(next);
  if (!telemetryConfigured()) return;
  window.addEventListener("error", (e) => {
    // Without an error object this is a resource or cross-origin script notice, not a crash.
    if (e.error) reportError(e.error);
  });
  window.addEventListener("unhandledrejection", (e) => reportError(e.reason));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flush();
  });
}

export { getConsent, onConsentChange, setConsent, type Consent } from "./consent";
