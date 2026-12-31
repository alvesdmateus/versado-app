import type { ModuleSpec } from "@versado/core";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { bandColor, clamp, GROUND, INK, MISS, MUTE, SEAM, signed } from "../bands";
import { Arrow, lerp, PlaneGrid, sceneLabel, span, Svg, Tag, usePlane, useSettle, type PlaneScale } from "./board-kit";
import { PlaneHandle, RAIL_CROSS, RAIL_GUTTER, Rails, useBoardInput } from "./rail";
import type { BoardProps, ControlDef, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * A ball on the valley of misses (Artificial Intelligence, chapter 1): across is the knob, up the rule's total
 * miss. `stage2Exploration.fixed.mode`:
 *  1 feel: fog hides the valley, and only the ground under the ball says which way and how far to step;
 *  2 rate: the same ground, with steps of another size: they creep, settle or climb out.
 * The knob's place is violet as in the whole course, the ground's steepness emerald, a step blue.
 */
const W = 340;
const H = 280;
const blue = bandColor("blue");
const emerald = bandColor("emerald");
const violet = bandColor("violet");
const EPS = 1e-9;
/** Half the ground that shows through the fog. */
const SIGHT = 0.8;
/** From this steepness on, the step is a long one. */
const STEEP = 1.2;
export const WALK = 6;

export const hillMode = (spec?: ModuleSpec) => spec?.stage2Exploration.fixed?.mode ?? 1;

export interface Valley {
  low: number;
  width: number;
  base: number;
}
export const valleyOf = (p: Values): Valley => ({ low: p.low ?? 4, width: p.width ?? 0.25, base: p.base ?? 0.4 });
export const costAt = (v: Valley, w: number) => v.width * (w - v.low) ** 2 + v.base;
export const slopeAt = (v: Valley, w: number) => 2 * v.width * (w - v.low);
/** Every place the ball stands on, its start included. */
export function walk(v: Valley, from: number, rate: number, steps: number): number[] {
  const out = [from];
  for (let i = 0; i < steps; i++) out.push(out.at(-1)! - rate * slopeAt(v, out.at(-1)!));
  return out;
}

export const CREEPS = 1;
export const SETTLES = 2;
export const CLIMBS = 3;
/** Where a walk ends: hardly started, at the bottom, or higher than it began. */
export function walkEnd(v: Valley, from: number, rate: number, steps = WALK) {
  const end = Math.abs(walk(v, from, rate, steps).at(-1)! - v.low);
  return end > Math.abs(from - v.low) ? CLIMBS : end <= 0.4 ? SETTLES : CREEPS;
}

const sample = (s: PlaneScale, v: Valley, from: number, to: number) =>
  Array.from({ length: 61 }, (_, i) => {
    const w = lerp(from, to, i / 60);
    return `${i ? "L" : "M"}${s.x(w)},${s.y(costAt(v, w))}`;
  }).join(" ");

/** The ground under the ball, as a short straight piece. */
function Ground({ s, v, w }: { s: PlaneScale; v: Valley; w: number }) {
  const m = slopeAt(v, w);
  const reach = 26 / Math.hypot(s.xUnit, m * s.yUnit);
  return <line data-hill="ground" x1={s.x(w - reach)} x2={s.x(w + reach)} y1={s.y(costAt(v, w) - m * reach)} y2={s.y(costAt(v, w) + m * reach)} stroke={emerald} strokeWidth={6} strokeLinecap="round" />;
}

const Ball = ({ s, v, w, r = 9 }: { s: PlaneScale; v: Valley; w: number; r?: number }) => (
  <circle data-hill="ball" cx={s.x(w)} cy={s.y(costAt(v, w))} r={r} fill={violet} stroke={GROUND} strokeWidth={2} />
);

/** The rule this place of the knob gives, small, in the empty middle of the valley. */
function RuleHere({ s, v, w }: { s: PlaneScale; v: Valley; w: number }) {
  const [bw, bh] = [84, 62];
  const x = clamp(s.x(v.low) - bw / 2, 30, W - bw - 8);
  const y = 14;
  const rise = (at: number, dx: number) => y + bh - 8 - dx * (0.2 + 0.1 * at) * (bh - 16) * 1.25;
  return (
    <g data-hill="rule">
      <rect x={x} y={y} width={bw} height={bh} rx={4} fill={GROUND} stroke={SEAM} strokeWidth={1.5} />
      <line x1={x + 8} x2={x + bw - 8} y1={rise(w, 0)} y2={rise(w, 1)} stroke={INK} strokeWidth={3} strokeLinecap="round" />
      {[0.3, 0.6, 0.9].map((dx, i) => <circle key={dx} cx={x + 8 + dx * (bw - 16)} cy={rise(v.low, dx) + [-3, 4, -2][i]!} r={4} fill={emerald} />)}
    </g>
  );
}

function Fog({ s, at }: { s: PlaneScale; at: number }) {
  const [x0, x1] = [s.x(s.xMin), s.x(s.xMax)];
  const [y0, y1] = [s.y(s.yMax), s.y(0)];
  const [a, b] = [Math.max(x0, s.x(at - SIGHT)), Math.min(x1, s.x(at + SIGHT))];
  return (
    <g data-hill="fog" aria-hidden>
      {[[x0, a], [b, x1]].map(([from, to], i) => to! > from! && <rect key={i} x={from} y={y0} width={to! - from!} height={y1 - y0} fill={SEAM} opacity={0.45} />)}
    </g>
  );
}

function Board({ spec, stage, values, target, verdict, anchorT, guide, changed, input }: BoardProps) {
  const { t } = useTranslation("learn");
  const s = usePlane({ width: W, height: H, pad: 26, xMin: -0.7, xMax: 8, yMin: 0, yMax: 8 });
  const clip = `${useId().replace(/:/g, "")}-plane`;
  const mode = hillMode(spec);
  const p: Values = stage >= 3 ? target : { ...spec.stage2Exploration.fixed };
  const v = valleyOf(p);
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  const wrong = !!verdict && !verdict.correct;
  const finding = stage === 3 && p.build === 1;
  const board = useBoardInput(input, values);
  const open = !anchoring && (stage !== 3 || !!verdict || (guided && guide > 0.5));
  const [lift = 0] = useSettle([open ? 1 : 0], stage === 3 && !guided);

  // Where the ball stands, and the steps it takes from there.
  const rate = mode === 1 ? 1 : ((stage === 2 || finding ? values.rate : undefined) ?? p.rate ?? 1);
  const from = mode === 1 ? (stage === 2 || finding ? (values.w ?? p.at ?? 1) : (p.at ?? 1)) : (p.at ?? 1);
  const steps = mode === 1 || formal ? 1 : stage === 2 ? (values.steps ?? 1) : open ? WALK : 1;
  const places = walk(v, from, rate, steps);
  const shownSteps = guided && mode === 2 ? Math.max(1, Math.round(guide * WALK)) : steps;
  const path = guided && mode === 2 ? walk(v, from, rate, shownSteps) : places;
  const next = places[1]!;
  const slope = slopeAt(v, from);
  const chosen = wrong && mode === 1 && !finding ? (values.side ?? 0) * (values.size === 2 ? 2 : 0.6) : undefined;

  if (anchoring) {
    const reach = <T,>(list: T[], at: number) => Math.min(list.length - 2, Math.floor(at));
    if (mode === 2) {
      // Three valleys side by side: a creeping, a settling and a climbing ball, one after another.
      const runs = [{ rate: 0.2, n: WALK }, { rate: 1.4, n: WALK }, { rate: 4.4, n: 3 }];
      return (
        <Svg width={W} height={H} anchoring gutter={{ bottom: RAIL_GUTTER }} label={sceneLabel(spec, stage)}>
          {runs.map((run, r) => {
            const left = 14 + r * 108;
            const mini: PlaneScale = { ...s, x: (w) => left + (w * 96) / 8, y: (c) => 214 - (c * 150) / 8, xUnit: 12, yUnit: 18.75 };
            const spots = walk(v, 1.5, run.rate, run.n);
            const at = span(anchorT, 0.02 + r * 0.32, 0.3 + r * 0.32) * run.n;
            const i = reach(spots, at);
            const w = lerp(spots[i]!, spots[i + 1]!, clamp((at - i) * 1.6, 0, 1));
            return (
              <g key={r}>
                <path d={sample(mini, v, 0, 8)} fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
                {[...spots.slice(0, i + 1), w].slice(1).map((x, k) => (
                  <line key={k} x1={mini.x(spots[k]!)} y1={mini.y(costAt(v, spots[k]!))} x2={mini.x(x)} y2={mini.y(costAt(v, x))} stroke={blue} strokeWidth={2.5} strokeLinecap="round" />
                ))}
                {spots.slice(0, i + 1).map((x, k) => <Ball key={k} s={mini} v={v} w={x} r={3.5} />)}
                <Ball s={mini} v={v} w={w} r={8} />
              </g>
            );
          })}
        </Svg>
      );
    }
    // Step after step through the fog; it lifts once the ground is level.
    const spots = walk(v, 0.8, 1.2, 5);
    const at = span(anchorT, 0, 0.9) * 5;
    const i = reach(spots, at);
    const w = lerp(spots[i]!, spots[i + 1]!, clamp((at - i) * 1.6, 0, 1));
    const clear = anchorT > 0.94;
    return (
      <Svg width={W} height={H} anchoring gutter={{ bottom: RAIL_GUTTER }} label={sceneLabel(spec, stage)}>
        <path d={sample(s, v, clear ? 0 : Math.max(0, w - SIGHT), clear ? 8 : Math.min(8, w + SIGHT))} fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
        {!clear && <Fog s={s} at={w} />}
        {spots.slice(0, i + 1).map((x, k) => <Ball key={k} s={s} v={v} w={x} r={4} />)}
        <Ground s={s} v={v} w={w} />
        <Ball s={s} v={v} w={w} />
      </Svg>
    );
  }

  const near = (w: number) => w >= s.xMin - 0.2 && w <= s.xMax + 0.2 && costAt(v, w) <= s.yMax + 0.4;
  // The steepness stands under the valley's wall, or inside it where the wall meets the axis.
  const under = slope > 0 ? s.x(from) < W - 60 : s.x(from) > 66;
  const side = (slope > 0 ? 1 : -1) * (under ? 1 : -1);
  const floor = s.y(0);
  return (
    <Svg width={W} height={H} gutter={{ bottom: RAIL_GUTTER }} label={sceneLabel(spec, stage)}>
      <defs><clipPath id={clip}><rect x={14} y={6} width={W - 28} height={H - 20} /></clipPath></defs>
      <PlaneGrid s={s} />
      <g clipPath={`url(#${clip})`}>
        <path data-hill="valley" d={sample(s, v, 0, 8)} fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" opacity={stage === 3 && !guided ? lift : open ? 1 : 0} />
        {!open && <path d={sample(s, v, Math.max(0, from - SIGHT), Math.min(8, from + SIGHT))} fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />}
      </g>
      {!open && <Fog s={s} at={from} />}
      {mode === 1 && stage !== 3 && <RuleHere s={s} v={v} w={from} />}

      {/* The knob under the ball, and the step the ground asks for */}
      {mode === 1 && (
        <g key={`w-${changed?.tick ?? 0}`}>
          <line x1={s.x(from)} x2={s.x(from)} y1={s.y(costAt(v, from))} y2={floor} stroke={violet} strokeWidth={2} strokeDasharray="3 4" />
          {open && Math.abs(next - from) > 0.04 && <Arrow x1={s.x(from)} y1={floor} x2={s.x(next)} y2={floor} color={blue} width={5} />}
          {open && Math.abs(next - from) > 0.04 && formal && <Tag x={s.x((from + next) / 2)} y={floor - 12} color={blue}>step</Tag>}
          {chosen !== undefined && Math.abs(chosen) > EPS && <Arrow x1={s.x(from)} y1={floor - 20} x2={s.x(clamp(from + chosen, 0, 8))} y2={floor - 20} color={MISS} width={3} dashed className="gb-march" />}
          {wrong && finding && <Arrow x1={s.x(from)} y1={floor - 20} x2={s.x(v.low)} y2={floor - 20} color={MISS} width={3} dashed className="gb-march" />}
        </g>
      )}

      {mode === 2 && (
        <g clipPath={`url(#${clip})`}>
          {path.slice(1).map((w, i) => near(path[i]!) && (
            <line key={i} data-hill="hop" x1={s.x(path[i]!)} y1={s.y(costAt(v, path[i]!))} x2={s.x(w)} y2={s.y(costAt(v, w))} stroke={blue} strokeWidth={i === 0 ? 4 : 2.5} strokeLinecap="round" opacity={i === 0 ? 1 : 0.7} />
          ))}
          {path.slice(0, -1).map((w, i) => <Ball key={i} s={s} v={v} w={w} r={i === 0 ? 7 : 4} />)}
        </g>
      )}

      {(mode === 1 || formal || !open || near(path.at(-1)!)) && <Ground s={s} v={v} w={mode === 2 && !formal && open ? path.at(-1)! : from} />}
      {mode === 1 ? <Ball s={s} v={v} w={from} /> : near(path.at(-1)!) && <Ball s={s} v={v} w={path.at(-1)!} />}

      {/* After a miss: where the walk was said to end */}
      {wrong && mode === 2 && !finding && (() => {
        const w = values.end === SETTLES ? v.low : values.end === CREEPS ? from + 0.5 * Math.sign(v.low - from) : v.low - Math.sign(from - v.low) * 3.9;
        return <circle data-hill="miss" cx={s.x(clamp(w, 0.3, 7.7))} cy={s.y(costAt(v, clamp(w, 0.3, 7.7)))} r={14} fill="none" stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />;
      })()}
      {wrong && mode === 2 && finding && <circle data-hill="miss" cx={s.x(v.low)} cy={s.y(v.base)} r={14} fill="none" stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />}

      {(stage === 2 || formal) && (mode === 1 || formal) && (
        <Tag x={s.x(from) + side * 15} y={Math.min(floor - 8, s.y(costAt(v, from)) + (under ? 20 : -12))} anchor={side > 0 ? "start" : "end"} color={emerald}>
          {formal ? "slope" : signed(Math.round(slope * 10) / 10)}
        </Tag>
      )}
      {formal && mode === 2 && (
        <>
          <Tag x={s.x((from + next) / 2) + 12} y={s.y((costAt(v, from) + costAt(v, next)) / 2) - 8} anchor="start" color={blue}>rate</Tag>
          {[from, next].map((w, i) => (
            <g key={i}>
              <line x1={s.x(w)} x2={s.x(w)} y1={s.y(costAt(v, w))} y2={floor} stroke={violet} strokeWidth={2} strokeDasharray="3 4" />
              <Tag x={s.x(w)} y={floor + 17} color={violet}>{i ? "new w" : "w"}</Tag>
            </g>
          ))}
        </>
      )}
      {!formal && (
        <>
          <Tag x={s.x(0) + 6} y={16} anchor="start" color={MUTE} size={12} weight={600}>{t("downhill.total")}</Tag>
          <Tag x={s.x(8)} y={floor + 17} anchor="end" color={MUTE} size={12} weight={600}>{t("downhill.knob")}</Tag>
        </>
      )}
      {formal && mode === 1 && <Tag x={s.x(from)} y={floor + 17} color={violet}>w</Tag>}
      <Rails input={input} values={values} bind={{ w: { axis: "x", at: s.x, cross: H + RAIL_CROSS, reach: floor } }} />
      {mode === 1 && board.can("w") && <PlaneHandle x={s.x(from)} y={s.y(costAt(v, from))} color={violet} cursor="ew-resize" r={9} onDrag={(pt) => board.set("w", s.fromX(pt.x))} />}
    </Svg>
  );
}

// ── Definition ─────────────────────────────────────────────────────────────────────────────────────

const words = (keys: Record<number, string>) => Object.fromEntries(Object.entries(keys).map(([v, k]) => [v, `lesson.choice.downhill.${k}`]));

function choice(variableName: string, label: string, keys: Record<number, string>, order: number[]): ControlDef {
  return { variableName, label, min: Math.min(...order), max: Math.max(...order), step: 1, colorToken: "slate", choices: order, choiceLabels: words(keys) };
}

function solve(target: Values, spec?: ModuleSpec): Values {
  const v = valleyOf(target);
  if (hillMode(spec) === 1) {
    if (target.build === 1) return { w: v.low };
    const m = slopeAt(v, target.at ?? 1);
    return { side: m > 0 ? -1 : 1, size: Math.abs(m) >= STEEP ? 2 : 1 };
  }
  // One step straight to the bottom; every size near it settles as well.
  if (target.build === 1) return { rate: 1 / (2 * v.width) };
  return { rate: target.rate ?? 1, end: walkEnd(v, target.at ?? 1, target.rate ?? 1) };
}

export const downhill: InteractiveDefinition = {
  Board,
  axes: { w: "x" },
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target, spec);
    const controls = spec.stage2Exploration.controls;
    if (stage === 3) {
      if (target.build !== 1) return {};
      const name = hillMode(spec) === 1 ? "w" : "rate";
      return { [name]: controls.find((c) => c.variableName === name)!.initial };
    }
    return Object.fromEntries(controls.map((c) => [c.variableName, c.initial]));
  },
  predictionControls(spec, target) {
    const mode = hillMode(spec);
    if (target.build === 1) {
      const c = spec.stage2Exploration.controls.find((x) => x.variableName === (mode === 1 ? "w" : "rate"))!;
      return [{ variableName: c.variableName, label: c.label, min: c.min, max: c.max, step: c.step, colorToken: c.colorToken }];
    }
    if (mode === 2) return [choice("end", "After six steps", { [CREEPS]: "farUp", [SETTLES]: "bottom", [CLIMBS]: "out" }, [CREEPS, SETTLES, CLIMBS])];
    return [choice("side", "Which way", { [-1]: "left", 1: "right" }, [-1, 1]), choice("size", "How far", { 1: "short", 2: "long" }, [1, 2])];
  },
  solve,
  evaluate(values, target, tolerance, spec): Verdict {
    const goal = solve(target, spec);
    const v = valleyOf(target);
    if (hillMode(spec) === 1) {
      if (target.build === 1) {
        const delta = (values.w ?? NaN) - v.low;
        return Math.abs(delta) <= tolerance + EPS ? { correct: true, delta: 0 } : { correct: false, delta, kind: "notLevel" };
      }
      if (values.side !== goal.side) return { correct: false, delta: (values.side ?? 0) - goal.side!, kind: "uphill" };
      if (values.size !== goal.size) return { correct: false, delta: (values.size ?? 0) - goal.size!, kind: goal.size === 1 ? "tooBold" : "tooShy" };
      return { correct: true, delta: 0 };
    }
    const at = target.at ?? 1;
    if (target.build === 1) {
      const end = walkEnd(v, at, values.rate ?? 0);
      return end === SETTLES ? { correct: true, delta: 0 } : { correct: false, delta: end - SETTLES, kind: end === CLIMBS ? "biggerFaster" : "alwaysSettles" };
    }
    const delta = (values.end ?? NaN) - goal.end!;
    if (delta === 0) return { correct: true, delta: 0 };
    return { correct: false, delta, kind: goal.end === CLIMBS ? "biggerFaster" : goal.end === CREEPS ? "alwaysSettles" : values.end === CLIMBS ? "crossing" : "tooShy" };
  },
  formatDelta: () => "",
};
