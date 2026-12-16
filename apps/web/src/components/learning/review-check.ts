import type { ModuleSpec } from "@versado/core";
import type { ControlDef, InteractiveDefinition, Values } from "./interactives";
import { unanswered } from "./controls";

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
 * A picked option has no halfway: it switches at once.
 */
export function correctionValues(from: Values, to: Values, t: number, controls: ControlDef[]): Values {
  const out: Values = { ...from, ...to };
  for (const c of controls) {
    const a = from[c.variableName];
    const b = to[c.variableName];
    if (!c.choices && a !== undefined && b !== undefined) out[c.variableName] = a + (b - a) * t;
  }
  return out;
}
