import type { ModuleSpec } from "@versado/core";
import type { ReactNode } from "react";
import { bandColor, clamp, fmt, GROUND, INK, MISS, MUTE, SEAM, signed } from "../bands";
import { Arrow, lerp, PlaneGrid, PlaneTicks, sceneLabel, span, Svg, Tag, usePlane, useSettle } from "./board-kit";
import { PlaneHandle, RAIL_CROSS, RAIL_GUTTER, Rails, useBoardInput } from "./rail";
import type { BoardProps, ControlDef, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * One neuron (Artificial Intelligence, chapter 2): a lamp fed by wires. `stage2Exploration.fixed.mode`:
 *  1 add: three inputs, each on or off, each on a wire that pushes (arrowhead) or holds back (flat end). The
 *    lamp adds up what arrives; the steps beside it show the adding.
 *  2 wake: what arrives runs along the floor, and the lamp's light follows a curve that wakes at `t`.
 * What goes in is blue, a wire or the waking point violet, the lamp ink, a wanted result emerald.
 */
const W = 340;
const H = 280;
const blue = bandColor("blue");
const emerald = bandColor("emerald");
const violet = bandColor("violet");
const EPS = 1e-9;

export const neuronMode = (spec?: ModuleSpec) => spec?.stage2Exploration.fixed?.mode ?? 1;

// ── The neuron itself ──────────────────────────────────────────────────────────────────────────────

export interface Wire {
  w: number;
  on: boolean;
}
export const wiresOf = (p: Values): Wire[] => [1, 2, 3].map((i) => ({ w: p[`w${i}`] ?? 1, on: (p[`x${i}`] ?? 1) >= 0.5 }));
export const arrives = (wires: Wire[]) => wires.reduce((sum, { w, on }) => sum + (on ? w : 0), 0);

/** What each shortcut makes of the same wires. */
export const sumMisses = (wires: Wire[]) => ({
  unweighted: wires.filter((w) => w.on).length,
  signLost: wires.reduce((sum, { w, on }) => sum + (on ? Math.abs(w) : 0), 0),
  offToo: wires.reduce((sum, { w }) => sum + w, 0),
});

export function sumChoices(wires: Wire[]): number[] {
  const truth = arrives(wires);
  const all = [truth, ...Object.values(sumMisses(wires)), truth + 1, truth - 1, truth + 2, truth - 2];
  return [...new Set(all)].slice(0, 4).sort((a, b) => a - b);
}

/** How bright the lamp is, from 0 to 1, when `x` arrives and it wakes at `t`. */
export const light = (x: number, t: number) => 1 / (1 + Math.exp(-2.2 * (x - t)));

export const DARK = 1;
export const WAKES = 2;
export const FULL = 3;
export const BRIGHTER = 4;
export const GOES_OFF = 5;
/** What the learner may answer: a lamp that is off can wake, one that is on cannot. "Brighter" is what a plain sum would do. */
export const changeChoices = (p: Values) => (light(p.x ?? 0, p.t ?? 5) < 0.5 ? [DARK, BRIGHTER, WAKES] : [FULL, BRIGHTER, GOES_OFF]);
/** What adding `add` does to a lamp that already gets `x`. */
export const change = (p: Values) => (light((p.x ?? 0) + (p.add ?? 0), p.t ?? 5) < 0.5 ? DARK : light(p.x ?? 0, p.t ?? 5) > 0.5 ? FULL : WAKES);

// ── Drawing ────────────────────────────────────────────────────────────────────────────────────────

/** Sun, day off (a flag) and rain, drawn around 0,0 to fit a circle of 18. */
const ICONS: ((ink: string) => ReactNode)[] = [
  (ink) => (
    <g stroke={ink} strokeWidth={2.2} strokeLinecap="round" fill="none">
      <circle r={4.5} fill={ink} stroke="none" />
      {Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).map((a) => <line key={a} x1={7.5 * Math.cos(a)} y1={7.5 * Math.sin(a)} x2={10.5 * Math.cos(a)} y2={10.5 * Math.sin(a)} />)}
    </g>
  ),
  (ink) => (
    <g>
      <line x1={-5} x2={-5} y1={-10} y2={10} stroke={ink} strokeWidth={2.4} strokeLinecap="round" />
      <path d="M-4,-9 L9,-4.5 L-4,0 Z" fill={ink} />
    </g>
  ),
  (ink) => <path d="M0,-10 C5,-3 7,0 7,3.5 A7,7 0 0 1 -7,3.5 C-7,0 -5,-3 0,-10 Z" fill={ink} />,
];

