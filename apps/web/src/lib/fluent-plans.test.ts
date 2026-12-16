import { expect, test } from "bun:test";
import { getFluentPlans } from "./fluent-plans";

const price = (id: string, unitAmount: number, interval: "month" | "year", intervalCount = 1, currency = "brl") => ({
  id, unitAmount, currency, recurring: { interval, intervalCount },
});
const month = price("m", 2990, "month");
const quarter = price("q", 7990, "month", 3);
const year = price("y", 24990, "year");
const dollars = price("usd", 900, "month", 1, "usd");
const summary = (plans: ReturnType<typeof getFluentPlans>) => plans.map(({ id, period, savings }) => [id, period, savings]);

test("shows every period, shortest first, with the real saving", () => {
  expect(summary(getFluentPlans([year, quarter, dollars, month], "brl"))).toEqual([
    ["m", "monthly", 0],
    ["q", "quarterly", 10],
    ["y", "yearly", 30],
  ]);
});

test("never mixes currencies", () => {
  expect(summary(getFluentPlans([year, dollars, month], "eur"))).toEqual([["usd", "monthly", 0]]);
  expect(summary(getFluentPlans([year, dollars, month], "usd", "y"))).toEqual([["m", "monthly", 0], ["y", "yearly", 30]]);
  expect(getFluentPlans([month, year], "usd")).toHaveLength(2);
});

test("claims no saving that is not there, and skips periods it cannot name", () => {
  expect(summary(getFluentPlans([year], "brl", "gone"))).toEqual([["y", "yearly", 0]]);
  expect(getFluentPlans([month, { ...year, unitAmount: 40000 }], "brl")[1]!.savings).toBe(0);
  expect(getFluentPlans([{ ...month, recurring: null }, price("five", 1, "month", 5)], "brl")).toEqual([]);
  expect(getFluentPlans([], "brl")).toEqual([]);
});
