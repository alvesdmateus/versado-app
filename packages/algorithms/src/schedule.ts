import { calculateSM2 } from "./sm2";
import type { ReviewRating, SM2Card, SM2Result } from "./types";

/** A card whose next interval is at least this long counts as mastered. */
export const MASTERED_INTERVAL_DAYS = 21;

export type CardStatus = "learning" | "relearning" | "review" | "mastered";

export interface CardSchedule extends SM2Result {
  status: CardStatus;
}

export interface ScheduleOptions {
  /** "I know this": treated as Easy, and never comes back sooner than the mastered interval. */
  forceMaster?: boolean;
  /** When the learner answered. Intervals count from here. */
  now?: Date;
}

/**
 * The next schedule of a flashcard after one rating. The server stores this, and the study
 * screen shows it on the rating buttons, so the two cannot disagree.
 */
export function scheduleReview(
  card: SM2Card,
  rating: ReviewRating,
  { forceMaster = false, now = new Date() }: ScheduleOptions = {}
): CardSchedule {
  if (forceMaster) {
    const easy = calculateSM2(card, 4, now);
    const interval = Math.max(MASTERED_INTERVAL_DAYS, easy.interval);
    const nextReviewDate = new Date(now);
    nextReviewDate.setDate(nextReviewDate.getDate() + interval);
    return {
      easeFactor: Math.max(card.easeFactor, 2.5),
      interval,
      repetitions: Math.max(card.repetitions + 1, 4),
      nextReviewDate,
      status: "mastered",
    };
  }

  const next = calculateSM2(card, rating, now);
  return { ...next, status: statusOf(next) };
}

function statusOf({ repetitions, interval }: SM2Card): CardStatus {
  if (repetitions === 0) return "relearning";
  if (interval >= MASTERED_INTERVAL_DAYS) return "mastered";
  return repetitions <= 2 ? "learning" : "review";
}