export function InputDisc({ x, y, on, r = 18, children }: { x: number; y: number; on: boolean; r?: number; children?: (ink: string) => ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`} data-input={on ? "on" : "off"}>
      <circle r={r} fill={on ? blue : GROUND} stroke={blue} strokeWidth={2.5} />
      {children?.(on ? GROUND : blue)}
    </g>
  );
}

/** A lamp: an ink disc that fills with its light. It never rests on shade alone: rays stand around a lit one. */
export function Lamp({ x, y, r, level, asked = false }: { x: number; y: number; r: number; level: number; asked?: boolean }) {
  const lit = clamp(level, 0, 1);
  return (
    <g transform={`translate(${x} ${y})`} data-lamp={lit > 0.5 ? "on" : "off"}>
      <circle r={r} fill={GROUND} stroke={INK} strokeWidth={asked ? 2 : 3} strokeDasharray={asked ? "4 4" : undefined} />
      {asked ? <Tag x={0} y={5} color={INK} size={14}>?</Tag> : <circle r={Math.max(0, r - 3.5)} fill={INK} opacity={lit} />}
      {!asked && lit > 0.5 &&
        Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4 + Math.PI / 8).map((a) => (
          <line key={a} x1={(r + 4) * Math.cos(a)} y1={(r + 4) * Math.sin(a)} x2={(r + 9) * Math.cos(a)} y2={(r + 9) * Math.sin(a)} stroke={INK} strokeWidth={2} strokeLinecap="round" />
        ))}
    </g>
  );
}

/** A wire as thick as its weight: an arrowhead pushes, a flat end holds back. */
export function WireLine({ x1, y1, x2, y2, w, on, thin = 1 }: { x1: number; y1: number; x2: number; y2: number; w: number; on: boolean; thin?: number }) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
  const width = (1.5 + 1.5 * Math.min(4, Math.abs(w))) * thin;
  const head = (5 + width) * (thin < 1 ? 0.8 : 1);
  const at = (along: number, across: number) => `${x2 - ux * along - uy * across},${y2 - uy * along + ux * across}`;
  return (
    <g opacity={on ? 1 : 0.35} data-wire={w > 0 ? "push" : w < 0 ? "hold" : "none"}>
      <line x1={x1} y1={y1} x2={x2 - ux * (w > 0 ? head : 0)} y2={y2 - uy * (w > 0 ? head : 0)} stroke={violet} strokeWidth={width} />
      {w > EPS && <polygon points={`${at(0, 0)} ${at(head * 1.4, head * 0.85)} ${at(head * 1.4, -head * 0.85)}`} fill={violet} />}
      {w < -EPS && <polyline points={`${at(0, head)} ${at(0, -head)}`} stroke={violet} strokeWidth={5 * thin} strokeLinecap="round" />}
    </g>
  );
}

const IN_X = 34;
const IN_Y = [48, 140, 232];
const LAMP = { x: 204, y: 140, r: 32 };
/** The steps beside the lamp: one tile is 18 high, and the floor is nothing at all. */
const stepY = (v: number) => 194 - 18 * v;

function AddBoard({ spec, stage, values, target, verdict, anchorT, guide }: BoardProps) {
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  const building = stage === 3 && target.build === 1;
  const p: Values = { ...(stage >= 3 ? target : spec.stage2Exploration.fixed), ...(stage === 2 ? values : building ? { w1: values.w1 ?? target.w1 ?? 0 } : {}) };
  const wires = wiresOf(p);
  // The scene: sun, then day off, then the rain that holds the lamp back.
  const on = (i: number) => (anchoring ? anchorT > 0.12 + i * 0.27 : wires[i]!.on);
  const travel = (i: number) => (anchoring ? span(anchorT, 0.14 + i * 0.27, 0.32 + i * 0.27) : 1);
  const told = stage === 2 || formal || (stage === 3 && !!verdict) || guided;
  // The hint of an assisted task: every step but the last one is drawn.
  const part = stage === 3 && !told && values.part !== undefined;
  const lit = wires.map((_, i) => i).filter((i) => wires[i]!.on);
  const shown = guided ? lit.filter((_, k) => guide > 0.15 + k * 0.25) : told ? lit : part ? lit.slice(0, -1) : [];
  const sum = arrives(wires);
  const level = anchoring ? wires.reduce((s, { w }, i) => s + w * travel(i), 0) : told ? shown.reduce((s, i) => s + wires[i]!.w, 0) : 0;
  const [glow = 0] = useSettle([level], !anchoring && !guided);
  const wrong = !!verdict && !verdict.correct;
  const said = wrong && !building ? values.total : undefined;
  const steps = shown.reduce<{ i: number; from: number; to: number }[]>((all, i) => {
    const from = all.at(-1)?.to ?? 0;
    return [...all, { i, from, to: from + wires[i]!.w }];
  }, []);
  const end = steps.at(-1)?.to ?? 0;
  const done = told && (!guided || shown.length === lit.length);

  return (
    <Svg width={W} height={H} anchoring={anchoring} label={sceneLabel(spec, stage)}>
      {wires.map(({ w }, i) => {
        const [x1, y1] = [IN_X + 18, IN_Y[i]!];
        const len = Math.hypot(LAMP.x - IN_X, LAMP.y - y1);
        const [ux, uy] = [(LAMP.x - IN_X) / len, (LAMP.y - y1) / len];
        const [x2, y2] = [LAMP.x - ux * (LAMP.r + 7), LAMP.y - uy * (LAMP.r + 7)];
        const run = travel(i);
        return (
          <g key={i}>
            <WireLine x1={IN_X + ux * 18} y1={y1 + uy * 18} x2={x2} y2={y2} w={w} on={on(i)} />
            {anchoring && run > 0 && run < 1 && <circle cx={lerp(x1, x2, run)} cy={lerp(y1, y2, run)} r={6} fill={blue} stroke={GROUND} strokeWidth={2} />}
            <InputDisc x={IN_X} y={y1} on={on(i)}>{ICONS[i]}</InputDisc>
            {!anchoring && (
              <Tag x={lerp(x1, x2, 0.42)} y={lerp(y1, y2, 0.42) - (i === 2 ? -24 : 13)} color={violet} size={15}>
                {formal ? "w" : signed(w)}
              </Tag>
            )}
          </g>
        );
      })}
      {formal && IN_Y.map((y, i) => <Tag key={y} x={IN_X} y={y + (i === 0 ? 35 : -25)} color={blue} size={15}>x</Tag>)}

      <Lamp {...LAMP} level={0} />
      <circle data-neuron="glow" cx={LAMP.x} cy={LAMP.y} r={LAMP.r - 3.5} fill={INK} opacity={clamp(glow / 7, 0, 1)} />
      {/* The rays grow with what arrives, so more reads as brighter in either theme. */}
      {glow > 0.05 && Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6 + Math.PI / 12).filter((a) => Math.cos(a) > -0.3).map((a) => (
        <line key={a} x1={LAMP.x + (LAMP.r + 5) * Math.cos(a)} y1={LAMP.y + (LAMP.r + 5) * Math.sin(a)} x2={LAMP.x + (LAMP.r + 5 + 2.4 * glow) * Math.cos(a)} y2={LAMP.y + (LAMP.r + 5 + 2.4 * glow) * Math.sin(a)} stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
      ))}
      {!anchoring && done && (
        <g>
          <rect x={LAMP.x - 17} y={LAMP.y - 14} width={34} height={28} rx={6} fill={GROUND} />
          <Tag x={LAMP.x} y={LAMP.y + 6} color={INK} size={formal ? 14 : 19}>{formal ? "sum" : fmt(sum)}</Tag>
        </g>
      )}

      {/* The adding, step by step: a wire that holds back steps down again. */}
      {!anchoring && (
        <g data-neuron="steps">
          <line x1={258} x2={334} y1={stepY(0)} y2={stepY(0)} stroke={SEAM} strokeWidth={2} />
          <Tag x={256} y={stepY(0) + 4} anchor="end" color={MUTE} size={12}>0</Tag>
          {steps.map(({ i, from, to }, k) => (
            <g key={i}>
              {k > 0 && <line x1={270 + (k - 1) * 20} x2={270 + k * 20} y1={stepY(from)} y2={stepY(from)} stroke={SEAM} strokeWidth={1.5} />}
              {Math.abs(to - from) > EPS && <Arrow x1={270 + k * 20} y1={stepY(from)} x2={270 + k * 20} y2={stepY(to)} color={violet} width={4} />}
            </g>
          ))}
          {done && steps.length > 0 && (
            <line x1={262 + (steps.length - 1) * 20} x2={334} y1={stepY(end)} y2={stepY(end)} stroke={INK} strokeWidth={4} strokeLinecap="round" />
          )}
          {building && target.want !== undefined && (
            <>
              <line data-neuron="want" x1={262} x2={334} y1={stepY(target.want)} y2={stepY(target.want)} stroke={emerald} strokeWidth={3} strokeDasharray="2 5" strokeLinecap="round" />
              <Tag x={334} y={stepY(target.want) - 7} anchor="end" color={emerald} size={15}>{fmt(target.want)}</Tag>
            </>
          )}
          {said !== undefined && (
            <g data-neuron="miss">
              <line x1={258} x2={334} y1={stepY(clamp(said, -4, 9.6))} y2={stepY(clamp(said, -4, 9.6))} stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />
              <Tag x={334} y={stepY(clamp(said, -4, 9.6)) + (said > end ? -7 : 16)} anchor="end" color={MISS}>{fmt(said)}</Tag>
            </g>
          )}
        </g>
      )}
    </Svg>
  );
}

/** The top of the light curve on the plane, whose rows run to 10. */
const BRIGHT = 7;

function WakeBoard({ spec, stage, values, target, verdict, anchorT, guide, changed, input }: BoardProps) {
  const s = usePlane({ width: W, height: H, pad: 24, xMin: -1.2, xMax: 12, yMin: 0, yMax: 10 });
  const board = useBoardInput(input, values);
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  const building = stage === 3 && target.build === 1;
  const p: Values = stage >= 3 ? target : { ...spec.stage2Exploration.fixed };
  const t = stage === 2 || building ? (values.t ?? p.t ?? 6) : (p.t ?? 6);
  const told = stage !== 3 || !!verdict || (guided && guide > 0.35);
  const hint = stage === 3 && values.curve !== undefined;
  const wrong = !!verdict && !verdict.correct;
  const add = p.add ?? 0;
  const spots = building
    ? [p.lo ?? 4, p.hi ?? 8]
    : anchoring
      ? [lerp(0, 11, span(anchorT, 0.1, 0.92))]
      : stage === 2
        ? [values.x ?? 2]
        : guided
          ? [p.x ?? 0, (p.x ?? 0) + add * span(guide, 0.45, 0.85)]
          : [p.x ?? 0, (p.x ?? 0) + add];
  const curve = Array.from({ length: 97 }, (_, i) => {
    const x = (i / 96) * 12;
    return `${i ? "L" : "M"}${s.x(x)},${s.y(BRIGHT * light(x, t))}`;
  }).join(" ");
  const floor = s.y(0);
  const lampY = s.y(9);
  // Where the learner's answer puts the lamp after the push.
  const before = light(spots[0]!, t);
  const saidLevel = values.change === DARK || values.change === GOES_OFF ? 0 : values.change === BRIGHTER ? before + 0.3 : 1;

  return (
    <Svg width={W} height={H} anchoring={anchoring} gutter={{ bottom: RAIL_GUTTER }} label={sceneLabel(spec, stage)}>
      <PlaneGrid s={{ ...s, xMin: 0, yMax: BRIGHT }} />
      {/* The waking point: the learner's to move, or given with the task */}
      {!anchoring && (
        <g key={`t-${changed?.name === "t" ? changed.tick : 0}`} data-neuron="wakes">
          <line x1={s.x(t)} x2={s.x(t)} y1={floor} y2={s.y(BRIGHT)} stroke={violet} strokeWidth={2.5} strokeDasharray="2 5" strokeLinecap="round" />
          <path d={`M${s.x(t)},${floor - 2} l-7,-12 h14 Z`} fill={violet} />
        </g>
      )}
      {(told || hint) && <path data-neuron="curve" d={curve} fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />}
      {spots.map((x, i) => {
        const level = light(x, t);
        const color = building ? emerald : blue;
        return (
          <g key={i}>
            <line x1={s.x(x)} x2={s.x(x)} y1={floor} y2={told ? s.y(BRIGHT * level) : lampY + 15} stroke={color} strokeWidth={told ? 4 : 2} strokeDasharray={told ? undefined : "3 4"} strokeLinecap="round" />
            {told && <circle cx={s.x(x)} cy={s.y(BRIGHT * level)} r={6} fill={INK} stroke={GROUND} strokeWidth={2} />}
            <circle cx={s.x(x)} cy={floor} r={5} fill={color} />
            <Lamp x={s.x(x)} y={lampY} r={12} level={level} asked={!told && (building || i > 0)} />
            {/* The wanted light: a filled ring for a lit lamp, an empty one for a dark lamp. */}
            {building && <circle data-neuron="want" cx={s.x(x)} cy={s.y(i ? BRIGHT : 0) - (i ? 0 : 14)} r={8} fill={i ? emerald : GROUND} stroke={emerald} strokeWidth={3} />}
          </g>
        );
      })}
      {!building && spots.length > 1 && spots[1]! - spots[0]! > 0.3 && (
        <Arrow x1={s.x(spots[0]!)} y1={floor} x2={s.x(spots[1]!)} y2={floor} color={blue} width={5} />
      )}
      {wrong && !building && (
        <g data-neuron="miss">
          <line x1={s.x(spots[0]!)} y1={s.y(BRIGHT * before)} x2={s.x(spots[1]!)} y2={s.y(BRIGHT * saidLevel)} stroke={MISS} strokeWidth={2.5} strokeDasharray="6 4" className="gb-march" />
          <circle cx={s.x(spots[1]!)} cy={s.y(BRIGHT * saidLevel)} r={8} fill={GROUND} stroke={MISS} strokeWidth={2.5} strokeDasharray="4 3" />
        </g>
      )}
      {!anchoring && <PlaneTicks s={{ ...s, xMin: 0, yMax: 0 }} avoid={[{ x: t, y: 0 }, ...spots.map((x) => ({ x, y: 0 }))]} clear={[t, ...spots].map((x) => ({ x0: s.x(x) - 13, x1: s.x(x) + 13, y0: floor + 4, y1: floor + 22 }))} />}
      {!anchoring && <Tag x={s.x(t)} y={floor + 17} color={violet}>{formal ? "−b" : fmt(t)}</Tag>}
      {!anchoring && spots.map((x, i) => (formal && i === 0) || Math.abs(x - t) < 0.8 ? null : (
        <Tag key={i} x={s.x(x)} y={floor + 17} color={building ? emerald : blue}>{formal ? "x" : fmt(x)}</Tag>
      ))}
      {formal && <Tag x={s.x(spots[1]!) + (spots[1]! > 8 ? -13 : 13)} y={s.y(BRIGHT * light(spots[1]!, t)) - 12} anchor={spots[1]! > 8 ? "end" : "start"} color={INK}>light</Tag>}
      <Rails input={input} values={values} bind={{ x: { axis: "x", at: s.x, cross: H + RAIL_CROSS, reach: floor } }} />
      {board.can("x") && <PlaneHandle x={s.x(values.x ?? 2)} y={floor} color={blue} cursor="ew-resize" onDrag={(pt) => board.set("x", s.fromX(pt.x))} />}
      {board.can("t") && <PlaneHandle x={s.x(t)} y={s.y(BRIGHT)} color={violet} cursor="ew-resize" onDrag={(pt) => board.set("t", s.fromX(pt.x))} />}
    </Svg>
  );
}

// ── Definition ─────────────────────────────────────────────────────────────────────────────────────

function solve(target: Values, spec?: ModuleSpec): Values {
  if (neuronMode(spec) === 2) {
    if (target.build === 1) return { t: ((target.lo ?? 4) + (target.hi ?? 8)) / 2 };
    return { change: change(target), curve: 1 };
  }
  if (target.build === 1) return { w1: (target.want ?? 0) - arrives(wiresOf({ ...target, w1: 0 })) };
  return { total: arrives(wiresOf(target)), part: 1 };
}

export const neuron: InteractiveDefinition = {
  Board: (props) => (neuronMode(props.spec) === 2 ? <WakeBoard {...props} /> : <AddBoard {...props} />),
  axes: { x: "x" },
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target, spec);
    const controls = spec.stage2Exploration.controls;
    if (stage === 3) {
      if (target.build !== 1) return {};
      const name = neuronMode(spec) === 2 ? "t" : "w1";
      return { [name]: controls.find((c) => c.variableName === name)!.initial };
    }
    return Object.fromEntries(controls.map((c) => [c.variableName, c.initial]));
  },
  predictionControls(spec, target) {
    const mode = neuronMode(spec);
    if (target.build === 1) {
      const c = spec.stage2Exploration.controls.find((x) => x.variableName === (mode === 2 ? "t" : "w1"))!;
      return [{ variableName: c.variableName, label: c.label, min: c.min, max: c.max, step: c.step, colorToken: c.colorToken }];
    }
    const control: ControlDef =
      mode === 2
        ? {
            variableName: "change", label: "The lamp", min: DARK, max: GOES_OFF, step: 1, colorToken: "slate", choices: changeChoices(target),
            choiceLabels: {
              [DARK]: "lesson.choice.neuron.off", [WAKES]: "lesson.choice.neuron.wakes", [FULL]: "lesson.choice.neuron.full",
              [BRIGHTER]: "lesson.choice.neuron.brighter", [GOES_OFF]: "lesson.choice.neuron.goesOff",
            },
          }
        : (() => {
            const choices = sumChoices(wiresOf(target));
            return { variableName: "total", label: "Arrives", min: choices[0]!, max: choices.at(-1)!, step: 1, colorToken: "slate" as const, choices, columns: 4 };
          })();
    return [control];
  },
  solve,
  evaluate(values, target, _tolerance, spec): Verdict {
    const goal = solve(target, spec);
    if (neuronMode(spec) === 2) {
      if (target.build === 1) {
        const t = values.t ?? NaN;
        if (light(target.lo ?? 4, t) < 0.2 && light(target.hi ?? 8, t) > 0.8) return { correct: true, delta: 0 };
        return { correct: false, delta: t - goal.t!, kind: t < goal.t! ? "noThreshold" : "asleep" };
      }
      const delta = (values.change ?? NaN) - goal.change!;
      if (delta === 0) return { correct: true, delta: 0 };
      return { correct: false, delta, kind: goal.change === DARK ? "noThreshold" : goal.change === WAKES ? "asleep" : values.change === BRIGHTER ? "unbounded" : "overload" };
    }
    const wires = wiresOf(target);
    if (target.build === 1) {
      const delta = (values.w1 ?? NaN) - goal.w1!;
      if (Math.abs(delta) < EPS) return { correct: true, delta: 0 };
      const others = wires.slice(1).reduce((sum, { w, on }) => sum + (on ? Math.abs(w) : 0), 0);
      return { correct: false, delta, kind: values.w1 === (target.want ?? 0) - others ? "signLost" : "offTarget" };
    }
    const delta = (values.total ?? NaN) - goal.total!;
    if (delta === 0) return { correct: true, delta: 0 };
    const kind = (Object.entries(sumMisses(wires)) as [keyof ReturnType<typeof sumMisses>, number][]).find(([, v]) => v === values.total)?.[0];
    return kind ? { correct: false, delta, kind } : { correct: false, delta };
  },
  formatDelta: (v) => (Number.isFinite(v.delta) ? signed(v.delta) : ""),
};
