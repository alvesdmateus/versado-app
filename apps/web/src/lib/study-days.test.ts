import { describe, expect, test } from "bun:test";
import { dayDate, groupByDay, recallTrend, sumDays } from "./study-days";

const window = (recalled: number, reviews: number) => ({ recalled, reviews, days: 5 });

describe("study days", () => {
  test("a day from the server stays that day here", () => {
    const day = dayDate("2026-12-01");
    expect([day.getFullYear(), day.getMonth(), day.getDate()]).toEqual([2026, 11, 1]);
  });

  test("a day without a review does not count as studied", () => {
    const day = (cardsStudied: number, correctCount: number) => ({ date: "2026-12-01", sessions: 1, cardsStudied, correctCount });
    expect(sumDays([day(4, 3), day(0, 0), day(6, 6)])).toEqual({ reviews: 10, recalled: 9, days: 2 });
  });

  test("a change of a few points is called about the same", () => {
    expect(recallTrend(window(76, 100), window(72, 100))?.trend).toBe("same");
    expect(recallTrend(window(80, 100), window(70, 100))).toEqual({ trend: "better", now: 80, before: 70 });
    expect(recallTrend(window(60, 100), window(70, 100))?.trend).toBe("lower");
  });

  test("too few reviews on either side make no trend", () => {
    expect(recallTrend(window(9, 9), window(50, 100))).toBeNull();
    expect(recallTrend(window(50, 100), window(0, 0))).toBeNull();
  });

  test("sessions on one day share a heading, in the order they came", () => {
    const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
    const groups = groupByDay([at(3, 23), at(3, 1), at(1, 12)], (x) => x);
    expect(groups.map((group) => [group.day.getDate(), group.items.length])).toEqual([[3, 2], [1, 1]]);
  });
});
