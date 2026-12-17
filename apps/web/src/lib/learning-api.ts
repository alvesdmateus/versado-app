import type {
  ChapterWithModules,
  LearningModule,
  ModuleProgress,
  ModuleStage,
  ModuleWithStatus,
  TrackSummary,
} from "@versado/core";
import { ApiError, apiClient } from "./api-client";
import { trackEvent } from "./telemetry";

/** JSON dates arrive as ISO strings. */
type Wire<T> = {
  [K in keyof T]: Date extends T[K] ? Exclude<T[K], Date> | string : T[K];
};

export type WireProgress = Wire<ModuleProgress>;
export type WireModule = Omit<ModuleWithStatus, "progress"> & { progress: WireProgress | null };

export type WireChapter = Omit<ChapterWithModules, "modules"> & { modules: WireModule[] };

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

/**
 * Read for a screen that shows nothing until it has this. The limit covers the whole wait, a renewed
 * session and a reply that stops halfway included, and an answer that arrives after it is dropped.
 */
function load<T>(path: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const signal = AbortSignal.timeout(LOAD_TIMEOUT_MS);
    signal.addEventListener("abort", () => reject(new ApiError(0, "Took too long to load", "TIMEOUT")));
    apiClient<T>(path, { signal }).then(resolve, reject);
  });
}

/** One committed prediction. `number` counts the learner's attempts, so a resend is recorded once. */
export interface PredictionAttempt {
  correct: boolean;
  number: number;
}

export const learningApi = {
  listTracks() {
    return apiClient<{ tracks: TrackSummary[] }>("/api/learn/tracks").then((r) => r.tracks);
  },

  getTrack(trackId: string) {
    return apiClient<{ track: TrackSummary; modules: WireModule[]; chapters: WireChapter[] }>(
      `/api/learn/tracks/${encodeURIComponent(trackId)}`
    );
  },

  getModule(moduleId: string) {
    return load<{ module: WireModule }>(`/api/learn/modules/${encodeURIComponent(moduleId)}`).then(({ module }) => {
      // Progress is first saved on leaving stage 1, so none yet means a fresh start.
      if (!module.progress) trackEvent({ name: "lesson_started", moduleId });
      return module;
    });
  },

  updateProgress(
    moduleId: string,
    input: { stage: ModuleStage; predictionAttempt?: PredictionAttempt; completed?: boolean }
  ) {
    return apiClient<{ progress: WireProgress }>(
      `/api/learn/modules/${encodeURIComponent(moduleId)}/progress`,
      { method: "POST", body: JSON.stringify(input), signal: AbortSignal.timeout(SAVE_TIMEOUT_MS) }
    ).then((r) => {
      const attempt = input.predictionAttempt;
      if (attempt) trackEvent({ name: "prediction_committed", moduleId, correct: attempt.correct });
      if (input.completed) trackEvent({ name: "lesson_completed", moduleId });
      return r.progress;
    });
  },

  getReviewQueue() {
    return load<ReviewQueue>("/api/learn/reviews/due").then((r) => ({
      reviews: r.reviews,
      nextReviewAt: r.nextReviewAt ?? null,
    }));
  },

  listDueReviews() {
    return learningApi.getReviewQueue().then((r) => r.reviews);
  },

  submitReview(moduleId: string, input: { correct: boolean; attempts: number }) {
    return apiClient<{ progress: WireProgress }>(
      `/api/learn/modules/${encodeURIComponent(moduleId)}/review`,
      { method: "POST", body: JSON.stringify(input), signal: AbortSignal.timeout(SAVE_TIMEOUT_MS) }
    ).then((r) => {
      trackEvent({ name: "review_done", moduleId, correct: input.correct });
      return r.progress;
    });
  },
};
