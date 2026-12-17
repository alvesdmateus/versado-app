import { calculateSM2, getDefaultSM2State, type ReviewRating } from "@versado/algorithms";
import type {
  LearningChapter,
  LearningModule,
  ModuleProgress,
  ModuleProgressStatus,
  ModuleStage,
  ModuleWithStatus,
} from "./types";

export function createModuleProgress(userId: string, moduleId: string): ModuleProgress {
  const sm2 = getDefaultSM2State();
  return {
    userId,
    moduleId,
    stage: 1,
    predictionAttempts: 0,
    predictionCorrect: 0,
    completedAt: null,
    easeFactor: sm2.easeFactor,
    interval: sm2.interval,
    repetitions: sm2.repetitions,
    nextReviewAt: null,
    lastReviewedAt: null,
  };
}

/**
 * What a module waits for: its explicit prerequisites, else the module right before it.
 * `ordered` is the whole course in course order. The web app uses it to say what opens a lesson.
 */
export function moduleRequirements(
  ordered: Pick<LearningModule, "id" | "prerequisites">[],
  index: number
): string[] {
  const module = ordered[index];
  if (!module) return [];
  if (module.prerequisites.length > 0) return module.prerequisites;
  return index > 0 ? [ordered[index - 1]!.id] : [];
}

/** A module is available when everything it waits for (`moduleRequirements`) is completed. */
export function resolveModuleStatuses(
  modules: LearningModule[],
  progress: ModuleProgress[],
  chapters?: LearningChapter[]
): ModuleWithStatus[] {
  const chapterPositions = new Map(chapters?.map((c) => [c.id, c.position]));
  const ordered = [...modules].sort((a, b) =>
    (chapterPositions.get(a.chapterId) ?? 0) - (chapterPositions.get(b.chapterId) ?? 0) ||
    a.position - b.position
  );
  const byModule = new Map(progress.map((p) => [p.moduleId, p]));
  const completed = new Set(progress.filter((p) => p.completedAt).map((p) => p.moduleId));

  return ordered.map((module, index) => {
    const p = byModule.get(module.id) ?? null;
    const unlocked = moduleRequirements(ordered, index).every((id) => completed.has(id));

    let progressStatus: ModuleProgressStatus;
    if (p?.completedAt) progressStatus = "completed";
    else if (!unlocked) progressStatus = "locked";
    else if (p) progressStatus = "in_progress";
    else progressStatus = "available";

    return { ...module, progressStatus, progress: p };
  });
}

type Resumable = Pick<ModuleWithStatus, "chapterId" | "progressStatus"> & {
  // Dates, or the ISO strings they become on the way to the web app.
  progress: { updatedAt?: Date | string | null; completedAt: Date | string | null } | null;
};

/**
 * The lesson "Continue" opens, from modules in course order: the unfinished one the learner touched
 * last; with none started, the next one of the chapter they last finished a lesson in; else the first
 * one available. Pass one chapter's modules to get the answer for that chapter.
 */
export function nextModule<T extends Resumable>(modules: T[]): T | null {
  const latest = (items: T[], at: (m: T) => Date | string | null | undefined) =>
    items.reduce<T | null>((best, m) => (best && time(at(best)) >= time(at(m)) ? best : m), null);
  const having = (status: ModuleProgressStatus) => modules.filter((m) => m.progressStatus === status);

  const started = latest(having("in_progress"), (m) => m.progress?.updatedAt);
  if (started) return started;
  const lastDone = latest(having("completed"), (m) => m.progress?.completedAt);
  const available = having("available");
  return available.find((m) => m.chapterId === lastDone?.chapterId) ?? available[0] ?? null;
}

const time = (at: Date | string | null | undefined) => (at ? new Date(at).getTime() : 0);

/** Advance the stage pointer, never moving backwards. */
export function advanceStage(progress: ModuleProgress, stage: ModuleStage): ModuleProgress {
  return { ...progress, stage: Math.max(progress.stage, stage) as ModuleStage };
}

/**
 * Count one committed prediction. `number` is the attempt's place in the learner's own count for this
 * module (1 = first): a resend carries the same number, so an answer that already arrived counts once.
 * A right answer still counts when no right one is on record, even if another tab used its number.
 */
export function recordPrediction(progress: ModuleProgress, correct: boolean, number?: number): ModuleProgress {
  const resent = number !== undefined && number <= progress.predictionAttempts;
  if (resent && (!correct || progress.predictionCorrect > 0)) return progress;
  return {
    ...progress,
    predictionAttempts: Math.max(progress.predictionAttempts + 1, number ?? 0),
    predictionCorrect: progress.predictionCorrect + (correct ? 1 : 0),
  };
}

/**
 * Completing a module queues its first spaced prediction check (+24h),
 * following the retention hooks in the learning bible.
 */
export function completeModule(progress: ModuleProgress, now = new Date()): ModuleProgress {
  if (progress.completedAt) return progress;
  const next = new Date(now);
  next.setDate(next.getDate() + 1);
  return { ...progress, stage: 4, completedAt: now, nextReviewAt: next };
}

/** Map a spaced prediction check to an SM-2 rating. */
export function reviewRating(correct: boolean, attempts: number): ReviewRating {
  if (!correct) return 1;
  if (attempts <= 1) return 4;
  if (attempts === 2) return 3;
  return 2;
}

export function applyModuleReview(
  progress: ModuleProgress,
  correct: boolean,
  attempts: number,
  now = new Date()
): ModuleProgress {
  const result = calculateSM2(
    {
      easeFactor: progress.easeFactor,
      interval: progress.interval,
      repetitions: progress.repetitions,
    },
    reviewRating(correct, attempts)
  );
  const next = new Date(now);
  next.setDate(next.getDate() + result.interval);
  return {
    ...progress,
    easeFactor: result.easeFactor,
    interval: result.interval,
    repetitions: result.repetitions,
    nextReviewAt: next,
    lastReviewedAt: now,
  };
}

export function isReviewDue(progress: ModuleProgress, now = new Date()): boolean {
  return !!progress.completedAt && !!progress.nextReviewAt && progress.nextReviewAt <= now;
}
