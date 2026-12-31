import { describe, expect, it } from "bun:test";
import type { ModuleSpec } from "@versado/core";
import type { LearningModuleInput } from "@versado/validation";
import { ALL, average, blameChain, chainMisses, inputsOf, linksOf, travel, voteMisses, votesOf, wireChanges } from "./BlameChain";
import { DEEP, EACH, endsDeep, groundAt, levels, outcome, roll, SHALLOW, steepAt, twinValleys } from "./TwinValleys";
import type { InteractiveDefinition, Values } from "./types";

const contentPath = "../../../../../api/src/content/ai-training";
const { trainingModules } = (await import(contentPath)) as { trainingModules: LearningModuleInput[] };
const specOf = (id: string) => trainingModules.find((m) => m.id === id)!.spec as ModuleSpec;
const kind = (def: InteractiveDefinition, id: string, target: Values, values: Values) => def.evaluate(values, target, 0, specOf(id)).kind ?? "right";
const targetsOf = (id: string) => {
  const { stage3Prediction, practice, retentionHooks } = specOf(id);
  return [stage3Prediction.target, ...practice!.items.map((i) => i.target), retentionHooks.reviewTarget, ...retentionHooks.reviewVariants.map((v) => v.target)];
};

describe("blame-chain", () => {
  it("multiplies along the chain and names the shortcuts", () => {
    expect(travel(1, [2, 2, -1])).toEqual([1, 2, 4, -4]);
    const target = { n: 1, f1: 2, f2: 3 };
    expect([5, 3, 6].map((moved) => kind(blameChain, "ai-blame-01", target, { moved }))).toEqual(["adds", "lastOnly", "right"]);
    expect([-2, 1, 2].map((n) => kind(blameChain, "ai-blame-01", { f1: 2, f2: -1, want: -4, build: 1 }, { n }))).toEqual(["wrongWay", "offTarget", "right"]);
  });

  it("keeps every picked number apart from the shortcuts, and on the board", () => {
    for (const t of targetsOf("ai-blame-01").filter((x) => x.build !== 1)) {
      const stops = travel(t.n!, linksOf(t));
      expect(new Set([stops.at(-1), ...Object.values(chainMisses(t))]).size).toBe(3);
      expect(Math.max(...stops.map(Math.abs))).toBeLessThanOrEqual(8);
      expect(blameChain.predictionControls(specOf("ai-blame-01"), t)[0]!.choices).toHaveLength(4);
    }
    for (const t of targetsOf("ai-votes-01").filter((x) => x.build !== 1)) {
      const votes = votesOf(t);
      expect(Number.isInteger(average(votes))).toBe(true);
      expect(new Set([average(votes), ...Object.values(voteMisses(votes))]).size).toBe(4);
      expect(Math.abs(voteMisses(votes).summed)).toBeLessThanOrEqual(8);
    }
  });

  it("changes a wire by its input, never by its thickness", () => {
    expect(wireChanges({ x1: 1, x2: 3, x3: 0, gap: 2 })).toEqual([2, 6, 0]);
    // The rule is the real one: it is how the squared gap falls fastest when a wire is turned.
    const light = (w: number[]) => 1 * w[0]! + 3 * w[1]! + 0 * w[2]!;
    const w = [3, 1, 2];
    const wanted = light(w) + 2;
    const miss = (v: number[]) => (wanted - light(v)) ** 2 / 2;
    [0, 1, 2].forEach((i) => {
      const nudged = w.map((v, j) => (i === j ? v + 1e-6 : v));
      expect(-(miss(nudged) - miss(w)) / 1e-6).toBeCloseTo(wireChanges({ x1: 1, x2: 3, x3: 0, gap: 2 })[i]!, 3);
    });
    for (const t of targetsOf("ai-share-01")) {
      const kinds = [1, 2, 3, ALL].map((wire) => kind(blameChain, "ai-share-01", t, { wire }));
      expect(new Set(kinds)).toEqual(new Set(["right", "thickest", "silentToo", "equalShare"]));
      expect(inputsOf(t).filter((i) => i.x === 0)).toHaveLength(1);
    }
  });

  it("follows the average of the votes", () => {
    const target = { v1: 5, v2: 3, v3: -2 };
    expect([5, -2, 6, 2].map((step) => kind(blameChain, "ai-votes-01", target, { step }))).toEqual(["loudest", "lastSeen", "summed", "right"]);
    expect(kind(blameChain, "ai-votes-01", { v2: 3, v3: -4, want: 1, build: 1 }, { v1: 4 })).toBe("right");
    expect(votesOf({ ...specOf("ai-votes-01").stage2Exploration.fixed, count: 2 })).toEqual([5, -2]);
  });
});

describe("twin-valleys", () => {
  it("rolls on the ground it draws, and never uphill", () => {
    for (const tilt of [-0.4, 0.4]) {
      for (let from = 1; from <= 7; from += 0.1) {
        expect(steepAt(tilt, from)).toBeCloseTo((groundAt(tilt, from + 1e-5) - groundAt(tilt, from - 1e-5)) / 2e-5, 4);
        const { left, right, hill } = levels(tilt);
        const path = roll(tilt, from);
        for (let i = 1; i < path.length; i++) expect(groundAt(tilt, path[i]!)).toBeLessThanOrEqual(groundAt(tilt, path[i - 1]!) + 1e-9);
        if (Math.abs(from - hill) > 0.3) expect(path.at(-1)!).toBeCloseTo(from < hill ? left : right, 1);
      }
    }
  });

  it("ends in the deeper valley only from its own side", () => {
    const { left, right } = levels(0.4);
    expect(groundAt(0.4, left)).toBeLessThan(groundAt(0.4, right));
    expect([endsDeep(0.4, 1.3), endsDeep(0.4, 6.8), endsDeep(-0.4, 6.8)]).toEqual([true, false, true]);
    expect(new Set(targetsOf("ai-valleys-01").filter((t) => t.build !== 1).map(outcome))).toEqual(new Set([DEEP, EACH, SHALLOW]));
  });

  it("starts every ball well clear of the hilltop", () => {
    for (const t of targetsOf("ai-valleys-01").filter((x) => x.build !== 1)) for (const from of [t.at!, t.to!]) expect(Math.abs(from - levels(t.tilt!).hill)).toBeGreaterThan(0.4);
  });

  it("names the wrong end", () => {
    const id = "ai-valleys-01";
    expect([DEEP, EACH, SHALLOW].map((end) => kind(twinValleys, id, { tilt: 0.4, at: 1.3, to: 6.8 }, { end }))).toEqual(["alwaysLowest", "right", "startIrrelevant"]);
    expect(kind(twinValleys, id, { tilt: 0.4, at: 4.8, to: 7 }, { end: EACH })).toBe("alwaysApart");
    expect([1.5, 6].map((at) => kind(twinValleys, id, { tilt: -0.4, build: 1 }, { at }))).toEqual(["wrongHill", "right"]);
  });
});
