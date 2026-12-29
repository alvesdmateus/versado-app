import { afterAll, describe, expect, it } from "bun:test";
import type { TFunction } from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import type { LearningModule, ModuleSpec } from "@versado/core";
import i18n from "@/i18n";
import { getInteractive, type InteractiveDefinition, type Values } from "./index";
import { reviewCount, reviewSpec } from "../review-check";
import { describeControls, spokenContext } from "./spoken";
import { SPOKEN } from "./spoken-boards";

// A variable keeps the API's sources out of the web type check.
const contentPath = "../../../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => { modules: LearningModule[] }[] };

const published = loadLearningContent()
  .flatMap((c) => c.modules)
  .filter((m) => m.status === "published");

const LANGS = ["en", "pt", "es", "fr", "de"];
afterAll(() => i18n.changeLanguage("en"));

/** Every prediction a learner meets in a lesson: the gate, each practice item and each question of its checks. */
const tasksOf = ({ spec }: LearningModule): { name: string; spec: ModuleSpec; target: Values; locked: string[] }[] => [
  { name: "lesson", spec, target: spec.stage3Prediction.target, locked: [] },
  ...(spec.practice?.items ?? []).map((item, i) => ({ name: `practice ${i + 1}`, spec, target: item.target, locked: item.presetControls ?? [] })),
  ...Array.from({ length: reviewCount(spec) }, (_, i) => {
    const asked = reviewSpec(spec, i);
    return { name: i === 0 ? "review" : `review ${i + 1}`, spec: asked, target: asked.retentionHooks.reviewTarget, locked: [] };
  }),
];

const unescape = (html: string) =>
  html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** A sentence fit to be read aloud: no missing wording, no hole, no raw float. */
function expectSpeakable(text: string) {
  expect(text.trim()).not.toBe("");
  expect(text).not.toMatch(/spoken\.|\{\{|NaN|undefined|Infinity|\d[.,]\d{4,}/);
}

/** Every way to miss with one control at fault, among the ones the learner may move. */
function missesOf(def: InteractiveDefinition, module: LearningModule, target: Values, locked: string[]): Values[] {
  const { spec } = module;
  const answer = { ...def.initialValues(spec, 3, target), ...def.solve(target, spec) };
  return def
    .predictionControls(spec, target)
    .filter((control) => !locked.includes(control.variableName))
    .flatMap((control) => (control.choices ?? [control.min, control.max]).map((v) => ({ ...answer, [control.variableName]: v })))
    .filter((values) => !def.evaluate(values, target, spec.stage3Prediction.tolerance, spec).correct);
}

/**
 * Boards whose task states a number that happens to equal the numeric choice to be predicted. Each one was
 * read by hand: the number is drawn on the board for another reason, so saying it gives nothing away.
 */
const COINCIDENCES: Record<string, string[]> = {
  // The wall stands 1 from the centre; the beam also hits it at height 1.
  "math-trig-tangent-01": ["practice 2"],
  // The arch's heights are drawn. That the area grows as fast as the edge is tall is the idea to predict.
  "math-ftc-01": ["practice 1", "practice 2", "practice 3"],
};

describe("spoken prediction tasks", () => {
  it("covers published lessons", () => expect(published.length).toBeGreaterThan(0));

  for (const module of published) {
    const { interactive } = module;
    const def = getInteractive(interactive)!;
    const { tolerance } = module.spec.stage3Prediction;

    it(`${module.id} has a spoken target`, () => {
      // Missing? Describe the board's task in `spoken-boards.ts`: what a sighted learner can read off it.
      expect(SPOKEN[interactive]).toBeDefined();
    });
    if (!SPOKEN[interactive]) continue;
    const spoken = SPOKEN[interactive]!;

    for (const { name, spec, target, locked } of tasksOf(module)) {
      it(`${module.id}, ${name}`, async () => {
        const start = def.initialValues(spec, 3, target);
        for (const name of locked) start[name] = def.solve(target, spec)[name]!;
        const answer = { ...start, ...def.solve(target, spec) };
        const misses = missesOf(def, { ...module, spec }, target, locked);
        const miss = misses[0]!;
        expect(misses.length).toBeGreaterThan(0);

        for (const language of LANGS) {
          await i18n.changeLanguage(language);
          // Built per language: some boards word their own controls.
          const controls = def.predictionControls(spec, target);
          const t = i18n.getFixedT(language, "learn") as TFunction as (key: string, vars?: Record<string, string | number>) => string;
          const context = (values: Values, judged = false) =>
            spokenContext(
              def,
              { spec, target, values, verdict: judged ? def.evaluate(values, target, tolerance, spec) : null },
              t,
              language
            );

          const problem = spoken.problem(context(start));
          const gap = spoken.gap(context(miss, true));
          const moves = [spoken.now?.(context(start)), describeControls(context(start), { controls, locked, onChange: () => {} }, t)]
            .filter(Boolean)
            .join(" ");
          for (const text of [problem, moves]) expectSpeakable(text);
          for (const values of misses) {
            const said = spoken.gap(context(values, true));
            expectSpeakable(said);
            // A miss is never "0 away": the sentence must name what is off.
            expect(said).not.toMatch(/: 0 (?!.*[+−]\d)/);
          }

          // The task is the same whatever the learner has set, so it can never echo the answer back.
          expect(spoken.problem(context(answer))).toBe(problem);
          expect(spoken.problem(context(miss))).toBe(problem);

          const draw = (values: Values, judged: boolean, stage: 2 | 3 = 3) =>
            unescape(
              renderToStaticMarkup(
                <def.Board
                  spec={spec}
                  stage={stage}
                  values={values}
                  target={target}
                  anchorT={1}
                  changed={null}
                  guide={null}
                  verdict={judged ? def.evaluate(values, target, tolerance, spec) : null}
                  input={{ controls, locked, onChange: () => {} }}
                />
              )
            );
          const open = draw(start, false);
          const missed = draw(miss, true);
          const solved = draw(answer, true);
          expect(open).toContain(problem);
          expect(open).toContain(moves);
          // The gap is for after commitment, and only when there is one.
          expect(open).not.toContain(gap);
          expect(missed).toContain(gap);
          expect(solved).not.toContain(gap);
          expect(draw(start, false, 2)).not.toContain(problem);
          // A picture that holds controls must not be an `img`: that role hides its children.
          expect(open).toMatch(/<svg[^>]*role="group"/);
          expect(open).not.toMatch(/<svg[^>]*role="img"[^>]*aria-describedby/);
        }
      });

      // A blank to fill is not a result to guess: the task states the goal the pieces must reach.
      const picked = def.predictionControls(spec, target).find((c) => c.choices && !c.choiceLabels && !c.optionLabels && !c.piece);
      if (picked && !COINCIDENCES[module.id]?.includes(name)) {
        it(`${module.id}, ${name} keeps its answer unsaid`, () => {
          const t = i18n.getFixedT("en", "learn") as TFunction as (key: string) => string;
          const c = spokenContext(def, { spec, target, values: {}, verdict: null }, t, "en");
          const numbers = spoken.problem(c).match(/−?\d+(\.\d+)?/g) ?? [];
          expect(numbers).not.toContain(c.num(def.solve(target, spec)[picked.variableName]!));
        });
      }
    }
  }
});
