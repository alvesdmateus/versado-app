import { describe, expect, it } from "bun:test";
import type { ModuleSpec } from "@versado/core";
import type { LearningModuleInput } from "@versado/validation";
import { answerOf, digitChoices, digitLayers, DIGITS, drawn, NOISE, rubbed, sharesOf, strokesOf, UNSURE } from "./DigitLayers";
import { arrives, BRIGHTER, change, changeChoices, DARK, FULL, GOES_OFF, light, neuron, sumChoices, sumMisses, WAKES, wiresOf } from "./Neuron";
import { askedDays, bestBorder, daySum, litBetween, LOUDER, neuronBorder, NONE, ONE, past, SETS, shouldLight, TWO, wrongDays } from "./NeuronBorder";
import type { InteractiveDefinition, Values } from "./types";

const contentPath = "../../../../../api/src/content/ai-neurons";
const { neuronsModules } = (await import(contentPath)) as { neuronsModules: LearningModuleInput[] };
const specOf = (id: string) => neuronsModules.find((m) => m.id === id)!.spec as ModuleSpec;
const kind = (def: InteractiveDefinition, id: string, target: Values, values: Values) => def.evaluate(values, target, 0, specOf(id)).kind ?? "right";
const targetsOf = (id: string) => {
  const { stage3Prediction, practice, retentionHooks } = specOf(id);
  return [stage3Prediction.target, ...practice!.items.map((i) => i.target), retentionHooks.reviewTarget, ...retentionHooks.reviewVariants.map((v) => v.target)];
};

describe("neuron, adding", () => {
  it("names the shortcut behind each wrong sum", () => {
    const target = { w1: 4, w2: -1, w3: 1, x1: 1, x2: 1, x3: 0 };
    expect(arrives(wiresOf(target))).toBe(3);
    expect(sumMisses(wiresOf(target))).toEqual({ unweighted: 2, signLost: 5, offToo: 4 });
    expect([2, 5, 4, 3].map((total) => kind(neuron, "ai-inputs-01", target, { total }))).toEqual(["unweighted", "signLost", "offToo", "right"]);
  });

  it("always offers four sums with the truth and both main shortcuts among them", () => {
    for (const target of targetsOf("ai-inputs-01").filter((t) => t.build !== 1)) {
      const wires = wiresOf(target);
      const { unweighted, signLost } = sumMisses(wires);
      const choices = sumChoices(wires);
      expect(choices).toHaveLength(4);
      expect(new Set([arrives(wires), unweighted, signLost]).size).toBe(3);
      expect(choices).toEqual(expect.arrayContaining([arrives(wires), unweighted, signLost]));
    }
  });
});

describe("neuron, waking", () => {
  it("lights between off and full, and is half lit at its waking point", () => {
    expect(light(6, 6)).toBe(0.5);
    expect(light(-100, 6)).toBeGreaterThanOrEqual(0);
    expect(light(100, 6)).toBeLessThanOrEqual(1);
  });

  it("asks for all three outcomes, and only where the lamp clearly shows them", () => {
    const asked = targetsOf("ai-threshold-01").filter((t) => t.build !== 1);
    expect(new Set(asked.map(change))).toEqual(new Set([DARK, WAKES, FULL]));
    for (const t of asked) {
      for (const x of [t.x!, t.x! + t.add!]) expect(Math.abs(light(x, t.t!) - 0.5)).toBeGreaterThan(0.3);
    }
  });

  it("offers the plain-sum answer every time, and names it", () => {
    const wrong = (target: Values) => changeChoices(target).filter((v) => v !== change(target)).map((v) => kind(neuron, "ai-threshold-01", target, { change: v }));
    for (const t of targetsOf("ai-threshold-01").filter((x) => x.build !== 1)) expect(changeChoices(t)).toEqual(expect.arrayContaining([change(t), BRIGHTER]));
    expect(wrong({ x: 1, add: 3, t: 6 })).toEqual(["noThreshold", "noThreshold"]);
    expect(wrong({ x: 5, add: 3, t: 6 })).toEqual(["asleep", "asleep"]);
    expect(wrong({ x: 8, add: 3, t: 5 })).toEqual(["unbounded", "overload"]);
    expect(changeChoices({ x: 8, add: 3, t: 5 })).toContain(GOES_OFF);
  });

  it("places the peg between the two posts", () => {
    const target = { lo: 3, hi: 7, build: 1 };
    expect([3, 5, 8].map((t) => kind(neuron, "ai-threshold-01", target, { t }))).toEqual(["noThreshold", "right", "asleep"]);
  });
});

