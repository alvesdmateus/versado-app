import type { ModuleSpec } from "@versado/core";
import type { ControlDef, InteractiveDefinition, Values } from "./interactives";
import { snapTo } from "./interactives/rail";
import { unanswered } from "./controls";

/** How many questions a lesson's checks take turns between. Lessons seeded before variants existed have one. */
export const reviewCount = (spec: ModuleSpec) => 1 + (spec.retentionHooks.reviewVariants?.length ?? 0);

/** The lesson as question `turn` asks it: everything that reads the review, boards included, sees that question. */
export function reviewSpec(spec: ModuleSpec, turn: number): ModuleSpec {
  const variant = spec.retentionHooks.reviewVariants?.[turn - 1];
  if (!variant) return spec;
  return {
    ...spec,
    // Some boards name their picture after the question.
    stage3Prediction: { ...spec.stage3Prediction, challengePrompt: variant.prompt },
    retentionHooks: {
      ...spec.retentionHooks,
      spacedReviewPrompt: variant.prompt,
      reviewTarget: variant.target,
      reviewOnSuccess: variant.onSuccess,
    },
  };
}

/**
 * Where a spaced check starts. Some lessons explore from the very value their review asks for;
 * such a check opens at the end of the rail instead, so there is always a prediction to make.
 */
export function startValues(def: InteractiveDefinition, spec: ModuleSpec, target: Values): Values {
  const start = def.initialValues(spec, 3, target);
  const controls = def.predictionControls(spec, target);
  const solves = (v: Values) => def.evaluate(v, target, spec.stage3Prediction.tolerance, spec).correct;
  if (unanswered(controls, start) || !solves(start)) return start;
  for (const c of controls.filter((x) => !x.choices))
    for (const end of [c.min, c.max]) {
      const moved = { ...start, [c.variableName]: end };
      if (!solves(moved)) return moved;
    }
  return start;
}

/**
 * Values on the way from the learner's answer to the right one, for the worked correction.
 * They move in the control's own steps, the only values the boards write as labels.
 * A picked option has no halfway: it switches at once.
 */
export function correctionValues(from: Values, to: Values, t: number, controls: ControlDef[]): Values {
  const out: Values = { ...from, ...to };
  if (t >= 1) return out;
  for (const c of controls) {
    const a = from[c.variableName];
    const b = to[c.variableName];
    if (!c.choices && a !== undefined && b !== undefined) out[c.variableName] = snapTo(c, a + (b - a) * t);
  }
  return out;
}
