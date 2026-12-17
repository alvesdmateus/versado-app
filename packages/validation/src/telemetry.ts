import { z } from "zod";
import { slugSchema } from "./learning";

/**
 * Funnel events (stored in our own database) and crash reports (sent to Sentry), shared by the web
 * app and the API.
 *
 * Privacy rule: an event can only hold the fields listed here, and every field is a catalogue
 * slug, an enum or a boolean. There is no free-text field, so an email or a name has nowhere to go.
 * Crash reports do hold text, so they are rebuilt from an allowlist and that text is scrubbed.
 */
const lesson = { moduleId: slugSchema };

export const funnelEventSchema = z.discriminatedUnion("name", [
  z.object({ name: z.literal("sign_up"), method: z.enum(["email", "google"]) }),
  z.object({ name: z.literal("track_selected"), trackId: slugSchema }),
  z.object({ name: z.literal("lesson_started"), ...lesson }),
  z.object({ name: z.literal("prediction_committed"), ...lesson, correct: z.boolean() }),
  z.object({ name: z.literal("lesson_completed"), ...lesson }),
  z.object({ name: z.literal("review_done"), ...lesson, correct: z.boolean() }),
]);

export type FunnelEvent = z.infer<typeof funnelEventSchema>;

/** The funnel in order, for reports. */
export const FUNNEL_STEPS = [
  "sign_up",
  "track_selected",
  "lesson_started",
  "prediction_committed",
  "lesson_completed",
  "review_done",
] as const satisfies readonly FunnelEvent["name"][];

/** Keeps only the declared fields; null when a declared field is missing or is not a plain slug. */
export function toFunnelEvent(input: unknown): FunnelEvent | null {
  const result = funnelEventSchema.safeParse(input);
  return result.success ? result.data : null;
}

/** What the web app posts to `/api/events`. The account comes from the session, never the body. */
export const funnelBatchSchema = z.object({
  events: z
    .array(
      z.object({
        /** Made on the device, so a batch sent twice is stored once. */
        id: z.string().uuid(),
        at: z.string().datetime(),
        release: z.string().max(60).regex(/^versado@[\w.+-]+$/),
        event: funnelEventSchema,
      })
    )
    .min(1)
    .max(50),
});

export type FunnelBatch = z.infer<typeof funnelBatchSchema>;
export type FunnelRecord = FunnelBatch["events"][number];

/**
 * What visitors without an account are counted for, as daily totals (`visitor_counts`). The name is the
 * whole message: nothing about the visitor goes with it, so counting needs no consent and no account.
 */
export const VISIT_EVENTS = ["sample_started", "sample_finished", "sample_signup_opened"] as const;
export const visitEventSchema = z.enum(VISIT_EVENTS);
export type VisitEvent = z.infer<typeof visitEventSchema>;

const MAX_MESSAGE = 300;
const MAX_FRAMES = 50;

const EMAIL = /[^\s@<>()"'`=,;:/\\]+(?:@|%40)[^\s@<>()"'`=,;:/\\]+/gi;
const JWT = /\beyJ[\w-]+(?:\.[\w-]+)*/g;
const BEARER = /\bBearer\s+\S+/gi;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const URL_TAIL = /(https?:\/\/[^\s?#)]*)[?#][^\s:)]*/gi;

function scrubTokens(text: string): string {
  return text
    .replace(URL_TAIL, "$1")
    .replace(JWT, "[token]")
    .replace(BEARER, "[token]")
    .replace(EMAIL, "[email]")
    .replace(UUID, "[id]");
}

/**
 * Removes personal data from an error message. Beyond emails, tokens and ids, it drops the places
 * where databases and parsers echo user input: bound parameters, `Key (col)=(value)`, and quoted
 * text, unless the quotes hold a schema name or a single identifier.
 */
export function scrubMessage(message: string): string {
  const text = message
    .replace(/\bparam(?:eter)?s:[\s\S]*$/i, "params: [removed]")
    .replace(/=\([^)]*\)/g, "=([removed])")
    .replace(/(\b(?:column|constraint|relation|table|schema|type|function|index)\s+)?"[^"]*"/gi, (match, schemaName) =>
      schemaName ? match : '"[removed]"'
    )
    .replace(/(^|[\s(:])'[^'\n]*\s[^'\n]*'/g, "$1'[removed]'");
  return scrubTokens(text)
    .replace(/\+?\d(?:[\s().-]?\d){7,}/g, "[number]")
    .slice(0, MAX_MESSAGE);
}

/** A path that says which screen or endpoint, never whose. */
export function scrubPath(path: string): string {
  return path
    .split(/[?#]/)[0]!
    .split("/")
    .map((part) => (part === "" || (slugSchema.safeParse(part).success && !/^[0-9a-f-]{32,}$/.test(part) && !/^\d+$/.test(part)) ? part : ":id"))
    .join("/");
}

/** Code location without a query string or the folders above the repository (they can hold a name). */
function scrubFile(file: string): string {
  return scrubTokens(file).replace(/^(?:file:\/\/\/?)?(?:[A-Za-z]:)?[\\/].*?[\\/](?=(?:apps|packages|node_modules)[\\/])/, "");
}

interface Frame {
  filename?: string;
  function?: string;
  lineno?: number;
  colno?: number;
  in_app?: boolean;
}

/** The parts of a Sentry event that are kept. Structural, so this package needs no Sentry types. */
interface CrashEvent {
  event_id?: string;
  timestamp?: number;
  platform?: string;
  level?: string;
  release?: string;
  environment?: string;
  debug_meta?: object;
  tags?: Record<string, unknown>;
  exception?: { values?: { type?: string; value?: string; stacktrace?: { frames?: Frame[] } }[] };
}

/**
 * Sentry's `beforeSend`: builds a new event from an allowlist. User, request, headers, breadcrumbs,
 * device context, variables and anything a future SDK version adds are left behind. The `path` tag
 * says which screen or endpoint crashed.
 */
export function stripCrashEvent<E extends CrashEvent>(event: E): E {
  const path = scrubPath(typeof event.tags?.path === "string" ? event.tags.path : "/");
  const kept: CrashEvent = {
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: event.platform,
    level: event.level,
    release: event.release,
    environment: event.environment,
    // Ids of the source maps that turn minified positions into source lines.
    debug_meta: event.debug_meta,
    tags: { path },
    exception: {
      values: event.exception?.values?.map(({ type, value, stacktrace }) => ({
        type: type?.replace(/\W/g, "").slice(0, 60),
        value: scrubMessage(value ?? ""),
        stacktrace: {
          frames: stacktrace?.frames?.slice(-MAX_FRAMES).map((frame) => ({
            filename: frame.filename && scrubFile(frame.filename),
            function: frame.function,
            lineno: frame.lineno,
            colno: frame.colno,
            in_app: frame.in_app,
          })),
        },
      })),
    },
  };
  return kept as E;
}

/** An `Error` for anything thrown. A thrown object can be a form or a user, so its content is dropped. */
export function toError(thrown: unknown): Error {
  return thrown instanceof Error ? thrown : new Error(`Thrown ${thrown === null ? "null" : typeof thrown}`);
}