describe("neuron-border", () => {
  it("lights exactly one of the three days, and names why another was picked", () => {
    for (const target of targetsOf("ai-border-01").filter((t) => t.ax !== undefined)) {
      expect(askedDays(target).filter((d) => daySum(target, d) > target.t!)).toHaveLength(1);
      // At least one wrong day must be the pick of someone who looks at one input only.
      expect([1, 2, 3].map((day) => kind(neuronBorder, "ai-border-01", target, { day }))).toContain("ignoresOne");
    }
    const { target } = specOf("ai-border-01").stage3Prediction;
    expect([1, 2, 3].map((day) => kind(neuronBorder, "ai-border-01", target, { day }))).toEqual(["ignoresOne", "right", "otherSide"]);
  });

  it("knows which day sets one border can split", () => {
    for (const set of SETS) {
      const left = wrongDays(set, (d) => past(bestBorder(set), d) > 0).length;
      expect({ set, one: left === 0 }).toEqual({ set, one: set.b === undefined });
    }
  });

  it("proves by search that no border at all splits a two-border set", () => {
    for (const set of SETS.filter((s) => s.b !== undefined)) {
      let least = Infinity;
      for (let turn = 0; turn < 360; turn += 1)
        for (let shift = -6; shift <= 6; shift += 0.1) least = Math.min(least, wrongDays(set, (d) => past({ turn, shift }, d) > 0).length);
      expect(least).toBeGreaterThan(0);
    }
  });

  it("can be solved with the steps of the sliders", () => {
    expect(kind(neuronBorder, "ai-border-01", { set: 1, build: 1 }, { turn: 315, shift: -1 })).toBe("right");
    const band = SETS[7]!;
    expect(wrongDays(band, (d) => litBetween(band.turn, -2, 2, false, d))).toEqual([]);
    expect(kind(neuronBorder, "ai-layers-01", { set: 7, build: 1 }, { a: -2, b: 2 })).toBe("right");
    // The exploration can reach a board without a ring, in either order of the sliders.
    for (const id of ["ai-border-01", "ai-layers-01"]) {
      const set = SETS[specOf(id).stage2Exploration.fixed!.set!]!;
      for (const c of specOf(id).stage2Exploration.controls) {
        const goal = { turn: set.turn, shift: set.a, a: set.a, b: set.b }[c.variableName]!;
        expect(Number.isInteger((goal - c.min) / c.step)).toBe(true);
      }
    }
    expect(SETS.every((s) => s.days.some((d) => shouldLight(s, d)) && s.days.some((d) => !shouldLight(s, d)))).toBe(true);
  });

  it("names the wrong number of borders", () => {
    expect([ONE, LOUDER, TWO].map((borders) => kind(neuronBorder, "ai-layers-01", { set: 4 }, { borders }))).toEqual(["oneIsEnough", "louder", "right"]);
    expect([ONE, TWO, NONE].map((borders) => kind(neuronBorder, "ai-layers-01", { set: 5 }, { borders }))).toEqual(["right", "tooMany", "hopeless"]);
  });
});

describe("digit-layers", () => {
  it("reads all ten digits, and with a few dots gone", () => {
    for (let d = 0; d < 10; d++) {
      expect(answerOf({ digit: d })).toBe(d);
      expect(answerOf({ digit: d, rub: 1 })).toBe(d);
      expect(strokesOf(drawn(d)).map((v) => (v > 0.5 ? "1" : "0")).join("")).toBe(DIGITS[d]!);
    }
    expect(rubbed(8, 4).filter(Boolean)).toHaveLength(drawn(8).filter(Boolean).length - 4);
  });

  it("answers noise with a digit, and with confidence", () => {
    for (const [i, dots] of NOISE.entries()) {
      expect(dots).toHaveLength(35);
      const shares = sharesOf(strokesOf([...dots].map((v) => v === "1")));
      expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
      expect(shares[answerOf({ noise: i })]).toBeGreaterThan(0.9);
    }
  });

  it("offers the answer, its closest rival and 'not sure'", () => {
    for (const target of targetsOf("ai-digits-01")) {
      const choices = digitChoices(target);
      expect(new Set(choices).size).toBe(3);
      expect(choices).toContain(answerOf(target));
      expect(kind(digitLayers, "ai-digits-01", target, { digit: UNSURE })).toBe(target.noise === undefined ? "needsExact" : "saysUnsure");
      expect(kind(digitLayers, "ai-digits-01", target, { digit: choices.find((d) => d !== UNSURE && d !== answerOf(target))! })).toBe("otherStrokes");
    }
  });

  it("says what the feedback texts claim", () => {
    const { stage3Prediction, retentionHooks } = specOf("ai-digits-01");
    expect([stage3Prediction.target, retentionHooks.reviewTarget, ...retentionHooks.reviewVariants.map((v) => v.target)].map(answerOf)).toEqual([7, 0, 2, 2]);
  });
});
