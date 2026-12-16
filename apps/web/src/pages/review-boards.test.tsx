import { beforeAll, describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { LearningModule } from "@versado/core";
import i18n from "@/i18n";
import { getInteractive, type Values } from "@/components/learning/interactives";
import { unanswered } from "@/components/learning/controls";
import { correctionValues, startValues } from "@/components/learning/review-check";

// A variable keeps the API's sources out of the web type check.
const contentPath = "../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => { modules: LearningModule[] }[] };

/** Every published lesson must work as a spaced check: on its own board, with a real prediction to make. */
const modules = loadLearningContent().flatMap((c) => c.modules).filter((m) => m.status === "published");

// Boards word their own controls, so the real wording has to be loaded even when this file runs alone.
beforeAll(() => i18n.changeLanguage("en"));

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
      for (const t of [0, 0.37, 0.71, 1]) {
        const html = draw(correctionValues(start, answer, t, controls), t, t === 1);
        expect(html).not.toMatch(/NaN|undefined|Infinity/);
        // What the learner reads or hears on the way: never a raw in-between value like 4.1095599.
        const said = [...html.matchAll(/>([^<]+)<|aria-(?:label|valuetext)="([^"]*)"/g)].map((m) => m[1] ?? m[2]);
        expect(said.filter((text) => /\d\.\d{4,}/.test(text ?? ""))).toEqual([]);
      }

      // A decided check keeps the board's own controls, locked: they never vanish from under the button.
      const board = (values: Values, locked: string[], decided: boolean) =>
        renderToStaticMarkup(
          <def.Board spec={spec} stage={3} values={values} target={target} anchorT={1} changed={null} guide={null}
            input={{ controls, onChange: () => {}, locked }}
            verdict={decided ? def.evaluate(answer, target, tolerance, spec) : null} />
        );
      const open = board(start, [], false);
      const over = board(answer, controls.map((c) => c.variableName), true);
      const count = (html: string, what: RegExp) => html.match(what)?.length ?? 0;
      for (const role of [/role="radiogroup"/g, /role="slider"/g, /type="range"/g]) expect(count(over, role)).toBe(count(open, role));
      for (const tag of over.match(/<[a-z]+[^>]*(?:role="radio"|type="range")[^>]*>/g) ?? []) expect(tag).toContain("disabled");
      for (const tag of over.match(/<g[^>]*role="slider"[^>]*>/g) ?? []) expect(tag).toContain('tabindex="-1"');
    });
  }
});
