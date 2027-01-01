import { useId } from "react";
import { useTranslation } from "react-i18next";
import { bandColor, clamp, GROUND, INK, MISS, MUTE } from "../bands";
import { lerp, PlaneGrid, sceneLabel, span, Svg, Tag, usePlane, type PlaneScale } from "./board-kit";
import { PlaneHandle, RAIL_CROSS, RAIL_GUTTER, Rails, useBoardInput } from "./rail";
import type { BoardProps, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * Two valleys of misses with a hill between them (Artificial Intelligence, chapter 3). A ball rolls by the same
 * small steps as on `downhill`, so its start alone decides which valley it ends in. `tilt` above 0 makes the
 * left valley the deeper one. The balls are violet, one filled and one hollow; their steps are blue.
 */
const W = 340;
const H = 280;
const blue = bandColor("blue");
const emerald = bandColor("emerald");
const violet = bandColor("violet");
const RATE = 0.07;
export const STEPS = 16;

export const groundAt = (tilt: number, w: number) => 0.2 * ((w - 2) * (w - 6)) ** 2 + tilt * (w - 4) + 2;
export const steepAt = (tilt: number, w: number) => 0.8 * (w - 2) * (w - 6) * (w - 4) + tilt;
export function roll(tilt: number, from: number, steps = STEPS): number[] {
  const out = [from];
  for (let i = 0; i < steps; i++) out.push(out.at(-1)! - RATE * steepAt(tilt, out.at(-1)!));
  return out;
}
/** The two lowest places and the top of the hill between them, where the ground is level. */
export function levels(tilt: number) {
  const settle = (from: number) => roll(tilt, from, 200).at(-1)!;
  let [lo, hi] = [3, 5];
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (steepAt(tilt, mid) > 0) lo = mid;
    else hi = mid;
  }
  return { left: settle(1.5), right: settle(6.5), hill: (lo + hi) / 2 };
}
export const endsLeft = (tilt: number, from: number) => roll(tilt, from).at(-1)! < levels(tilt).hill;
export const endsDeep = (tilt: number, from: number) => endsLeft(tilt, from) === tilt > 0;

export const DEEP = 1;
export const EACH = 2;
export const SHALLOW = 3;
export function outcome(p: Values) {
  const [a, b] = [endsDeep(p.tilt ?? 0.4, p.at ?? 1.5), endsDeep(p.tilt ?? 0.4, p.to ?? 6.5)];
  return a !== b ? EACH : a ? DEEP : SHALLOW;
}

const hollow = (i: number) => i === 1;

function Ball({ s, tilt, w, i }: { s: PlaneScale; tilt: number; w: number; i: number }) {
  return <circle data-twin="ball" cx={s.x(w)} cy={s.y(groundAt(tilt, w))} r={9} fill={hollow(i) ? GROUND : violet} stroke={hollow(i) ? violet : GROUND} strokeWidth={hollow(i) ? 4 : 2} />;
}

