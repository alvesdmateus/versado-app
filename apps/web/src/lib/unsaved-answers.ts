import type { ModuleStage } from "@versado/core";

/**
 * What a learner did that the server has not confirmed yet, kept on this device so a reload, a closed app
 * or a lost connection costs nothing. One entry per module, in one key per account. Only storage lives
 * here; `learning-api.ts` sends it.
 */
export interface UnsavedProgress {
  stage: ModuleStage;
  /** The last committed prediction. `number` counts the learner's attempts, so a resend is recorded once. */
  predictionAttempt?: { correct: boolean; number: number };
  completed?: boolean;
}

export interface UnsavedReview {
  /** The check it belongs to: the same module comes back later as another check. */
  dueAt: string;
  attempts: number;
  /** Set once the check is over and waits to be sent; absent while tries are left. */
  correct?: boolean;
}

interface Unsaved {
  lessons: Record<string, UnsavedProgress>;
  reviews: Record<string, UnsavedReview>;
}

const key = (userId: string) => `versado:unsaved:${userId}`;
/** Holds an account's answers while the device refuses to store them. */
const memory = new Map<string, Unsaved>();

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v: unknown) => Number.isInteger(v) && (v as number) >= 1;
const isProgress = (v: unknown) =>
  isRecord(v) && isCount(v.stage) && (v.stage as number) <= 4 && (v.predictionAttempt === undefined || (isRecord(v.predictionAttempt) && isCount(v.predictionAttempt.number)));
const isReview = (v: unknown) => isRecord(v) && typeof v.dueAt === "string" && isCount(v.attempts);
const only = (v: unknown, ok: (entry: unknown) => boolean) => Object.fromEntries(Object.entries(isRecord(v) ? v : {}).filter(([, entry]) => ok(entry)));

export function readUnsaved(userId: string): Unsaved {
  const held = memory.get(userId);
  if (held) return held;
  let stored: unknown;
  try {
    stored = JSON.parse(localStorage.getItem(key(userId)) ?? "{}");
  } catch {
    // Storage blocked or damaged: nothing is waiting.
  }
  const { lessons, reviews } = isRecord(stored) ? stored : {};
  return { lessons: only(lessons, isProgress), reviews: only(reviews, isReview) } as Unsaved;
}

function write(userId: string, next: Unsaved) {
  const empty = Object.keys(next.lessons).length + Object.keys(next.reviews).length === 0;
  try {
    if (empty) localStorage.removeItem(key(userId));
    else localStorage.setItem(key(userId), JSON.stringify(next));
    memory.delete(userId);
  } catch {
    memory.set(userId, next);
  }
}

/** Add to what is waiting for a lesson. A miss never replaces a right answer that is still waiting. */
export function keepProgress(userId: string, moduleId: string, input: UnsavedProgress) {
  const all = readUnsaved(userId);
  const old = all.lessons[moduleId];
  const answer = old?.predictionAttempt?.correct ? old.predictionAttempt : (input.predictionAttempt ?? old?.predictionAttempt);
  const merged: UnsavedProgress = {
    stage: Math.max(old?.stage ?? 1, input.stage) as ModuleStage,
    ...(answer && { predictionAttempt: answer }),
    ...((old?.completed || input.completed) && { completed: true }),
  };
  write(userId, { ...all, lessons: { ...all.lessons, [moduleId]: merged } });
}

/** The server has `sent`: forget it, but not what the learner added while it travelled. */
export function forgetProgress(userId: string, moduleId: string, sent: UnsavedProgress) {
  const all = readUnsaved(userId);
  const { [moduleId]: now, ...lessons } = all.lessons;
  if (!now) return;
  const answer = now.predictionAttempt?.number === sent.predictionAttempt?.number ? undefined : now.predictionAttempt;
  const completed = now.completed && !sent.completed;
  if (answer || completed || now.stage > sent.stage)
    lessons[moduleId] = { stage: now.stage, ...(answer && { predictionAttempt: answer }), ...(completed && { completed }) };
  write(userId, { ...all, lessons });
}

export function keepReview(userId: string, moduleId: string, review: UnsavedReview) {
  const all = readUnsaved(userId);
  write(userId, { ...all, reviews: { ...all.reviews, [moduleId]: review } });
}

export function forgetReview(userId: string, moduleId: string) {
  const all = readUnsaved(userId);
  const { [moduleId]: _sent, ...reviews } = all.reviews;
  write(userId, { ...all, reviews });
}
