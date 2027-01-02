import { describe, expect, it } from "bun:test";
import type { ModuleSpec } from "@versado/core";
import type { LearningModuleInput } from "@versado/validation";
import { diagnosis } from "../diagnosis";
import { INTERACTIVES } from "./index";
import type { Values } from "./types";

// Dynamic path keeps API content outside the web tsconfig's rootDir, as in LogRuler.test.ts.
const contentPath = "../../../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => { modules: LearningModuleInput[] }[] };
const lessons = loadLearningContent().flatMap((course) => course.modules);

/** One text serves the lesson, its practice and its review, so it must be true of each of them. */
function feedback(id: string, where: "lesson" | "review" | number, answer: Values) {
  const lesson = lessons.find((m) => m.id === id)!;
  const spec = lesson.spec as ModuleSpec;
  const def = INTERACTIVES[lesson.interactive]!;
  const target = where === "lesson" ? spec.stage3Prediction.target
    : where === "review" ? spec.retentionHooks.reviewTarget : spec.practice!.items[where]!.target;
  const { tolerance, adaptiveFeedback } = spec.stage3Prediction;
  const verdict = def.evaluate({ ...def.initialValues(spec, 3, target), ...answer }, target, tolerance, spec);
  expect(verdict.correct).toBe(false);
  return diagnosis(adaptiveFeedback, verdict);
}

describe("feedback that fits the exercise on screen", () => {
  it("columns: mixed-up arrows are named without counting the lesson's own recipe", () => {
    // The lesson takes two across arrows and one up arrow; the review takes one and two.
    const lesson = feedback("math-matrix-columns-01", "lesson", { mx: 3, my: 0 });
    const review = feedback("math-matrix-columns-01", "review", { mx: 2, my: 3 });
    expect(review).toBe(lesson);
    expect(review).toStartWith("You mixed the arrows' parts.");
    expect(review).not.toMatch(/once|twice|two/);
  });

  it("logarithm: equal additions are named for tenfold steps as well as doublings", () => {
    const review = feedback("math-logarithm-01", "review", { answer: 100 });
    expect(review).toStartWith("Equal additions miss");
    expect(review).not.toMatch(/doubl|tenfold/);
  });

  it("radians: only the half turn speaks of the opposite edge", () => {
    for (const [where, answer] of [["lesson", { theta: 2.7 }], [2, { theta: 1.3 }], [2, { theta: 3 }], ["review", { theta: 2.7 }]] as const) {
      expect(feedback("math-trig-radians-01", where, answer)).toBe("The dashed gap runs from your ribbon's end to where it should stop.");
    }
    expect(feedback("math-trig-radians-01", "lesson", { theta: 3 })).toContain("opposite edge");
  });

  it("singular: a tile is called narrow only while it looks narrow", () => {
    for (const angle of [40, 60, 75]) expect(feedback("math-singular-01", "lesson", { angle })).toContain("narrow tile");
    for (const angle of [0, 80, 140, 180]) expect(feedback("math-singular-01", "lesson", { angle })).toStartWith("The dashed tile still has area.");
    expect(feedback("math-singular-01", "lesson", { angle: 135 })).toContain("cross at a corner");
  });

  it("never points at something red: a miss is drawn in dashed ink", () => {
    for (const { id, spec } of lessons.filter((l) => /^(math|ai)-/.test(l.id))) {
      expect({ id, red: JSON.stringify(spec).match(/[^"]*\bred\b[^"]*/gi) }).toEqual({ id, red: null });
    }
  });

  it("names a gap by the colour the boards draw it in", () => {
    for (const { id, interactive, spec } of lessons) {
      if (!/^(matrix|circle)-/.test(interactive)) continue;
      const { onCommonMisconception, byKind } = spec.stage3Prediction.adaptiveFeedback;
      for (const text of [onCommonMisconception, ...Object.values(byKind ?? {})]) {
        expect({ id, text, wrongColour: /\b(amber|emerald|rose|blue|slate) gap\b/.test(text!) }).toEqual({ id, text, wrongColour: false });
      }
    }
  });
});

describe("exercises that leave something to do", () => {
  for (const lesson of lessons.filter((m) => /^(math-(vectors|trig|growth)|ai-(learning|neurons|training|attention))$/.test(m.chapterId))) {
    it(`${lesson.id}: no prediction, practice or review opens already solved`, () => {
      const spec = lesson.spec as ModuleSpec;
      const def = INTERACTIVES[lesson.interactive]!;
      const { tolerance } = spec.stage3Prediction;
      const tasks: [string, Values, string[]][] = [
        ["lesson", spec.stage3Prediction.target, []],
        ["review", spec.retentionHooks.reviewTarget, []],
        // A guided item is a demonstration: the system solves it.
        ...(spec.practice?.items ?? []).flatMap((item, i): [string, Values, string[]][] =>
          item.fade === "guided" ? [] : [[`practice ${i + 1}`, item.target, item.presetControls ?? []]]),
      ];
      expect(tasks.length).toBeGreaterThanOrEqual(2);
      for (const [where, target, preset] of tasks) {
        // As LessonPage opens a practice item: the prediction's start, with the presets at their solved value.
        const values = def.initialValues(spec, 3, target);
        const solution = def.solve(target, spec);
        for (const name of preset) values[name] = solution[name] ?? values[name]!;
        expect({ where, solved: def.evaluate(values, target, tolerance, spec).correct }).toEqual({ where, solved: false });
      }
    });
  }
});

describe("plain words until Stage 4", () => {
  /** Names and notation that Stage 4 introduces: before it they would give the rule away or mean nothing yet. */
  const FORMAL = /\b(log(arithm\w*)?|sine?|cos(ine)?|tan(gent)?|radians?|determinant|inverse|reciprocals?|matri(x|ces)|eigen\w*|vectors?|exponent\w*|asymptote)\b|\b1\/[a-z]\b|[₁₂₀]/i;
  for (const lesson of lessons.filter((m) => /^(math-(vectors|trig|growth)|ai-(learning|neurons|training|attention))$/.test(m.chapterId))) {
    it(lesson.id, () => {
      const spec = lesson.spec as ModuleSpec;
      const { stage1Anchoring, stage2Exploration, stage3Prediction } = spec;
      const { onCommonMisconception, onSuccess, onSignError, byKind } = stage3Prediction.adaptiveFeedback;
      const read = [
        stage1Anchoring.caption, stage2Exploration.prompt, stage3Prediction.challengePrompt,
        onCommonMisconception, onSuccess, onSignError, ...Object.values(byKind ?? {}),
        ...[...stage2Exploration.controls, ...INTERACTIVES[lesson.interactive]!.predictionControls(spec, stage3Prediction.target)].map((c) => c.label),
      ];
      expect(read.filter((text) => text && FORMAL.test(text))).toEqual([]);
    });
  }
});
