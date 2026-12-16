import type { DailyActivity } from "./dashboard-api";

/** "2026-12-16" as that day here: `new Date(text)` would read it as midnight UTC, a day early in the west. */
export function dayDate(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year!, month! - 1, date);
}

export interface RecallWindow {
  reviews: number;
  recalled: number;
  /** Days with at least one review. */
  days: number;
}

export function sumDays(days: DailyActivity[]): RecallWindow {
  return {
    reviews: days.reduce((sum, day) => sum + day.cardsStudied, 0),
    recalled: days.reduce((sum, day) => sum + day.correctCount, 0),
    days: days.filter((day) => day.cardsStudied > 0).length,
  };
}

const percent = (window: RecallWindow) => Math.round((window.recalled / window.reviews) * 100);

/** Fewer reviews than this in either window, and one lucky card would look like a trend. */
const MIN_REVIEWS = 10;
/** Percentage points that count as a change rather than noise. */
const REAL_CHANGE = 5;

export interface RecallTrend {
  trend: "same" | "better" | "lower";
  now: number;
  before: number;
}

/** Recall in the last two weeks beside the two before, or null while there is too little to compare. */
export function recallTrend(now: RecallWindow, before: RecallWindow): RecallTrend | null {
  if (now.reviews < MIN_REVIEWS || before.reviews < MIN_REVIEWS) return null;
  const change = percent(now) - percent(before);
  const trend = Math.abs(change) < REAL_CHANGE ? "same" : change > 0 ? "better" : "lower";
  return { trend, now: percent(now), before: percent(before) };
}

/** Items in order, gathered under the day they happened on, where the learner is. */
export function groupByDay<T>(items: T[], when: (item: T) => string): Array<{ day: Date; items: T[] }> {
  const groups: Array<{ day: Date; items: T[] }> = [];
  for (const item of items) {
    const at = new Date(when(item));
    const day = new Date(at.getFullYear(), at.getMonth(), at.getDate());
    const last = groups[groups.length - 1];
    if (last?.day.getTime() === day.getTime()) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}
