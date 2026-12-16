import { describe, expect, it } from "bun:test";
import type { LearningModule } from "@versado/core";
import { getInteractive } from "@/components/learning/interactives";
import { unanswered } from "@/components/learning/controls";
import { practiceStart } from "@/components/learning/practice-start";

// A variable keeps the API's sources out of the web type check.
const contentPath = "../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => { modules: LearningModule[] }[] };

/** Every practice item of every course, drafts included: a lesson must not ship with one that answers itself. */
const items = loadLearningContent()
  .flatMap((course) => course.modules)
  .flatMap((module) => (module.spec.practice?.items ?? []).map((item, i) => ({ module, item, name: `${module.id} practice ${i + 1}` })))
  // A guided item is watched, not answered.
  .filter(({ item }) => item.fade !== "guided");

describe("practice items", () => {
  for (const { module, item, name } of items) {
    it(`${name} leaves something to predict`, () => {
      const { spec } = module;
      const def = getInteractive(module.interactive)!;
      const start = practiceStart(def, spec, item);
      const ready = !unanswered(def.predictionControls(spec, item.target), start);
      const solved = ready && def.evaluate(start, item.target, spec.stage3Prediction.tolerance, spec).correct;
      expect(solved).toBe(false);
    });
  }
});
