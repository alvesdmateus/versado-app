import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { LearningModule } from "@versado/core";
import { getInteractive, type Values } from "@/components/learning/interactives";
import { snapTo } from "@/components/learning/interactives/rail";
import { unanswered } from "@/components/learning/controls";
import { practiceStart } from "@/components/learning/practice-start";

// A variable keeps the API's sources out of the web type check.
const contentPath = "../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => { modules: LearningModule[] }[] };

/** Every practice item of every course, drafts included: a lesson must not ship with one that answers itself. */
const items = loadLearningContent()
  .flatMap((course) => course.modules)
  .flatMap((module) => (module.spec.practice?.items ?? []).map((item, i) => ({ module, item, name: `${module.id} practice ${i + 1}` })));

describe("practice items", () => {
  it("the assisted square counts its two squares and leaves both strips to the learner", () => {
    const { module, item } = items.find((i) => i.item.target.squares === 1)!;
    const def = getInteractive(module.interactive)!;
    const values = practiceStart(def, module.spec, item);
    const html = renderToStaticMarkup(createElement(def.Board, { spec: module.spec, stage: 3, values, target: item.target, verdict: null, anchorT: 1, changed: null }));
    const numbers = [...html.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]);
    expect(numbers.filter((n) => n === "?")).toHaveLength(2);
    expect(numbers).toEqual(expect.arrayContaining(["25", "4"]));
    expect(numbers).not.toContain("10");
  });

  // A guided item is watched, not answered.
  for (const { module, item, name } of items.filter((i) => i.item.fade !== "guided")) {
    it(`${name} leaves something to predict`, () => {
      const { spec } = module;
      const def = getInteractive(module.interactive)!;
      const start = practiceStart(def, spec, item);
      const ready = !unanswered(def.predictionControls(spec, item.target), start);
      const solved = ready && def.evaluate(start, item.target, spec.stage3Prediction.tolerance, spec).correct;
      expect(solved).toBe(false);
    });
  }

  // Draft boards may not be drawn yet, so only published lessons are solved.
  for (const { module, item, name } of items.filter((i) => i.module.status === "published")) {
    it(`${name} has an answer its own controls can give`, () => {
      const { spec } = module;
      const def = getInteractive(module.interactive)!;
      const answer: Values = { ...practiceStart(def, spec, item), ...def.solve(item.target, spec) };
      const controls = def.predictionControls(spec, item.target);
      expect(controls.length).toBeLessThanOrEqual(2);
      // A preset is put in its exact place for the learner; the rest they set themselves.
      for (const c of controls.filter((c) => !item.presetControls.includes(c.variableName))) {
        const v = answer[c.variableName]!;
        if (c.choices) expect(c.choices).toContain(v);
        else {
          // The nearest mark on the rail must be close enough.
          expect(v).toBeGreaterThanOrEqual(c.min);
          expect(v).toBeLessThanOrEqual(c.max);
          answer[c.variableName] = snapTo(c, v);
        }
      }
      expect(def.evaluate(answer, item.target, spec.stage3Prediction.tolerance, spec).correct).toBe(true);
    });
  }
});
