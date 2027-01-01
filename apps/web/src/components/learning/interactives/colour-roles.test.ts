import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ModuleSpec } from "@versado/core";
import type { LearningModuleInput } from "@versado/validation";
import { bandColor } from "../bands";
import { INTERACTIVES } from "./index";
import type { BoardProps } from "./types";

// Dynamic path keeps API content outside the web tsconfig's rootDir, as in LogRuler.test.ts.
const contentPath = "../../../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => { modules: LearningModuleInput[] }[] };

/** Chapters whose lessons follow docs/colour-roles-mathematics.md, or give their own course one set of roles. Add one when its lessons change. */
const FOLLOWING = ["math-vectors", "math-trig", "math-algebra", "math-calculus", "ai-learning", "ai-neurons", "ai-training", "ai-attention"];
const lessons = loadLearningContent()
  .flatMap((course) => course.modules)
  .filter((m) => FOLLOWING.includes(m.chapterId!) && m.status === "published");

const NO_ROLE = /band-(amber|rose)/;

function boards(lesson: LearningModuleInput) {
  const spec = lesson.spec as ModuleSpec;
  const { Board, initialValues, predictionControls, evaluate, solve } = INTERACTIVES[lesson.interactive]!;
  const { target, tolerance } = spec.stage3Prediction;
  const opened = initialValues(spec, 3, target);
  const draw = (props: Partial<BoardProps>) =>
    renderToStaticMarkup(createElement(Board, { spec, stage: 3, values: opened, target, verdict: null, anchorT: 1, changed: null, ...props }));
  return {
    anchoring: draw({ stage: 1, target: {} }),
    exploring: draw({ stage: 2, values: initialValues(spec, 2, {}), target: {}, input: { controls: spec.stage2Exploration.controls, onChange() {} } }),
    predicting: draw({ input: { controls: predictionControls(spec, target), onChange() {} } }),
    missed: draw({ verdict: evaluate(opened, target, tolerance, spec) }),
    formal: draw({ stage: 4, values: solve(target, spec) }),
  };
}

describe("colour roles", () => {
  it("covers every published lesson of the chapters that follow them", () => {
    for (const chapter of FOLLOWING) expect(lessons.some((m) => m.chapterId === chapter)).toBe(true);
  });

  for (const lesson of lessons) {
    it(`${lesson.id} has no amber or rose, on the board, its controls or in the formula`, () => {
      expect(Object.entries(boards(lesson)).filter(([, html]) => NO_ROLE.test(html)).map(([stage]) => stage)).toEqual([]);
      expect(JSON.stringify(lesson.spec)).not.toMatch(/\b(amber|rose)\b/);
    });

    it(`${lesson.id} draws each symbol of the formula in the colour its board gives it`, () => {
      const { formal } = boards(lesson);
      const missing = lesson.spec.stage4Formalization.colorMapping.filter((c) => !formal.includes(bandColor(c.colorToken)));
      expect(missing.map((c) => `${c.symbol}: ${c.colorToken}`)).toEqual([]);
    });
  }
});
