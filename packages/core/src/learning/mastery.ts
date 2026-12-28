import { getDefaultSM2State } from "@versado/algorithms";
import { isReviewDue } from "./progress";
import type { LearningChapter, LearningDomain, LearningTrack, ModuleProgress, ModuleWithStatus } from "./types";

/**
 * How well a learner understands a lesson, a chapter and a subject, read from `module_progress`.
 *
 * Only spaced checks count. A prediction made inside the lesson comes minutes after exploring the same
 * board, so it says little about what lasts (the bible, 1.4); it only tells that a lesson was begun.
 *
 * What the stored row cannot tell, so nobody promises it on screen:
 * - Answers are not kept one by one. A row holds the checks passed in a row since the last miss
 *   (`repetitions`) and the ease factor, where earlier misses and extra tries leave a trace. `checks` is
 *   therefore the number of checks the score rests on, not every check ever taken.
 * - GAP: skill tracks have no exams yet (backlog cards 29 and 30). Their results belong here as further
 *   evidence, with their own count and date. The flashcard exam (`/exam`) is about the learner's own decks
 *   and says nothing about a lesson, so it must not stand in for them.
 */
export type MasteryLevel = "weak" | "growing" | "solid";

/** Why a lesson has a score, or none yet. Only `checked` has one. */
export type LessonEvidence = "unopened" | "started" | "unchecked" | "checked";

export interface Mastery {
  /** 0 to 1; null when there is too little evidence to say. */
  score: number | null;
  level: MasteryLevel | null;
  /** How many spaced checks this rests on. */
  checks: number;
  lastCheckAt: Date | null;
}

export interface LessonMastery extends Mastery {
  evidence: LessonEvidence;
  /** The last check was missed. */
  missed: boolean;
  /** A check is waiting in Review. */
  due: boolean;
  nextCheckAt: Date | null;
}

export interface GroupMastery extends Mastery {
  lessonCount: number;
  /** Lessons with at least one spaced check: the ones the score is about. */
  checkedLessons: number;
  /** How many more lessons must be checked before there is a score; 0 once there is one. */
  lessonsNeeded: number;
  weakLessons: number;
}

/** From here a lesson has been right three times running, the last time about a week after the one before. */
const SOLID_FROM = 0.8;
const WEAK_BELOW = 0.4;
/** A chapter or a subject is not judged on fewer lessons than this, unless it has fewer. */
const MIN_CHECKED_LESSONS = 3;
/** An overdue score halves in the time between its checks, but never faster than this. */
const MIN_HALF_LIFE_DAYS = 14;
const DAY_MS = 86_400_000;

const levelOf = (score: number): MasteryLevel => (score >= SOLID_FROM ? "solid" : score < WEAK_BELOW ? "weak" : "growing");

/**
 * The score of a lesson that has had a spaced check:
 * - each check passed in a row halves the doubt that is left: 0, 50, 75, 88 %…;
 * - a low ease factor (an earlier miss, answers that took several tries) takes off up to a quarter, so one
 *   miss costs about one more check;
 * - it holds until the next check is due, then fades slowly: nobody has asked for a while.
 */
function checkedScore(progress: ModuleProgress, now: Date): number {
  const run = 1 - 0.5 ** progress.repetitions;
  const ease = Math.min(1, progress.easeFactor / getDefaultSM2State().easeFactor);
  const overdueDays = progress.nextReviewAt ? Math.max(0, (now.getTime() - progress.nextReviewAt.getTime()) / DAY_MS) : 0;
  const fade = 0.5 ** (overdueDays / Math.max(progress.interval, MIN_HALF_LIFE_DAYS));
  return run * (0.5 + 0.5 * ease) * fade;
}

export function lessonMastery(progress: ModuleProgress | null, now = new Date()): LessonMastery {
  const none = { score: null, level: null, checks: 0, lastCheckAt: null, missed: false, due: false, nextCheckAt: null };
  if (!progress) return { ...none, evidence: "unopened" };
  if (!progress.completedAt) return { ...none, evidence: "started" };
  const schedule = { due: isReviewDue(progress, now), nextCheckAt: progress.nextReviewAt };
  if (!progress.lastReviewedAt) return { ...none, ...schedule, evidence: "unchecked" };
  const score = checkedScore(progress, now);
  return {
    ...schedule,
    evidence: "checked",
    score,
    level: levelOf(score),
    // After a miss the row starts again from nothing: the miss itself is the one check left to go by.
    checks: Math.max(1, progress.repetitions),
    lastCheckAt: progress.lastReviewedAt,
    missed: progress.repetitions === 0,
  };
}

/** A chapter or a subject: the average of its checked lessons, once there are enough of them. */
export function groupMastery(lessons: readonly LessonMastery[]): GroupMastery {
  const checked = lessons.filter((l) => l.score !== null);
  const lessonsNeeded = Math.max(0, Math.min(MIN_CHECKED_LESSONS, lessons.length) - checked.length);
  const score = checked.length > 0 && lessonsNeeded === 0 ? checked.reduce((sum, l) => sum + l.score!, 0) / checked.length : null;
  return {
    score,
    level: score === null ? null : levelOf(score),
    checks: checked.reduce((sum, l) => sum + l.checks, 0),
    lastCheckAt: checked.reduce<Date | null>((last, { lastCheckAt }) => (!last || lastCheckAt! > last ? lastCheckAt : last), null),
    lessonCount: lessons.length,
    checkedLessons: checked.length,
    lessonsNeeded,
    weakLessons: checked.filter((l) => l.level === "weak").length,
  };
}

export interface UnderstoodLesson {
  id: string;
  trackId: string;
  chapterId: string;
  title: string;
  mastery: LessonMastery;
}

export interface UnderstoodChapter {
  id: string;
  title: string;
  mastery: GroupMastery;
  lessons: UnderstoodLesson[];
}

export interface UnderstoodSubject {
  id: string;
  domain: LearningDomain;
  title: string;
  mastery: GroupMastery;
  chapters: UnderstoodChapter[];
}

/** One course with its published chapters and lessons, both in course order. */
export function understandSubject(
  track: LearningTrack,
  chapters: LearningChapter[],
  modules: Pick<ModuleWithStatus, "id" | "trackId" | "chapterId" | "title" | "progress">[],
  now = new Date()
): UnderstoodSubject {
  const lessons = modules.map(({ id, trackId, chapterId, title, progress }) => ({
    id, trackId, chapterId, title, mastery: lessonMastery(progress, now),
  }));
  return {
    id: track.id,
    domain: track.domain,
    title: track.title,
    mastery: groupMastery(lessons.map((l) => l.mastery)),
    chapters: chapters.map(({ id, title }) => {
      const own = lessons.filter((l) => l.chapterId === id);
      return { id, title, mastery: groupMastery(own.map((l) => l.mastery)), lessons: own };
    }),
  };
}
