import { beforeEach, describe, expect, it } from "bun:test";
import { noteReviewTurn, reviewTurn } from "./review-turns";

const ask = (dueAt: string, repetitions = 1, user = "u") => reviewTurn(user, "m", dueAt, 3, repetitions);

describe("reviewTurn", () => {
  beforeEach(() => localStorage.clear());

  it("asks the same question when a check is reopened, and the next one when it comes back", () => {
    expect([ask("d1"), ask("d1"), ask("d2"), ask("d3"), ask("d3"), ask("d4")]).toEqual([0, 0, 1, 2, 2, 0]);
  });

  it("moves on after a miss too, which resets the repetitions", () => {
    expect([ask("d1", 3), ask("d2", 0), ask("d3", 1)]).toEqual([2, 0, 1]);
  });

  it("goes on after a question asked outside the schedule", () => {
    ask("d1");
    noteReviewTurn("u", "m", "d1", 1);
    expect(ask("d2")).toBe(2);
  });

  it("keeps accounts apart and survives a damaged note", () => {
    ask("d1");
    expect(ask("d2", 1, "other")).toBe(0);
    for (const bad of ["{", "[]", "null", '{"m":{"turn":"x"}}', '{"m":null}', '{"m":{"turn":-4,"dueAt":"d1"}}']) {
      localStorage.setItem("versado:review-turns:u", bad);
      expect(ask("d1", 2)).toBe(1);
    }
  });

  it("fits a lesson that has fewer questions now", () => {
    noteReviewTurn("u", "m", "d1", 2);
    expect(reviewTurn("u", "m", "d1", 1, 1)).toBe(0);
  });
});