function Board({ spec, stage, values, target, verdict, anchorT, guide, input }: BoardProps) {
  const { t } = useTranslation("learn");
  const s = usePlane({ width: W, height: H, pad: 26, xMin: -0.7, xMax: 8, yMin: 0, yMax: 8 });
  const clip = `${useId().replace(/:/g, "")}-twin`;
  const board = useBoardInput(input, values);
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  const p: Values = stage >= 3 ? target : { ...spec.stage2Exploration.fixed };
  const tilt = p.tilt ?? 0.4;
  const building = stage === 3 && p.build === 1;
  const single = stage === 2 || building || formal;
  const starts = single ? [formal ? (p.at ?? 1.5) : (values.at ?? 1.5)] : [p.at ?? 1.5, p.to ?? 6.5];
  const told = stage !== 3 || !!verdict || guided;
  const wrong = !!verdict && !verdict.correct;
  const { left, right, hill } = levels(tilt);
  const deep = tilt > 0 ? left : right;
  const shallow = tilt > 0 ? right : left;
  const steps = anchoring ? span(anchorT, 0.1, 0.85) * STEPS : guided ? span(guide, 0.05, 0.75) * STEPS : stage === 2 ? (values.steps ?? 0) : STEPS;
  const ground = Array.from({ length: 121 }, (_, i) => `${i ? "L" : "M"}${s.x(i / 15)},${s.y(groundAt(tilt, i / 15))}`).join(" ");
  const missAt = wrong && !building ? (values.end === undefined ? [] : values.end === DEEP ? [deep] : values.end === SHALLOW ? [shallow] : [left, right]) : wrong ? [deep] : [];
  const floor = s.y(0);
  // Two balls in one valley rest side by side.
  const together = starts.length === 2 && told && endsLeft(tilt, starts[0]!) === endsLeft(tilt, starts[1]!);

  return (
    <Svg width={W} height={H} anchoring={anchoring} gutter={{ bottom: RAIL_GUTTER }} label={sceneLabel(spec, stage)}>
      <defs><clipPath id={clip}><rect x={s.x(0)} y={6} width={s.x(8) - s.x(0)} height={H - 20} /></clipPath></defs>
      {!anchoring && <PlaneGrid s={{ ...s, xMin: 0 }} />}
      <path data-twin="ground" d={ground} clipPath={`url(#${clip})`} fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
      {building && <circle data-twin="want" cx={s.x(deep)} cy={s.y(groundAt(tilt, deep))} r={16} fill="none" stroke={emerald} strokeWidth={3} strokeDasharray="2 5" strokeLinecap="round" />}
      {starts.map((from, i) => {
        const rolls = told || (values.one !== undefined && i === 0);
        const path = roll(tilt, from);
        const at = rolls ? Math.min(steps, STEPS) : 0;
        const k = Math.min(STEPS - 1, Math.floor(at));
        const w = lerp(path[k]!, path[k + 1]!, at - k) + (together ? (i ? 0.28 : -0.28) * (at / STEPS) : 0);
        return (
          <g key={i}>
            <line x1={s.x(from)} x2={s.x(from)} y1={s.y(groundAt(tilt, from))} y2={floor} stroke={violet} strokeWidth={2} strokeDasharray="3 4" />
            {[...path.slice(0, k + 1), w].slice(1).map((x, j) => (
              <line key={j} x1={s.x(path[j]!)} y1={s.y(groundAt(tilt, path[j]!))} x2={s.x(x)} y2={s.y(groundAt(tilt, x))} stroke={blue} strokeWidth={4} strokeLinecap="round" />
            ))}
            {at > 0 && path.slice(0, k + 1).map((x, j) => <circle key={j} cx={s.x(x)} cy={s.y(groundAt(tilt, x))} r={3.5} fill={violet} />)}
            <Ball s={s} tilt={tilt} w={w} i={i} />
            {formal && <Tag x={s.x(from)} y={floor + 17} color={violet} size={15}>w₀</Tag>}
          </g>
        );
      })}
      {missAt.map((w) => <circle key={w} data-twin="miss" cx={s.x(w)} cy={s.y(groundAt(tilt, w))} r={20} fill="none" stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />)}
      {formal && <Tag anchor={endsLeft(tilt, starts[0]!) ? "start" : "end"} x={s.x(starts[0]!) + (endsLeft(tilt, starts[0]!) ? 7 : -7)} y={s.y(groundAt(tilt, endsLeft(tilt, starts[0]!) ? left : right)) + 26} color={INK} size={14}>local minimum</Tag>}
      {!anchoring && !formal && (
        <>
          <Tag x={s.x(hill)} y={16} color={MUTE} size={12} weight={600}>{t("downhill.total")}</Tag>
          <Tag x={s.x(8)} y={floor + 17} anchor="end" color={MUTE} size={12} weight={600}>{t("downhill.knob")}</Tag>
        </>
      )}
      <Rails input={input} values={values} bind={{ at: { axis: "x", at: s.x, cross: H + RAIL_CROSS, reach: floor } }} />
      {board.can("at") && <PlaneHandle x={s.x(starts[0]!)} y={s.y(groundAt(tilt, starts[0]!))} color={violet} cursor="ew-resize" r={9} onDrag={(pt) => board.set("at", clamp(s.fromX(pt.x), 1, 7))} />}
    </Svg>
  );
}

const solve = (target: Values): Values => (target.build === 1 ? { at: (target.tilt ?? 0.4) > 0 ? 2 : 6 } : { end: outcome(target), one: 1 });

export const twinValleys: InteractiveDefinition = {
  Board,
  axes: { at: "x" },
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target);
    const controls = spec.stage2Exploration.controls;
    if (stage === 3) return target.build === 1 ? { at: controls.find((c) => c.variableName === "at")!.initial } : {};
    return Object.fromEntries(controls.map((c) => [c.variableName, c.initial]));
  },
  predictionControls(spec, target) {
    if (target.build === 1) {
      const c = spec.stage2Exploration.controls.find((x) => x.variableName === "at")!;
      return [{ variableName: c.variableName, label: c.label, min: c.min, max: c.max, step: c.step, colorToken: c.colorToken }];
    }
    const choiceLabels = { [DEEP]: "lesson.choice.twin-valleys.deep", [EACH]: "lesson.choice.twin-valleys.each", [SHALLOW]: "lesson.choice.twin-valleys.shallow" };
    return [{ variableName: "end", label: "They end", min: DEEP, max: SHALLOW, step: 1, colorToken: "slate", choices: [DEEP, EACH, SHALLOW], choiceLabels }];
  },
  solve,
  evaluate(values, target): Verdict {
    if (target.build === 1) {
      const at = values.at ?? 0;
      return endsDeep(target.tilt ?? 0.4, at) ? { correct: true, delta: 0 } : { correct: false, delta: at - solve(target).at!, kind: "wrongHill" };
    }
    const delta = (values.end ?? NaN) - outcome(target);
    if (delta === 0) return { correct: true, delta: 0 };
    return { correct: false, delta, kind: values.end === DEEP ? "alwaysLowest" : values.end === EACH ? "alwaysApart" : "startIrrelevant" };
  },
  formatDelta: () => "",
};
