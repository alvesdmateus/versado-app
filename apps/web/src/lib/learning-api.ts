import {
  createModuleProgress,
  type ChapterWithModules,
  type GroupMastery,
  type LearningModule,
  type LessonMastery,
  type ModuleProgress,
  type ModuleStage,
  type ModuleWithStatus,
  type TrackSummary,
  type UnderstoodChapter,
  type UnderstoodLesson,
  type UnderstoodSubject,
} from "@versado/core";
import { ApiError, apiClient, getAccessToken } from "./api-client";
import { dropKeptTrack } from "./kept-track";
import { isTransient, withRetry } from "./retry";
import { trackEvent } from "./telemetry";
import { forgetProgress, forgetReview, readUnsaved, type UnsavedProgress } from "./unsaved-answers";

/** JSON dates arrive as ISO strings. */
type Wire<T> = {
  [K in keyof T]: Date extends T[K] ? Exclude<T[K], Date> | string : T[K];
};

export type WireProgress = Wire<ModuleProgress>;
export type WireModule = Omit<ModuleWithStatus, "progress"> & { progress: WireProgress | null };

export type WireChapter = Omit<ChapterWithModules, "modules"> & { modules: WireModule[] };

export type WireLessonMastery = Wire<LessonMastery>;
export type WireGroupMastery = Wire<GroupMastery>;
export type SubjectLesson = Omit<UnderstoodLesson, "mastery"> & { mastery: WireLessonMastery };
export type SubjectChapter = Omit<UnderstoodChapter, "mastery" | "lessons"> & { mastery: WireGroupMastery; lessons: SubjectLesson[] };
export type Subject = Omit<UnderstoodSubject, "mastery" | "chapters"> & { mastery: WireGroupMastery; chapters: SubjectChapter[] };

export interface DueReview {
  module: LearningModule;
  progress: WireProgress;
}

export interface ReviewQueue {
  /** Checks due now, in session order. */
  reviews: DueReview[];
  /** When the next check that is not due yet comes back. */
  nextReviewAt: string | null;
}

/** A save must be acknowledged within this time; after it the app or the learner retries. */
const SAVE_TIMEOUT_MS = 8000;
/** A lesson or a review must be here within this time; after it the learner can try again. */
const LOAD_TIMEOUT_MS = 15_000;
/** Longest a read waits for answers given before it; then it shows what the server has. */
const SEND_FIRST_MS = 5000;

/**
 * Read for a screen that shows nothing until it has this. The limit covers the whole wait, a renewed
 * session and a reply that stops halfway included, and an answer that arrives after it is dropped.
 */
function load<T>(path: string, first: () => Promise<void> = sendUnsavedFirst): Promise<T> {
  return new Promise((resolve, reject) => {
    const signal = AbortSignal.timeout(LOAD_TIMEOUT_MS);
    signal.addEventListener("abort", () => reject(new ApiError(0, "Took too long to load", "TIMEOUT")));
    first()
      .then(() => apiClient<T>(path, { signal }))
      .then(resolve, reject);
  });
}

