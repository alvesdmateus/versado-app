import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ModuleSpec } from "@versado/core";
import type { LearningModuleInput } from "@versado/validation";
import { INTERACTIVES } from "./index";
import { snapTo } from "./rail";
import type { Values } from "./types";

// Dynamic path keeps API content outside the web tsconfig's rootDir, as in LogRuler.test.ts.
const contentPath = "../../../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => { modules: LearningModuleInput[] }[] };
const lessons = loadLearningContent().flatMap((course) => course.modules);

/** Width of a board on a 360 px phone: the screen without its gutters, the panel's edge and its padding. */
const BOARD = 318;
/** A fingertip settles within about 2 px of where it aims; the rest is room for a hurried thumb. */
const WOBBLE = 3.4;

/**
 * Placing a known answer is a drag, not a feat: every rail of these lessons accepts a finger that lifts
 * a few pixels off, in the lesson, its practice and its review.
 */
describe("rails a finger can hold", () => {
  for (const id of ["math-inverse-01", "math-compound-growth-01", "math-logarithm-01", "math-log-scale-01"]) {
    const lesson = lessons.find((m) => m.id === id)!;
    const spec = lesson.spec as ModuleSpec;
    const def = INTERACTIVES[lesson.interactive]!;
    const tasks: [string, Values, string[]][] = [
      ["lesson", spec.stage3Prediction.target, []],
      ["review", spec.retentionHooks.reviewTarget, []],
      ...(spec.practice?.items ?? [])
        .filter((item) => item.fade !== "guided")
        .map((item, i): [string, Values, string[]] => [`practice ${i + 2}`, item.target, item.presetControls]),
    ];
    for (const [name, target, preset] of tasks) {
      const controls = def.predictionControls(spec, target);
      for (const control of controls.filter((c) => def.axes?.[c.variableName] && !c.choices && !preset.includes(c.variableName))) {
        it(`${id} ${name}: ${control.variableName}`, () => {
          const answer = { ...def.initialValues(spec, 3, target), ...def.solve(target, spec) };
          const html = renderToStaticMarkup(
            createElement(def.Board, { spec, stage: 3, values: answer, target, verdict: null, anchorT: 1, changed: null, input: { controls, onChange() {} } })
          );
          const width = Number(html.match(/viewBox="\S+ \S+ (\S+) /)![1]);
          const rail = html.split('role="slider"').slice(1).find((part) => part.includes(`aria-label="${control.label}"`))!;
          const [x1, x2, y1, y2] = ["x1", "x2", "y1", "y2"].map((k) => Number(rail.match(new RegExp(`<line ${"x1 x2 y1 y2".split(" ").map((n) => `${n}="([^"]+)"`).join(" ")}[^>]*stroke="transparent"`))![["x1", "x2", "y1", "y2"].indexOf(k) + 1]));
          const pxPerUnit = ((Math.hypot(x2! - x1!, y2! - y1!) / (control.max - control.min)) * BOARD) / width;
          const { tolerance } = spec.stage3Prediction;
          for (const px of [-WOBBLE, -2, 0, 2, WOBBLE]) {
            const landed = snapTo(control, answer[control.variableName]! + px / pxPerUnit);
            expect({ px, landed, correct: def.evaluate({ ...answer, [control.variableName]: landed }, target, tolerance, spec).correct }).toEqual({ px, landed, correct: true });
          }
        });
      }
    }
  }
});
