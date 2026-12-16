import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { LearningModule } from "@versado/core";
import { getInteractive, type Values } from "@/components/learning/interactives";
import { unanswered } from "@/components/learning/controls";
import { correctionValues, startValues } from "@/components/learning/review-check";

// A variable keeps the API's sources out of the web type check.
const contentPath = "../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => { modules: LearningModule[] }[] };

/** Every published lesson must work as a spaced check: on its own board, with a real prediction to make. */
const modules = loadLearningContent().flatMap((c) => c.modules).filter((m) => m.status === "published");

describe("published lessons as review checks", () => {
  for (const module of modules) {
    it(module.id, () => {
      const spec = module.spec;
      const def = getInteractive(module.interactive)!;
      const target = spec.retentionHooks.reviewTarget;
      const { tolerance } = spec.stage3Prediction;
      const controls = def.predictionControls(spec, target);
      const start = startValues(def, spec, target);
      const answer = { ...start, ...def.solve(target, spec) };

      // Short enough for a 10-second check: one prompt, at most two things to set.
      expect(spec.retentionHooks.spacedReviewPrompt.split(/\s+/).length).toBeLessThanOrEqual(12);
      expect(controls.length).toBeGreaterThan(0);
      expect(controls.length).toBeLessThanOrEqual(2);
      // Check stays off until a control moves, so the starting position must never be the answer.
      if (!unanswered(controls, start)) expect(def.evaluate(start, target, tolerance, spec).correct).toBe(false);
      // The worked correction ends on an answer the board itself accepts.
      expect(def.evaluate(answer, target, tolerance, spec).correct).toBe(true);

      const draw = (values: Values, guide: number, done: boolean) =>
        renderToStaticMarkup(
          <def.Board spec={spec} stage={3} values={values} target={target} anchorT={1} changed={null} guide={guide}
            verdict={done ? def.evaluate(answer, target, tolerance, spec) : null} />
        );
      for (const t of [0, 0.37, 1]) {
        expect(draw(correctionValues(start, answer, t, controls), t, t === 1)).not.toMatch(/NaN|undefined|Infinity/);
      }
    });
  }
});
