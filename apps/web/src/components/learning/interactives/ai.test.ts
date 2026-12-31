import { describe, expect, it } from "bun:test";
import type { ModuleSpec } from "@versado/core";
import type { LearningModuleInput } from "@versado/validation";
import { CLIMBS, CREEPS, costAt, downhill, SETTLES, slopeAt, valleyOf, walk, walkEnd } from "./Downhill";
import { bendChoices, bestTilt, fitRule, missDays, misses, ruleAt, ruleFit, ruleMiss, SETS, tiles } from "./RuleFit";
import type { InteractiveDefinition, Values } from "./types";

const contentPath = "../../../../../api/src/content/ai";
const { learningModules } = (await import(contentPath)) as { learningModules: LearningModuleInput[] };
const specOf = (id: string) => learningModules.find((m) => m.id === id)!.spec as ModuleSpec;
const kind = (def: InteractiveDefinition, id: string, target: Values, values: Values) =>
  def.evaluate(values, target, specOf(id).stage3Prediction.tolerance, specOf(id)).kind ?? "right";

describe("rule-fit", () => {
  it("names the shortcut behind each wrong guess", () => {
    const target = { truth: 2, x1: 1, x2: 2, x3: 4, ask: 5 };
    expect([8, 9, 12, 10].map((guess) => kind(ruleFit, "ai-rule-01", target, { guess }))).toEqual(["nearest", "oneMore", "sameJump", "right"]);
  });

  it("squares each miss before adding", () => {
    const target = { w: 1, y1: 4, y2: 3, y3: 5 };
    expect(misses(missDays(target), 1)).toEqual([2, -1, -1]);
    expect(tiles(missDays(target), 1)).toBe(6);
    expect([0, 4, 16, 6].map((total) => kind(ruleFit, "ai-misses-01", target, { total }))).toEqual(["cancelled", "lengths", "sumSquared", "right"]);
  });

  it("finds the tilt with the fewest tiles", () => {
    const days = missDays({ y1: 4, y2: 5, y3: 7 });
    const best = bestTilt(days);
    expect(best).toBeCloseTo(1.25, 6);
    for (const w of [0.6, 1, 1.2, 1.3, 1.4]) expect(tiles(days, w)).toBeGreaterThan(tiles(days, best));
  });

  it("offers four different answers, one of them right, wherever a number is picked", () => {
    for (const id of ["ai-rule-01", "ai-misses-01"]) {
      const { stage3Prediction, practice, retentionHooks } = specOf(id);
      const targets = [stage3Prediction.target, ...practice!.items.map((i) => i.target), retentionHooks.reviewTarget, ...retentionHooks.reviewVariants.map((v) => v.target)];
      for (const target of targets.filter((t) => t.build !== 1)) {
        const [control] = ruleFit.predictionControls(specOf(id), target);
        expect({ id, target, choices: new Set(control!.choices).size }).toEqual({ id, target, choices: 4 });
        expect(control!.choices).toContain(ruleFit.solve(target, specOf(id))[control!.variableName]!);
      }
    }
  });

  it("has sets where hitting every known day costs the most, or close to it, on new days", () => {
    SETS.forEach((set, i) => {
      const [stiff, right, all] = bendChoices({ set: i });
      const fresh = (bends: number) => ruleMiss(fitRule(set.seen, bends), set.fresh);
      const known = (bends: number) => ruleMiss(fitRule(set.seen, bends), set.seen);
      for (const day of set.seen) expect(ruleAt(fitRule(set.seen, all!), day.x)).toBeCloseTo(day.y, 4);
      expect(known(right!)).toBeGreaterThan(0.3);
      expect(fresh(right!)).toBeLessThan(0.5);
      expect(Math.min(fresh(stiff!), fresh(all!))).toBeGreaterThan(5);
      expect([stiff!, right!, all!].map((rule) => kind(ruleFit, "ai-memorise-01", { set: i }, { rule }))).toEqual(["tooStiff", "right", "memorised"]);
    });
  });
});

describe("downhill", () => {
  const valley = valleyOf({ low: 4 });

  it("steps against the ground, and further where it is steep", () => {
    expect(slopeAt(valley, 1)).toBeCloseTo((costAt(valley, 1.001) - costAt(valley, 0.999)) / 0.002, 6);
    expect(downhill.solve({ low: 5.5, at: 1 }, specOf("ai-downhill-01"))).toEqual({ side: 1, size: 2 });
    const target = { low: 3, at: 4 };
    const answers = [{ side: 1, size: 1 }, { side: -1, size: 2 }, { side: -1, size: 1 }];
    expect(answers.map((v) => kind(downhill, "ai-downhill-01", target, v))).toEqual(["uphill", "tooBold", "right"]);
    expect(kind(downhill, "ai-downhill-01", { low: 5.5, at: 1 }, { side: 1, size: 1 })).toBe("tooShy");
  });

  it("keeps every task well away from the line between a short and a long step", () => {
    const { stage3Prediction, practice, retentionHooks } = specOf("ai-downhill-01");
    const targets = [stage3Prediction.target, ...practice!.items.map((i) => i.target), retentionHooks.reviewTarget, ...retentionHooks.reviewVariants.map((v) => v.target)];
    for (const t of targets.filter((x) => x.build !== 1)) expect(Math.abs(Math.abs(slopeAt(valleyOf(t), t.at!)) - 1.2)).toBeGreaterThan(0.4);
  });

  it("creeps, settles or climbs out with the size of the step", () => {
    expect([0.2, 1.2, 2, 3, 4.6].map((rate) => walkEnd(valley, 1, rate))).toEqual([CREEPS, SETTLES, SETTLES, SETTLES, CLIMBS]);
    expect(walk(valley, 1, 2, 1)[1]).toBeCloseTo(4, 9);
    const id = "ai-step-size-01";
    expect(kind(downhill, id, { low: 4, at: 1, rate: 4.6 }, { end: SETTLES })).toBe("biggerFaster");
    expect(kind(downhill, id, { low: 5, at: 1, rate: 0.2 }, { end: SETTLES })).toBe("alwaysSettles");
    expect(kind(downhill, id, { low: 5, at: 1, rate: 3 }, { end: CLIMBS })).toBe("crossing");
    expect([0.4, 2, 3, 4.4].map((rate) => kind(downhill, id, { low: 4, at: 1, build: 1 }, { rate }))).toEqual(["alwaysSettles", "right", "right", "biggerFaster"]);
  });

  it("claims a climb only where the first step already lands higher", () => {
    const { stage3Prediction, retentionHooks } = specOf("ai-step-size-01");
    for (const t of [stage3Prediction.target, retentionHooks.reviewTarget, ...retentionHooks.reviewVariants.map((v) => v.target)]) {
      const v = valleyOf(t);
      const [from, next] = walk(v, t.at!, t.rate!, 1);
      expect(costAt(v, next!) > costAt(v, from!)).toBe(walkEnd(v, t.at!, t.rate!) === CLIMBS);
    }
  });
});
