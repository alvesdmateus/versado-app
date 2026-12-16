import { expect, test } from "bun:test";
import type { DashboardStats } from "./dashboard-api";
import { studyTarget } from "./study-target";

const deck = (id: string, cardCount: number, dueCount?: number) =>
  ({ id, cardCount, dueCount }) as DashboardStats["decks"][number];

test("opens the deck with the most due cards, not the first one with cards", () => {
  expect(studyTarget([deck("first", 10, 0), deck("second", 5, 2), deck("third", 5, 4)])?.id).toBe("third");
});

test("with nothing due, opens the first deck that has cards", () => {
  expect(studyTarget([deck("empty", 0, 0), deck("resting", 5, 0)])?.id).toBe("resting");
  expect(studyTarget([deck("cached", 5)])?.id).toBe("cached");
});

test("without cards there is nothing to open", () => {
  expect(studyTarget([deck("empty", 0, 0)])).toBeUndefined();
  expect(studyTarget(undefined)).toBeUndefined();
});