/** The account an access token was issued to; null when there is none to read. */
function accountOf(token: string | null): string | null {
  try {
    const { sub } = JSON.parse(atob(token!.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/"))) as { sub?: unknown };
    return typeof sub === "string" ? sub : null;
  } catch {
    return null;
  }
}

/**
 * Save something `userId` did, as `userId`. Another account can take over this browser between the answer
 * and its save, also in the middle of it (another tab signs in and the renewed session is theirs), so each
 * try carries the token it checked.
 */
async function saveAs<T>(userId: string, request: (headers?: Record<string, string>) => Promise<T>): Promise<T> {
  for (let renewed = false; ; renewed = true) {
    const token = getAccessToken();
    const account = accountOf(token);
    if (account && account !== userId) throw new ApiError(401, "Signed in to another account", "OTHER_ACCOUNT");
    try {
      return await request(token ? { Authorization: `Bearer ${token}` } : undefined);
    } catch (err) {
      const expired = err instanceof ApiError && err.status === 401 && getAccessToken() !== token;
      if (renewed || !expired) throw err;
    }
  }
}

/** The server will not take it however often it is sent. */
const refused = (err: unknown) => err instanceof ApiError && !isTransient(err) && err.status !== 401;

const turns = new Map<string, Promise<unknown>>();
/** One save at a time per module: the page and the reconnect never send the same answer side by side. */
function inTurn<T>(userId: string, moduleId: string, save: () => Promise<T>): Promise<T> {
  const key = `${userId}/${moduleId}`;
  const turn = (turns.get(key) ?? Promise.resolve()).then(save, save);
  turns.set(key, turn);
  return turn;
}

const savedListeners = new Set<() => void>();
/** Told after a lesson's progress reached the server, whichever screen is open by then. */
export function onProgressSaved(listener: () => void): () => void {
  savedListeners.add(listener);
  return () => void savedListeners.delete(listener);
}

async function sendAll(userId: string) {
  for (const moduleId of Object.keys(readUnsaved(userId).lessons)) {
    await learningApi.sendProgress(userId, moduleId).catch((err) => {
      if (!refused(err)) throw err;
    });
  }
  const answered = Object.entries(readUnsaved(userId).reviews).filter(([, r]) => r.correct !== undefined);
  if (answered.length === 0) return;
  // A lost reply leaves a counted answer waiting here. By the time it is sent the module may be due again,
  // and that check is not the one that was answered.
  const queue = await apiClient<ReviewQueue>("/api/learn/reviews/due", { signal: AbortSignal.timeout(SAVE_TIMEOUT_MS) });
  const due = new Map(queue.reviews.map((r) => [r.module.id, r.progress.nextReviewAt]));
  for (const [moduleId, { dueAt }] of answered) {
    if (due.get(moduleId) !== dueAt) forgetReview(userId, moduleId);
    else
      await learningApi.sendReview(userId, moduleId).catch((err) => {
        if (!refused(err)) throw err;
      });
  }
}

/** Send what the signed-in account still has waiting on this device. */
async function sendUnsaved(): Promise<void> {
  const userId = accountOf(getAccessToken());
  if (!userId) return;
  const { lessons, reviews } = readUnsaved(userId);
  if (Object.keys(lessons).length > 0 || Object.values(reviews).some((r) => r.correct !== undefined)) await sendAll(userId);
}

let sendingFirst: Promise<void> | null = null;
/** For reads: what the learner did before opening a screen should be on it. Never fails, never waits long. */
function sendUnsavedFirst(): Promise<void> {
  if (sendingFirst) return sendingFirst;
  const sending = sendUnsaved().catch(() => {});
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<void>((resolve) => (timer = setTimeout(resolve, SEND_FIRST_MS)));
  const first = Promise.race([sending, limit]);
  sendingFirst = first;
  void sending.then(() => {
    clearTimeout(timer);
    sendingFirst = null;
  });
  return first;
}

if (typeof window !== "undefined") {
  // The connection is often not quite usable yet when the event fires, hence the retries.
  window.addEventListener("online", () => void withRetry(sendUnsaved).catch(() => {}));
}

/** The server's progress with the answers it does not have yet. */
function withUnsaved(module: WireModule): WireModule {
  const userId = accountOf(getAccessToken());
  const waiting = userId && readUnsaved(userId).lessons[module.id];
  if (!waiting) return module;
  const answer = waiting.predictionAttempt;
  const progress = module.progress ?? (createModuleProgress(userId, module.id) as ModuleProgress & WireProgress);
  return {
    ...module,
    progress: {
      ...progress,
      stage: Math.max(progress.stage, waiting.stage) as ModuleStage,
      predictionAttempts: Math.max(progress.predictionAttempts, answer?.number ?? 0),
      predictionCorrect: Math.max(progress.predictionCorrect, answer?.correct ? 1 : 0),
    },
  };
}

export const learningApi = {
  async listTracks() {
    await sendUnsavedFirst();
    return apiClient<{ tracks: TrackSummary[] }>("/api/learn/tracks").then((r) => r.tracks);
  },

  async getTrack(trackId: string) {
    await sendUnsavedFirst();
    return apiClient<{ track: TrackSummary; modules: WireModule[]; chapters: WireChapter[] }>(
      `/api/learn/tracks/${encodeURIComponent(trackId)}`
    );
  },

  getModule(moduleId: string) {
    // A Finish that failed is still on this lesson's screen: sent first, the lesson would open as a finished
    // one, from the start, and the learner would not see why.
    const userId = accountOf(getAccessToken());
    const first = userId && readUnsaved(userId).lessons[moduleId]?.completed ? async () => {} : sendUnsavedFirst;
    return load<{ module: WireModule }>(`/api/learn/modules/${encodeURIComponent(moduleId)}`, first).then(({ module }) => learningApi.opened(module));
  },

  /** A lesson about to be shown, as the learner left it on this device. */
  opened(module: WireModule): WireModule {
    // Progress is first saved on leaving stage 1, so none yet means a fresh start.
    if (!module.progress) trackEvent({ name: "lesson_started", moduleId: module.id });
    return withUnsaved(module);
  },

  updateProgress(moduleId: string, input: UnsavedProgress, headers?: Record<string, string>) {
    if (input.completed) dropKeptTrack();
    return apiClient<{ progress: WireProgress }>(
      `/api/learn/modules/${encodeURIComponent(moduleId)}/progress`,
      { method: "POST", body: JSON.stringify(input), headers, signal: AbortSignal.timeout(SAVE_TIMEOUT_MS) }
    ).then((r) => {
      const attempt = input.predictionAttempt;
      if (attempt) trackEvent({ name: "prediction_committed", moduleId, correct: attempt.correct });
      if (input.completed) trackEvent({ name: "lesson_completed", moduleId });
      return r.progress;
    });
  },

  /** Send what `keepProgress` stored for a lesson. Nothing stored means it was sent already. */
  sendProgress(userId: string, moduleId: string): Promise<void> {
    return inTurn(userId, moduleId, async () => {
      const waiting = readUnsaved(userId).lessons[moduleId];
      if (!waiting) return;
      try {
        await saveAs(userId, (headers) => learningApi.updateProgress(moduleId, waiting, headers));
      } catch (err) {
        if (refused(err)) forgetProgress(userId, moduleId, waiting);
        throw err;
      }
      forgetProgress(userId, moduleId, waiting);
      savedListeners.forEach((saved) => saved());
    });
  },

  /** Checks due now, without the ones answered on this device that the server has not counted yet. */
  async getReviewQueue(): Promise<ReviewQueue> {
    const { reviews, nextReviewAt } = await load<ReviewQueue>("/api/learn/reviews/due");
    const userId = accountOf(getAccessToken());
    const waiting = userId ? readUnsaved(userId).reviews : {};
    const answered = (r: DueReview) => waiting[r.module.id]?.correct !== undefined && waiting[r.module.id]!.dueAt === r.progress.nextReviewAt;
    return { reviews: reviews.filter((r) => !answered(r)), nextReviewAt: nextReviewAt ?? null };
  },

  /** How well the learner understands each subject, by chapter and lesson. */
  getUnderstanding() {
    return load<{ subjects: Subject[] }>("/api/learn/understanding").then((r) => r.subjects);
  },

  listDueReviews() {
    return learningApi.getReviewQueue().then((r) => r.reviews);
  },

  submitReview(moduleId: string, input: { correct: boolean; attempts: number }, headers?: Record<string, string>) {
    dropKeptTrack();
    return apiClient<{ progress: WireProgress }>(
      `/api/learn/modules/${encodeURIComponent(moduleId)}/review`,
      { method: "POST", body: JSON.stringify(input), headers, signal: AbortSignal.timeout(SAVE_TIMEOUT_MS) }
    ).then((r) => {
      trackEvent({ name: "review_done", moduleId, correct: input.correct });
      return r.progress;
    });
  },
  /** Send a finished check that `keepReview` stored. Resolves to null when the server had counted it before. */
  sendReview(userId: string, moduleId: string): Promise<WireProgress | null> {
    return inTurn(userId, moduleId, async () => {
      const waiting = readUnsaved(userId).reviews[moduleId];
      if (waiting?.correct === undefined) return null;
      const { correct, attempts } = waiting;
      try {
        const progress = await saveAs(userId, (headers) => learningApi.submitReview(moduleId, { correct, attempts }, headers));
        forgetReview(userId, moduleId);
        return progress;
      } catch (err) {
        if (refused(err)) forgetReview(userId, moduleId);
        // 409: the server already counted this check (a timed-out try that did arrive, another tab).
        if (err instanceof ApiError && err.status === 409) return null;
        throw err;
      }
    });
  },
};
