import type { ModuleSpec } from "@versado/core";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { bandColor, fmt, GROUND, INK, MISS, signed } from "../bands";
import { Arrow, lerp, PlaneGrid, PlaneTicks, sceneLabel, span, Svg, Tag, usePlane, useSettle, type PlaneScale } from "./board-kit";
import { InputDisc, Lamp, WireLine } from "./Neuron";
import type { BoardProps, ControlDef, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * What a neuron with two inputs can tell apart (Artificial Intelligence, chapter 2): every spot on the plane is
 * a day, its two inputs across and up. The days that light the lamp lie on one side of a straight border.
 * `stage2Exploration.fixed.mode`:
 *  1 one:   one neuron, one border; its wires turn the border and its waking point moves it;
 *  2 layer: two neurons, two borders, and a lamp that reads both.
 * What goes in is blue, a border and its wires violet, the lit side hatched in ink, the known days emerald:
 * filled if the lamp should light, hollow if not.
 */
const W = 358;
const H = 268;
const PLANE = 254;
const MID = 4;
const blue = bandColor("blue");
const emerald = bandColor("emerald");
const violet = bandColor("violet");

export const borderMode = (spec?: ModuleSpec) => spec?.stage2Exploration.fixed?.mode ?? 1;

type Point = readonly [number, number];
/** A border: the direction its arrow points in (degrees), and how far from the plane's middle it stands. */
export interface Border {
  turn: number;
  shift: number;
}
/** How far past a border a day lies; the lamp lights from 0 on. */
export const past = ({ turn, shift }: Border, [x, y]: Point) => {
  const a = (turn * Math.PI) / 180;
  return (x - MID) * Math.cos(a) + (y - MID) * Math.sin(a) - shift;
};

/** Known days. `one`: a single border lights the right ones. `band`: the lamp lights between (or outside) two. */
export interface DaySet {
  turn: number;
  a: number;
  b?: number;
  outside?: boolean;
  days: Point[];
}
export const SETS: DaySet[] = [
  { turn: 45, a: 1, days: [[8, 3], [7, 5], [5, 6], [4, 7], [7, 7], [1, 2], [3, 3], [2, 6], [6, 1], [4, 4]] },
  { turn: 315, a: -1, days: [[3, 3], [5, 2], [7, 4], [6, 6], [4, 1], [1, 4], [2, 6], [4, 7], [1, 7]] },
  { turn: 45, a: -2, b: 2, days: [[1, 7], [7, 1], [3, 5], [5, 4], [6, 3], [1, 1], [2, 2], [3, 1], [7, 7], [6, 7], [7, 5]] },
  { turn: 315, a: -2, b: 2, days: [[1, 1], [3, 4], [5, 5], [7, 6], [6, 4], [1, 5], [2, 7], [0, 4], [5, 1], [7, 2], [8, 4]] },
  { turn: 0, a: -1.5, b: 1.5, outside: true, days: [[1, 2], [0, 6], [1, 7], [7, 3], [8, 5], [7, 7], [3, 1], [4, 4], [5, 6], [3, 7]] },
  { turn: 90, a: 0, days: [[1, 7], [3, 5], [6, 6], [8, 7], [2, 1], [4, 3], [7, 2], [0, 2]] },
  { turn: 225, a: 0.5, days: [[1, 2], [3, 1], [2, 4], [0, 5], [4, 6], [7, 3], [6, 6], [3, 7], [8, 1]] },
  { turn: 90, a: -2, b: 2, days: [[1, 4], [3, 3], [5, 5], [7, 4], [2, 1], [5, 0], [7, 1], [1, 7], [4, 8], [6, 7]] },
];
export const setOf = (p: Values) => SETS[p.set ?? 0] ?? SETS[0]!;

/** Whether two borders in one direction light this day. */
export const litBetween = (turn: number, a: number, b: number, outside: boolean, day: Point) =>
  (past({ turn, shift: a }, day) > 0 && past({ turn, shift: b }, day) < 0) !== outside;
export const shouldLight = (set: DaySet, day: Point) => (set.b === undefined ? past({ turn: set.turn, shift: set.a }, day) > 0 : litBetween(set.turn, set.a, set.b, !!set.outside, day));
export const wrongDays = (set: DaySet, lit: (day: Point) => boolean) => set.days.filter((d) => lit(d) !== shouldLight(set, d));

const bestCache = new Map<DaySet, Border>();
/** The single border that leaves the fewest days on the wrong side. */
export function bestBorder(set: DaySet): Border {
  const known = bestCache.get(set);
  if (known) return known;
  let best: Border = { turn: set.turn, shift: set.a };
  let least = wrongDays(set, (d) => past(best, d) > 0).length;
  for (let turn = 0; turn < 360 && least > 0; turn += 15)
    for (let shift = -5; shift <= 5; shift += 0.5) {
      const n = wrongDays(set, (d) => past({ turn, shift }, d) > 0).length;
      if (n < least) [best, least] = [{ turn, shift }, n];
    }
  bestCache.set(set, best);
  return best;
}

/** The three days of a question, and what the neuron w1 · across + w2 · up > t makes of each. */
export const askedDays = (p: Values): Point[] => [[p.ax ?? 0, p.ay ?? 0], [p.bx ?? 0, p.by ?? 0], [p.cx ?? 0, p.cy ?? 0]];
export const daySum = (p: Values, [x, y]: Point) => (p.w1 ?? 1) * x + (p.w2 ?? 1) * y;
export const litDay = (p: Values) => askedDays(p).findIndex((d) => daySum(p, d) > (p.t ?? 0)) + 1;
const neuronBorder1 = (p: Values): Border => {
  const [w1, w2] = [p.w1 ?? 1, p.w2 ?? 1];
  const len = Math.hypot(w1, w2) || 1;
  return { turn: (Math.atan2(w2, w1) * 180) / Math.PI, shift: ((p.t ?? 0) - MID * (w1 + w2)) / len };
};

export const ONE = 1;
export const TWO = 2;
export const NONE = 3;
export const LOUDER = 4;

// ── Drawing ────────────────────────────────────────────────────────────────────────────────────────

/** The part of the plane where `keep` borders are all passed, cut out of the square corner by corner. */
function clipped(borders: Border[]): Point[] {
  let poly: Point[] = [[0, 0], [8, 0], [8, 8], [0, 8]];
  for (const b of borders) {
    poly = poly.flatMap((p, i) => {
      const q = poly[(i + 1) % poly.length]!;
      const [dp, dq] = [past(b, p), past(b, q)];
      const cut: Point = [lerp(p[0], q[0], dp / (dp - dq)), lerp(p[1], q[1], dp / (dp - dq))];
      return [...(dp >= 0 ? [p] : []), ...(dp >= 0 !== dq >= 0 ? [cut] : [])];
    });
  }
  return poly;
}
const flip = ({ turn, shift }: Border): Border => ({ turn: turn + 180, shift: -shift });

function LitSide({ s, borders }: { s: PlaneScale; borders: Border[] }) {
  const id = useId().replace(/:/g, "");
  const poly = clipped(borders);
  if (poly.length < 3) return null;
  const d = `M${poly.map(([x, y]) => `${s.x(x)},${s.y(y)}`).join("L")}Z`;
  return (
    <g data-border="lit">
      <defs>
        <pattern id={id} width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1={0} x2={0} y1={0} y2={8} stroke={INK} strokeOpacity={0.5} strokeWidth={1.5} />
        </pattern>
      </defs>
      <path d={d} fill={INK} opacity={0.1} />
      <path d={d} fill={`url(#${id})`} />
    </g>
  );
}

function BorderLine({ s, b, dashed = false, arrow = false }: { s: PlaneScale; b: Border; dashed?: boolean; arrow?: boolean }) {
  const a = (b.turn * Math.PI) / 180;
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  const foot: Point = [MID + ux * b.shift, MID + uy * b.shift];
  // Cut the long line at the plane's edges.
  const ts = [-20, 20];
  for (const [p, u] of [[foot[0], -uy], [foot[1], ux]] as const) {
    if (Math.abs(u) < 1e-9) {
      if (p < 0 || p > 8) return null;
      continue;
    }
    const [lo, hi] = [(0 - p) / u, (8 - p) / u].sort((m, n) => m - n) as [number, number];
    ts[0] = Math.max(ts[0]!, lo);
    ts[1] = Math.min(ts[1]!, hi);
  }
  if (ts[0]! >= ts[1]!) return null;
  const at = (t: number): Point => [foot[0] - uy * t, foot[1] + ux * t];
  const [p, q, m] = [at(ts[0]!), at(ts[1]!), at((ts[0]! + ts[1]!) / 2)];
  return (
    <g data-border={dashed ? "miss" : "line"}>
      <line x1={s.x(p[0])} y1={s.y(p[1])} x2={s.x(q[0])} y2={s.y(q[1])} stroke={dashed ? MISS : violet} strokeWidth={dashed ? 3 : 4} strokeLinecap="round" strokeDasharray={dashed ? "6 5" : undefined} className={dashed ? "gb-march" : undefined} />
      {arrow && <Arrow x1={s.x(m[0])} y1={s.y(m[1])} x2={s.x(m[0] + ux * 1.3)} y2={s.y(m[1] + uy * 1.3)} color={violet} width={4} />}
    </g>
  );
}

const Day = ({ s, d, lit, wrong }: { s: PlaneScale; d: Point; lit: boolean; wrong: boolean }) => (
  <g>
    <circle cx={s.x(d[0])} cy={s.y(d[1])} r={6} fill={lit ? emerald : GROUND} stroke={emerald} strokeWidth={3} />
    {wrong && <circle data-border="wrong" cx={s.x(d[0])} cy={s.y(d[1])} r={11.5} fill="none" stroke={MISS} strokeWidth={2} strokeDasharray="4 3" />}
  </g>
);

const NET = 306;
/** The neuron beside its plane: across and up go in, and the lamp reads them. */
function OneNeuron({ w1, w2, t, formal, anchoring, wakes, on }: { w1: number; w2: number; t: number; formal: boolean; anchoring: boolean; wakes: string; on: boolean }) {
  const [y0, y1] = [196, 96];
  const wire = (x: number, w: number) => <WireLine x1={x} y1={y0 - 14} x2={lerp(NET, x, 0.3)} y2={y1 + 22} w={w * 1.2} on thin={0.7} />;
  return (
    <g data-border="neuron">
      {wire(NET - 24, w1)}
      {wire(NET + 24, w2)}
      <Lamp x={NET} y={y1} r={15} level={on ? 1 : 0} />
      <Inputs y={y0} />
      {!anchoring && (
        <>
          <Tag x={NET - 25} y={150} anchor="end" color={violet}>{formal ? "w₁" : signed(Math.round(w1 * 10) / 10)}</Tag>
          <Tag x={NET + 14} y={132} anchor="start" color={violet}>{formal ? "w₂" : signed(Math.round(w2 * 10) / 10)}</Tag>
          <Tag x={NET} y={44} color={violet} size={12} weight={600}>{wakes}</Tag>
          <Tag x={NET} y={62} color={violet} size={15}>{formal ? "t" : fmt(Math.round(t * 10) / 10)}</Tag>
        </>
      )}
    </g>
  );
}

const Inputs = ({ y }: { y: number }) => (
  <>
    <InputDisc x={NET - 24} y={y} on r={13}>{(ink) => <path d="M-6,0 H5 M1,-4.5 L6,0 L1,4.5" fill="none" stroke={ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />}</InputDisc>
    <InputDisc x={NET + 24} y={y} on r={13}>{(ink) => <path d="M0,6 V-5 M-4.5,-1 L0,-6 L4.5,-1" fill="none" stroke={ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />}</InputDisc>
  </>
);

/** Two inputs, a row of neurons that each draw one border, and the lamp that reads them. */
function Layers({ two, formal, asked }: { two: boolean; formal: boolean; asked: boolean }) {
  const mids = two ? [NET - 24, NET + 24] : [NET];
  // How many neurons stand in the middle is the question: until it is answered, the row stays covered.
  if (asked)
    return (
      <g data-border="layers">
        {[NET - 24, NET + 24].map((x) => <line key={x} x1={x} y1={208} x2={x} y2={150} stroke={violet} strokeWidth={2} />)}
        <line x1={NET} y1={114} x2={NET} y2={62} stroke={violet} strokeWidth={2} />
        <rect x={NET - 40} y={114} width={80} height={36} rx={10} fill={GROUND} stroke={INK} strokeWidth={2} strokeDasharray="5 4" />
        <Tag x={NET} y={138} color={INK} size={16}>?</Tag>
        <Lamp x={NET} y={46} r={15} level={0} />
        <Inputs y={220} />
      </g>
    );
  return (
    <g data-border="layers">
      {mids.flatMap((m) => [NET - 24, NET + 24].map((x) => <line key={`${m}:${x}`} x1={x} y1={208} x2={m} y2={144} stroke={violet} strokeWidth={2} />))}
      {mids.map((m) => <line key={m} x1={m} y1={118} x2={NET} y2={62} stroke={violet} strokeWidth={2} />)}
      {mids.map((m, i) => (
        <g key={m}>
          <circle cx={m} cy={132} r={13} fill={GROUND} stroke={INK} strokeWidth={2.5} />
          {formal ? (
            <Tag x={m} y={136.5} color={violet} size={12}>{i ? "h₂" : "h₁"}</Tag>
          ) : (
            <line x1={m - 6} x2={m + 6} y1={two && i ? 126 : 138} y2={two && i ? 138 : 126} stroke={violet} strokeWidth={3} strokeLinecap="round" />
          )}
        </g>
      ))}
      <Lamp x={NET} y={46} r={15} level={1} />
      <Inputs y={220} />
    </g>
  );
}

function Board({ spec, stage, values, target, verdict, anchorT, guide }: BoardProps) {
  const { t: say } = useTranslation("learn");
  const s = usePlane({ width: PLANE, height: H, pad: 24, xMin: 0, xMax: 8, yMin: 0, yMax: 8 });
  const mode = borderMode(spec);
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  const p: Values = stage >= 3 ? target : { ...spec.stage2Exploration.fixed };
  const building = stage === 3 && p.build === 1;
  const asking = mode === 1 && p.ax !== undefined;
  const told = stage !== 3 || !!verdict || guided;
  const wrong = !!verdict && !verdict.correct;
  const set = setOf(p);
  const swing = anchoring ? span(anchorT, 0.1, 0.8) : 1;

  // One neuron: its border as the learner turned it, as the question gives it, or swinging into place.
  const one: Border = asking
    ? neuronBorder1(p)
    : anchoring
      ? { turn: lerp(set.turn - 130, set.turn, swing), shift: lerp(set.a - 2, set.a, swing) }
      : { turn: values.turn ?? set.turn, shift: values.shift ?? set.a };
  // The layer: one border that never manages, then two that do.
  const best = mode === 2 && set.b !== undefined ? bestBorder(set) : undefined;
  const hint = stage === 3 && !told && values.one !== undefined;
  const pair =
    mode !== 2
      ? undefined
      : anchoring
        ? { a: lerp(-5, set.a, span(anchorT, 0.05, 0.45)), b: lerp(5.6, set.b ?? 5.6, span(anchorT, 0.55, 0.9)) }
        : stage === 2 || building
          ? { a: values.a ?? -5, b: values.b ?? 5 }
          : { a: set.a, b: set.b };
  const [a = 0, b = 0] = useSettle([pair?.a ?? 0, pair?.b ?? 0], !anchoring && !guided && !building && stage !== 2);
  const first: Border = { turn: set.turn, shift: a };
  const second: Border = { turn: set.turn, shift: b };
  const two = pair?.b !== undefined;
  const lit = (d: Point) => (mode === 1 ? past(one, d) > 0 : two ? litBetween(set.turn, a, b, !!set.outside, d) : past(first, d) > 0);
  const reveal = guided ? guide : 1;
  const showBorders = building || (told && reveal > 0.3) || (stage === 3 && values.border !== undefined);
  const showLit = told && reveal > 0.65;
  const days = asking ? askedDays(p) : [];
  const answer = asking ? litDay(p) : 0;
  const w: Point = asking ? [p.w1 ?? 1, p.w2 ?? 1] : [Math.cos((one.turn * Math.PI) / 180), Math.sin((one.turn * Math.PI) / 180)];
  const wakesAt = asking ? (p.t ?? 0) : one.shift + MID * (w[0] + w[1]);
  const said = wrong && mode === 2 && !building ? values.borders : undefined;
  // "One will do": the board draws the best single border there is, and what it still gets wrong.
  const single = said === ONE || said === LOUDER ? best : undefined;

  return (
    <Svg width={W} height={H} anchoring={anchoring} label={sceneLabel(spec, stage)}>
      <PlaneGrid s={s} />
      {showLit && mode === 1 && <LitSide s={s} borders={[one]} />}
      {single && <LitSide s={s} borders={[single]} />}
      {showLit && !single && mode === 2 && !two && <LitSide s={s} borders={[first]} />}
      {showLit && !single && mode === 2 && two && (set.outside ? [[flip(first)], [second]] : [[first, flip(second)]]).map((borders, i) => <LitSide key={i} s={s} borders={borders} />)}
      {formal && asking && (
        <g>
          <line x1={s.x(0)} x2={s.x(days[answer - 1]![0])} y1={s.y(days[answer - 1]![1])} y2={s.y(days[answer - 1]![1])} stroke={blue} strokeWidth={2.5} strokeDasharray="3 4" />
          <line x1={s.x(days[answer - 1]![0])} x2={s.x(days[answer - 1]![0])} y1={s.y(0)} y2={s.y(days[answer - 1]![1])} stroke={blue} strokeWidth={2.5} strokeDasharray="3 4" />
        </g>
      )}
      {showBorders && mode === 1 && <BorderLine s={s} b={one} arrow={told || building} />}
      {showBorders && !single && mode === 2 && (
        <>
          <BorderLine s={s} b={first} />
          {two && (!guided || guide > 0.5) && <BorderLine s={s} b={second} />}
        </>
      )}
      {(hint || single) && best && <BorderLine s={s} b={best} dashed />}
      {hint && !best && <BorderLine s={s} b={first} dashed />}
      {said === TWO && <BorderLine s={s} b={{ turn: set.turn + 90, shift: 0 }} dashed />}

      {!asking && set.days.map((d) => {
        const off = anchoring ? false : single ? past(single, d) > 0 !== shouldLight(set, d) : (stage === 2 || !!verdict) && lit(d) !== shouldLight(set, d);
        return <Day key={d.join()} s={s} d={d} lit={shouldLight(set, d)} wrong={off} />;
      })}
      {!anchoring && <PlaneTicks s={s} yStep={2} avoid={(asking ? days : set.days).map(([x, y]) => ({ x, y }))} />}
      {days.map((d, i) => (
        <g key={i} data-border="day">
          {showLit && i + 1 === answer && <circle cx={s.x(d[0])} cy={s.y(d[1])} r={17} fill="none" stroke={INK} strokeWidth={3} />}
          {wrong && values.day === i + 1 && <circle cx={s.x(d[0])} cy={s.y(d[1])} r={17} fill="none" stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />}
          <circle cx={s.x(d[0])} cy={s.y(d[1])} r={12} fill={blue} stroke={GROUND} strokeWidth={2} />
          <text x={s.x(d[0])} y={s.y(d[1]) + 5} textAnchor="middle" fontSize={14} fontWeight={800} fill={GROUND}>{"ABC"[i]}</text>
          {showLit && !formal && (
            <Tag x={s.x(d[0]) + (d[0] > 6 ? -23 : 23)} y={s.y(d[1]) + (d[1] < 1 ? -4 : 5)} anchor={d[0] > 6 ? "end" : "start"} color={INK} size={15}>{fmt(daySum(p, d))}</Tag>
          )}
        </g>
      ))}
      {formal && asking && (
        <>
          <Tag x={s.x(days[answer - 1]![0]) + 9} y={s.y(0) - 8} anchor="start" color={blue} size={15}>x</Tag>
          <Tag x={s.x(0) + 9} y={s.y(days[answer - 1]![1]) - 7} anchor="start" color={blue} size={15}>y</Tag>
        </>
      )}
      {mode === 1 ? <OneNeuron w1={w[0]} w2={w[1]} t={wakesAt} formal={formal} anchoring={anchoring} wakes={say("neuron.wakes")} on={told} /> : <Layers asked={!told && !building} two={two && !single && (stage !== 2 || Math.abs(values.b ?? 5) < 5) && (!anchoring || anchorT > 0.5)} formal={formal} />}
    </Svg>
  );
}

// ── Definition ─────────────────────────────────────────────────────────────────────────────────────

const words = (keys: Record<number, string>) => Object.fromEntries(Object.entries(keys).map(([v, k]) => [v, `lesson.choice.neuron-border.${k}`]));

function solve(target: Values, spec?: ModuleSpec): Values {
  const set = setOf(target);
  if (borderMode(spec) === 1) return target.ax === undefined ? { turn: set.turn, shift: set.a } : { day: litDay(target), border: 1 };
  if (target.build === 1) return { a: set.a, b: set.b ?? 5 };
  return { borders: set.b === undefined ? ONE : TWO, one: 1 };
}

export const neuronBorder: InteractiveDefinition = {
  Board,
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target, spec);
    if (stage === 3 && target.build !== 1) return {};
    return Object.fromEntries(spec.stage2Exploration.controls.map((c) => [c.variableName, c.initial]));
  },
  predictionControls(spec, target): ControlDef[] {
    if (target.build === 1)
      return spec.stage2Exploration.controls.map((c) => ({ variableName: c.variableName, label: c.label, min: c.min, max: c.max, step: c.step, colorToken: c.colorToken }));
    if (borderMode(spec) === 1)
      return [{ variableName: "day", label: "The lamp lights for", min: 1, max: 3, step: 1, colorToken: "slate", choices: [1, 2, 3], choiceLabels: words({ 1: "a", 2: "b", 3: "c" }) }];
    const choices = setOf(target).b === undefined ? [ONE, TWO, NONE] : [ONE, LOUDER, TWO];
    return [{ variableName: "borders", label: "Borders", min: ONE, max: LOUDER, step: 1, colorToken: "slate", choices, choiceLabels: words({ [ONE]: "one", [TWO]: "two", [NONE]: "none", [LOUDER]: "louder" }) }];
  },
  solve,
  evaluate(values, target, _tolerance, spec): Verdict {
    const goal = solve(target, spec);
    const set = setOf(target);
    if (target.build === 1) {
      const off = wrongDays(set, (d) =>
        borderMode(spec) === 1 ? past({ turn: values.turn ?? 0, shift: values.shift ?? 0 }, d) > 0 : litBetween(set.turn, values.a ?? 0, values.b ?? 0, !!set.outside, d)
      ).length;
      if (off === 0) return { correct: true, delta: 0 };
      return { correct: false, delta: off, kind: off > set.days.length / 2 ? "otherSide" : "notSplit" };
    }
    if (borderMode(spec) === 1) {
      const day = values.day ?? 0;
      if (day === goal.day) return { correct: true, delta: 0 };
      const [x, y] = askedDays(target)[day - 1] ?? [0, 0];
      const top = (f: (d: Point) => number) => f([x, y]) === Math.max(...askedDays(target).map(f));
      const byOne = top((d) => (target.w1 ?? 1) * d[0]) || top((d) => (target.w2 ?? 1) * d[1]);
      return { correct: false, delta: day - goal.day!, kind: byOne ? "ignoresOne" : "otherSide" };
    }
    const delta = (values.borders ?? NaN) - goal.borders!;
    if (delta === 0) return { correct: true, delta: 0 };
    const kind = values.borders === LOUDER ? "louder" : values.borders === NONE ? "hopeless" : values.borders === TWO ? "tooMany" : "oneIsEnough";
    return { correct: false, delta, kind };
  },
  formatDelta: () => "",
};
