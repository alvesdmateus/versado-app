import { describe, expect, test } from "bun:test";
import { scheduleReview } from "./schedule";
import type { ReviewRating, SM2Card } from "./types";

const now = new Date("2026-03-10T12:00:00Z");
const DAY = 86_400_000;
const daysFromNow = (date: Date) => Math.round((date.getTime() - now.getTime()) / DAY);

const fresh: SM2Card = { easeFactor: 2.5, interval: 0, repetitions: 0 };
const known: SM2Card = { easeFactor: 2.5, interval: 6, repetitions: 2 };

describe("scheduleReview", () => {
  test.each([1, 2, 3, 4] as ReviewRating[])("rating %i: the date is the interval it reports", (rating) => {
    for (const card of [fresh, known]) {
      const next = scheduleReview(card, rating, { now });
      expect(daysFromNow(next.nextReviewDate)).toBe(next.interval);
    }
  });

  test("a lapse starts the card over tomorrow", () => {
    expect(scheduleReview(known, 1, { now })).toMatchObject({
      interval: 1,
      repetitions: 0,
      status: "relearning",
    });
  });

  test("status follows the interval", () => {
    expect(scheduleReview(fresh, 3, { now }).status).toBe("learning");
    expect(scheduleReview(known, 3, { now })).toMatchObject({ interval: 15, status: "review" });
    expect(scheduleReview({ ...known, interval: 15, repetitions: 3 }, 3, { now }).status).toBe("mastered");
  });

  test("mastering waits 21 days, and never shortens a longer interval", () => {
    expect(scheduleReview(fresh, 4, { now, forceMaster: true })).toMatchObject({
      interval: 21,
      repetitions: 4,
      status: "mastered",
    });
    const long = scheduleReview({ easeFactor: 2.5, interval: 40, repetitions: 5 }, 4, { now, forceMaster: true });
    expect(long.interval).toBe(100);
    expect(daysFromNow(long.nextReviewDate)).toBe(100);
  });
});
