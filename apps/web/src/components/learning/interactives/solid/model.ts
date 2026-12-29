import type { ModuleSpec, ModuleStage } from "@versado/core";
import { signed } from "../../bands";
import type { ControlDef, Values, Verdict } from "../types";
import type { Dims } from "./projection";

/**
 * What the solid board knows without drawing anything. A lesson names the box with `w`, `d` and `h` (cubes across,
 * cubes deep, layers): in `fixed`, as a control to explore, or in a target. `fixed.top: 1` opens the board from above.
 * The prediction asks for all the cubes in the target box.
 */
export const REFERENCE: Dims = { w: 3, d: 2, h: 3 };
const NAMES = ["w", "d", "h"] as const;

const whole = (n: number) => Math.max(1, Math.round(n));

/** The box in the first source that names each side. */
function boxFrom(...sources: (Values | undefined)[]): Dims {
  const side = (name: keyof Dims) => whole(sources.find((s) => s?.[name] !== undefined)?.[name] ?? REFERENCE[name]);
  return { w: side("w"), d: side("d"), h: side("h") };
}

/** The box a question is about. */
export const asked = (target: Values, spec?: ModuleSpec) => boxFrom(target, spec?.stage2Exploration.fixed);

/** The box on the board. While predicting it is the question's own, whatever has been set before. */
export const boxOf = (spec: ModuleSpec, stage: ModuleStage, values: Values, target: Values) =>
  stage === 3 ? asked(target, spec) : boxFrom(values, spec.stage2Exploration.fixed, target);

/** The largest box of the whole lesson: one scale fits them all, so a cube never changes size. */
export function largestOf(spec: ModuleSpec, target: Values): Dims {
  const { fixed, controls } = spec.stage2Exploration;
  const boxes = [
    boxFrom(Object.fromEntries(controls.map((c) => [c.variableName, c.max])), fixed, spec.stage3Prediction.target),
    ...[target, spec.stage3Prediction.target, ...(spec.practice?.items ?? []).map((item) => item.target)].map((t) => asked(t, spec)),
  ];
  const [w, d, h] = NAMES.map((name) => Math.max(...boxes.map((box) => box[name])));
  return { w: w!, d: d!, h: h! };
}

export const cubes = ({ w, d, h }: Dims) => w * d * h;

/**
 * The boxes for "how many cubes": the true count, then what someone gets who counts one layer, forgets one layer,
 * counts the squares on the faces in view, or adds the three edges. In ascending order, so position tells nothing.
 */
export function choicesFor(box: Dims): number[] {
  const { w, d, h } = box;
  const truth = cubes(box);
  const layer = w * d;
  const out = [truth];
  for (const c of [layer, truth - layer, layer + w * h + d * h, w + d + h, truth + layer, truth + 1, truth + 2, truth + 3]) {
    if (c > 0 && !out.includes(c) && out.length < 4) out.push(c);
  }
  return out.sort((a, b) => a - b);
}

/** How many whole layers an answer left out, or 0 when it did not count in layers. */
export function layersLeftOut(box: Dims, total: number | undefined): number {
  const layer = box.w * box.d;
  return total !== undefined && total > 0 && total < cubes(box) && total % layer === 0 ? box.h - total / layer : 0;
}

export const rules = {
  initialValues(spec: ModuleSpec, stage: ModuleStage, target: Values): Values {
    // Nothing is picked until the learner commits to a count.
    if (stage === 3) return { ...asked(target, spec) };
    if (stage === 4) return rules.solve(target, spec);
    const box = boxFrom(spec.stage2Exploration.fixed, target);
    return { ...box, ...Object.fromEntries(spec.stage2Exploration.controls.map((c) => [c.variableName, c.initial])) };
  },
  predictionControls(spec: ModuleSpec, target: Values): ControlDef[] {
    const choices = choicesFor(asked(target, spec));
    return [{ variableName: "total", label: "Cubes", min: choices[0]!, max: choices[choices.length - 1]!, step: 1, colorToken: "slate", choices }];
  },
  solve(target: Values, spec?: ModuleSpec): Values {
    const box = asked(target, spec);
    return { ...box, total: cubes(box) };
  },
  /** Named misses: `partial` (counted only some of the layers), `additive` (added the three edges). */
  evaluate(values: Values, target: Values, _tolerance: number, spec?: ModuleSpec): Verdict {
    const box = asked(target, spec);
    const delta = (values.total ?? 0) - cubes(box);
    if (delta === 0) return { correct: true, delta };
    if (layersLeftOut(box, values.total) > 0) return { correct: false, delta, kind: "partial" };
    if (values.total === box.w + box.d + box.h) return { correct: false, delta, kind: "additive" };
    return { correct: false, delta };
  },
  formatDelta: (v: Verdict) => signed(v.delta),
};
