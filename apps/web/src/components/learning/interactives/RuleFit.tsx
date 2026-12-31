import type { ModuleSpec } from "@versado/core";
import { useId } from "react";
import { bandColor, bandFill, fmt, GROUND, INK, MISS, signed } from "../bands";
import {
  labelPlacer,
  lerp,
  lineEnds,
  markBox,
  PlaneGrid,
  PlaneTicks,
  sceneLabel,
  span,
  spotsAround,
  spotsBeside,
  strokeBoxes,
  Svg,
  Tag,
  usePlane,
  useSettle,
  type PlaneScale,
} from "./board-kit";
import { PlaneHandle, RAIL_CROSS, RAIL_GUTTER, Rails, useBoardInput } from "./rail";
import type { BoardProps, ControlDef, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * A rule fitted to examples (Artificial Intelligence, chapter 1). `stage2Exploration.fixed.mode`:
 *  1 guess: a rule through the corner, and what it says about a new day;
 *  2 miss:  how far the rule is from each example, as squares that add up to one bar;
 *  3 bend:  a stiff, a fitting and a memorising rule, and how each does on days it never saw.
 * The whole course keeps these colours: what goes in blue, the true answer emerald, what the machine may
 * change violet, what it says ink, and a miss dashed ink.
 */
const W = 340;
const blue = bandColor("blue");
const emerald = bandColor("emerald");
const violet = bandColor("violet");
const slate = bandColor("slate");
const EPS = 1e-9;

type Mode = 1 | 2 | 3;
export interface Example {
  x: number;
  y: number;
}

export const ruleMode = (spec?: ModuleSpec) => (spec?.stage2Exploration.fixed?.mode ?? 1) as Mode;

// ── Mode 1: the guess ──────────────────────────────────────────────────────────────────────────────

/** Past days on the true rule: up to three places across. */
export function pastDays(p: Values): Example[] {
  return [p.x1, p.x2, p.x3].filter((x): x is number => x !== undefined).map((x) => ({ x, y: (p.truth ?? 2) * x }));
}

/** What the rule says, and the three shortcuts that skip it. */
export function guesses(p: Values) {
  const days = pastDays(p);
  const last = days.at(-1)!;
  const before = days.at(-2)!;
  const ask = p.ask ?? 0;
  return {
    rule: (p.truth ?? 2) * ask,
    /** The closest day's answer again. */
    nearest: last.y,
    /** As much more out as went in. */
    oneMore: last.y + ask - last.x,
    /** The last jump once more, however far the new day is. */
    sameJump: last.y + last.y - before.y,
  };
}

// ── Mode 2: the misses ─────────────────────────────────────────────────────────────────────────────

/** Even places, so a tilt in halves misses by whole numbers. */
const MISS_X = [2, 4, 6] as const;

export const missDays = (p: Values): Example[] => MISS_X.map((x, i) => ({ x, y: p[`y${i + 1}`] ?? 0 }));
/** True answer minus guess: above the rule is positive. */
export const misses = (days: Example[], w: number) => days.map((d) => d.y - w * d.x);
export const tiles = (days: Example[], w: number) => misses(days, w).reduce((sum, e) => sum + e * e, 0);
export const bestTilt = (days: Example[]) => days.reduce((s, d) => s + d.x * d.y, 0) / days.reduce((s, d) => s + d.x * d.x, 0);

export function totals(p: Values) {
  const e = misses(missDays(p), p.w ?? 1);
  const lengths = e.reduce((s, v) => s + Math.abs(v), 0);
  return {
    tiles: e.reduce((s, v) => s + v * v, 0),
    /** Too high and too low are thought to make up for each other. */
    cancelled: Math.abs(e.reduce((s, v) => s + v, 0)),
    /** The gaps' lengths, not squared. */
    lengths,
    /** Added first and squared after. */
    sumSquared: lengths * lengths,
  };
}

// ── Mode 3: the bend ───────────────────────────────────────────────────────────────────────────────

/** Rules by how often they may bend; the last one can pass through all five examples. */
export const THROUGH_ALL = 4;

const day = (x: number, y: number): Example => ({ x, y });
/** `bends` is what the days really follow. Found by search, so each choice's misses differ clearly (see the test). */
export const SETS: readonly { bends: 1 | 2; seen: Example[]; fresh: Example[] }[] = [
  { bends: 1, seen: [day(1, 1), day(2, 1.5), day(3, 2), day(5, 6), day(6, 5.5)], fresh: [day(4, 4), day(5.5, 5.5), day(6.5, 6.5)] },
  { bends: 2, seen: [day(1, 5.5), day(2, 2), day(3, 0.5), day(5, 2), day(6, 2)], fresh: [day(4, 0.5), day(5.5, 1.5), day(6.5, 4)] },
  { bends: 1, seen: [day(1, 7), day(2, 6), day(3, 5.5), day(5, 2), day(6, 2.5)], fresh: [day(4, 4), day(5.5, 2.5), day(6.5, 1.5)] },
  { bends: 2, seen: [day(1, 3.5), day(2, 6), day(3, 7.5), day(5, 5.5), day(6, 5)], fresh: [day(4, 7), day(5.5, 5.5), day(6.5, 3)] },
  { bends: 1, seen: [day(1, 1.5), day(2, 2), day(3, 3.5), day(5, 4), day(6, 5.5)], fresh: [day(4, 3.5), day(5.5, 5), day(6.5, 5.5)] },
  { bends: 2, seen: [day(1, 3), day(2, 2), day(3, 0.5), day(5, 3.5), day(6, 4.5)], fresh: [day(4, 1.5), day(5.5, 4), day(6.5, 6.5)] },
];
export const setOf = (p: Values) => SETS[p.set ?? 0] ?? SETS[0]!;
/** One too stiff, the one that fits, and the one that has learned every example by heart. */
export const bendChoices = (p: Values) => [setOf(p).bends - 1, setOf(p).bends, THROUGH_ALL];

/** The rule with `bends` powers of x that misses the examples by the fewest tiles: its coefficients, lowest first. */
export function fitRule(days: Example[], bends: number): number[] {
  const n = bends + 1;
  const m = Array.from({ length: n }, (_, i) => [
    ...Array.from({ length: n }, (_, j) => days.reduce((s, d) => s + d.x ** (i + j), 0)),
    days.reduce((s, d) => s + d.y * d.x ** i, 0),
  ]);
  for (let i = 0; i < n; i++) {
    const top = m.slice(i).reduce((best, row, k) => (Math.abs(row[i]!) > Math.abs(m[best]![i]!) ? i + k : best), i);
    [m[i], m[top]] = [m[top]!, m[i]!];
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = m[r]![i]! / m[i]![i]!;
      m[r] = m[r]!.map((v, k) => v - f * m[i]![k]!);
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}
export const ruleAt = (c: number[], x: number) => c.reduceRight((sum, k) => sum * x + k, 0);
export const ruleMiss = (c: number[], days: Example[]) => days.reduce((s, d) => s + (ruleAt(c, d.x) - d.y) ** 2, 0);

// ── Drawing ────────────────────────────────────────────────────────────────────────────────────────

const Dot = ({ s, d, r = 6 }: { s: PlaneScale; d: Example; r?: number }) => (
  <circle cx={s.x(d.x)} cy={s.y(d.y)} r={r} fill={emerald} stroke={GROUND} strokeWidth={2} />
);
const NewDay = ({ s, d }: { s: PlaneScale; d: Example }) => <circle cx={s.x(d.x)} cy={s.y(d.y)} r={6} fill={GROUND} stroke={blue} strokeWidth={3} />;

/** A bar in tiles beside the plane, with what it holds on top. */
function MissBar({ x, s, value, max, color, best, show }: { x: number; s: PlaneScale; value: number; max: number; color: string; best?: number; show: boolean }) {
  const floor = s.y(0);
  const y = (v: number) => floor - (Math.min(v, max) / max) * (floor - s.y(s.yMax));
  return (
    <g>
      <line x1={x} x2={x} y1={floor} y2={y(max)} stroke="var(--color-gb-seam)" strokeWidth={14} />
      <line x1={x} x2={x} y1={floor} y2={y(value)} stroke={color} strokeWidth={14} />
      {best !== undefined && <line x1={x - 13} x2={x + 13} y1={y(best)} y2={y(best)} stroke={MISS} strokeWidth={3} strokeDasharray="5 4" className="gb-march" />}
      {show && (
        <Tag x={x} y={y(value) - 7} color={color} size={13}>
          {fmt(Math.round(value * 10) / 10)}
        </Tag>
      )}
    </g>
  );
}

function GuessBoard({ spec, stage, values, target, verdict, anchorT, guide, changed, input }: BoardProps) {
  const s = usePlane({ width: W, height: 280, pad: 26, xMin: -0.4, xMax: 7, yMin: 0, yMax: 16 });
  const p: Values = stage >= 3 ? target : { ...spec.stage2Exploration.fixed };
  const days = pastDays(p);
  const truth = p.truth ?? 2;
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  const turning = stage === 3 && p.build === 1;
  const ask = anchoring ? 5 : stage === 2 ? (values.x ?? 5) : p.ask;
  // The rule stays out of sight at the gate: the learner has to carry it over from the dots.
  const known = stage !== 3 || values.w !== undefined || !!verdict || guided;
  const tilt = anchoring ? lerp(0.4, truth, span(anchorT, 0.45, 0.75)) : guided ? lerp(0.5, truth, span(guide, 0, 0.55)) : verdict && !turning ? truth : (values.w ?? truth);
  const [w = tilt] = useSettle([tilt], !anchoring && !guided);
  const told = stage === 2 || formal || (stage === 3 && !turning && !!verdict) || (guided && guide > 0.8);
  const shownDays = anchoring ? days.filter((_, i) => anchorT > 0.08 + i * 0.12) : days;
  const board = useBoardInput(input, values);
  const wrong = !!verdict && !verdict.correct;
  const answer = truth * (ask ?? 0);
  const said = stage === 2 ? w * (ask ?? 0) : answer;
  const ends = lineEnds(s, w, 0);
  const newDay = ask !== undefined && !turning && (!anchoring || anchorT > 0.8);
  const grow = anchoring ? span(anchorT, 0.8, 0.95) : 1;
  const missed = wrong && values.guess !== undefined ? values.guess : undefined;
  const nearest = days.at(-1)!;
  const inFrame = (y: number) => Math.min(s.yMax, y);

  const { place, labels } = labelPlacer({ x0: 2, y0: 2, x1: W - 2, y1: 278 }, [
    ...(known && ends ? strokeBoxes(ends.x1, ends.y1, ends.x2, ends.y2) : []),
    { x0: 0, x1: W, y0: s.y(0) - 2, y1: s.y(0) + 18 },
    ...days.map((d) => markBox(s.x(d.x), s.y(d.y), 9)),
    ...(ask !== undefined ? strokeBoxes(s.x(ask), s.y(0), s.x(ask), s.y(inFrame(told ? said : 0))) : []),
    ...(missed !== undefined && ask !== undefined ? [markBox(s.x(ask), s.y(inFrame(missed)), 9)] : []),
  ]);
  const step = known && !anchoring && (stage === 2 || formal || turning || values.w !== undefined || guided);
  const stepText = formal ? "w" : signed(Math.round(w * 10) / 10);
  const stepAt = step && place(stepText, [{ x: s.x(1) + 7, y: (s.y(0) + s.y(w)) / 2 + 5, anchor: "start" }, { x: s.x(1) + 6, y: s.y(w * 1.7) - 8, anchor: "start" }], 13);
  const askText = formal ? "x" : fmt(ask ?? 0);
  const askAt = ask !== undefined && !anchoring && !turning && { x: s.x(ask), y: s.y(0) + 17, anchor: "middle" as const };
  const saidText = formal ? "guess" : fmt(Math.round(said * 10) / 10);
  const saidAt = told && !anchoring && ask !== undefined && place(saidText, spotsAround(s.x(ask), s.y(inFrame(said)), 13, 1, 0.3, 13), 13);
  const gapAt = missed !== undefined && ask !== undefined && place(signed(missed - answer), spotsBeside(s.x(ask), s.y(inFrame(missed)), s.x(ask), s.y(inFrame(answer)), 13, true, 16), 13);

  return (
    <Svg width={W} height={280} anchoring={anchoring} gutter={{ bottom: RAIL_GUTTER }} label={sceneLabel(spec, stage)}>
      <PlaneGrid s={s} />
      {step && (
        <g key={`w-${changed?.name === "w" ? changed.tick : 0}`} className="gb-pulse">
          <line x1={s.x(0)} x2={s.x(1)} y1={s.y(0)} y2={s.y(0)} stroke={blue} strokeWidth={3} />
          <line data-rule="tilt" x1={s.x(1)} x2={s.x(1)} y1={s.y(0)} y2={s.y(w)} stroke={violet} strokeWidth={4} strokeLinecap="round" />
        </g>
      )}
      {/* From a dot to the rule it should lie on: only while the rule can still be turned. */}
      {(stage === 2 || turning) && known &&
        days.map((d) => Math.abs(w * d.x - d.y) > 0.05 && (
          <line key={d.x} data-rule="gap" x1={s.x(d.x)} x2={s.x(d.x)} y1={s.y(d.y)} y2={s.y(inFrame(w * d.x))} stroke={MISS} strokeWidth={2} strokeDasharray="4 4" />
        ))}
      {newDay && ask !== undefined && (
        <g key={`x-${changed?.name === "x" ? changed.tick : 0}`}>
          <line x1={s.x(ask)} x2={s.x(ask)} y1={s.y(0)} y2={s.y(told || anchoring ? inFrame(said) * grow : s.yMax)} stroke={blue} strokeWidth={told || anchoring ? 4 : 2} strokeDasharray={told || anchoring ? undefined : "3 4"} strokeLinecap="round" />
          <circle cx={s.x(ask)} cy={s.y(0)} r={5} fill={blue} />
        </g>
      )}
      {known && ends && (!anchoring || anchorT > 0.42) && <line data-rule="rule" {...ends} stroke={INK} strokeWidth={4} strokeLinecap="round" />}
      {shownDays.map((d) => <Dot key={d.x} s={s} d={d} />)}
      {newDay && ask !== undefined && (told || anchoring) && grow >= 1 && said <= s.yMax && <circle data-rule="guess" cx={s.x(ask)} cy={s.y(said)} r={7} fill={INK} stroke={GROUND} strokeWidth={2} />}
      {missed !== undefined && ask !== undefined && (
        <g data-rule="miss">
          {/* How the shortcut got there, from the last day the learner saw. */}
          <line x1={s.x(nearest.x)} y1={s.y(nearest.y)} x2={s.x(ask)} y2={s.y(inFrame(missed))} stroke={MISS} strokeWidth={2.5} strokeDasharray="6 4" className="gb-march" />
          <circle cx={s.x(ask)} cy={s.y(inFrame(missed))} r={7} fill={GROUND} stroke={MISS} strokeWidth={2.5} strokeDasharray="4 3" />
          {gapAt && <Tag {...gapAt} color={MISS}>{signed(missed - answer)}</Tag>}
        </g>
      )}
      {stepAt && <Tag {...stepAt} color={violet}>{stepText}</Tag>}
      {saidAt && <Tag {...saidAt} color={INK}>{saidText}</Tag>}
      {!anchoring && <PlaneTicks s={s} yStep={4} avoid={days} clear={[...labels, ...(askAt ? [markBox(askAt.x, askAt.y - 4, 12)] : [])]} />}
      {askAt && <Tag {...askAt} color={blue}>{askText}</Tag>}
      <Rails input={input} values={values} bind={{ x: { axis: "x", at: s.x, cross: 280 + RAIL_CROSS, reach: s.y(0) } }} />
      {board.can("x") && ask !== undefined && <PlaneHandle x={s.x(ask)} y={s.y(0)} color={blue} cursor="ew-resize" onDrag={(pt) => board.set("x", s.fromX(pt.x))} />}
      {board.can("w") && <PlaneHandle x={s.x(4)} y={s.y((values.w ?? 1) * 4)} color={violet} cursor="ns-resize" onDrag={(pt) => board.set("w", s.fromY(pt.y) / 4)} />}
    </Svg>
  );
}

const BAR_ROOM = 44;

function MissBoard({ spec, stage, values, target, verdict, anchorT, guide, changed, input }: BoardProps) {
  const H = 296;
  const s = usePlane({ width: W - BAR_ROOM, height: H, pad: 24, xMin: 0, xMax: 8, yMin: 0, yMax: 8 });
  const clip = `${useId().replace(/:/g, "")}-plane`;
  const p: Values = stage >= 3 ? target : { ...spec.stage2Exploration.fixed };
  const days = missDays(p);
  const best = bestTilt(days);
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  const turning = stage === 3 && p.build === 1;
  const tilt = anchoring ? lerp(0.35, best, span(anchorT, 0.35, 0.95)) : guided && turning ? lerp(0.5, best, guide) : (values.w ?? p.w ?? best);
  const [w = tilt] = useSettle([tilt], !anchoring && !guided);
  // Before the check only the gaps show: their squares are the answer.
  const squared = stage !== 3 || !!verdict || guided;
  const [size = 1] = useSettle([squared ? 1 : 0], stage === 3 && !guided);
  const grown = guided ? span(guide, 0.1, 0.6) : stage === 3 ? size : 1;
  const e = misses(days, w);
  const total = tiles(days, w);
  const counted = squared && !anchoring && (!guided || guide > 0.7) && grown > 0.99;
  const wrong = !!verdict && !verdict.correct;
  const board = useBoardInput(input, values);
  const ends = lineEnds(s, w, 0);
  const bar = W - 24;
  const max = 20;

  const { place, labels } = labelPlacer({ x0: 2, y0: 2, x1: W - BAR_ROOM, y1: H - 2 }, [
    ...(ends ? strokeBoxes(ends.x1, ends.y1, ends.x2, ends.y2) : []),
    ...days.map((d) => markBox(s.x(d.x), s.y(d.y), 9)),
  ]);

  return (
    <Svg width={W} height={H} anchoring={anchoring} label={sceneLabel(spec, stage)}>
      <defs>
        <clipPath id={clip}><rect x={24} y={8} width={W - BAR_ROOM - 34} height={H - 32} /></clipPath>
      </defs>
      <PlaneGrid s={s} />
      <g clipPath={`url(#${clip})`}>
        {days.map((d, i) => {
          const miss = e[i]!;
          const side = Math.abs(miss) * grown;
          if (Math.abs(miss) < 0.02) return null;
          const top = Math.max(d.y, w * d.x);
          // The square leans to the side with room for it.
          const x = d.x + Math.abs(miss) <= s.xMax ? d.x : d.x - side;
          return (
            <g key={d.x} data-rule="square">
              {side > 0.02 && <rect x={s.x(x)} y={s.y(top)} width={side * s.xUnit} height={Math.abs(miss) * s.yUnit} fill={bandFill("ink", 26)} stroke={MISS} strokeWidth={1.5} />}
              {/* Whole misses show their tiles, so the count can be checked. */}
              {side > 0.99 && Math.abs(miss % 1) < 0.02 &&
                Array.from({ length: Math.round(Math.abs(miss)) - 1 }, (_, k) => (
                  <path key={k} d={`M${s.x(x + k + 1)} ${s.y(top)}v${Math.abs(miss) * s.yUnit}M${s.x(x)} ${s.y(top - k - 1)}h${side * s.xUnit}`} stroke={MISS} strokeWidth={1} opacity={0.6} />
                ))}
              <line x1={s.x(d.x)} x2={s.x(d.x)} y1={s.y(d.y)} y2={s.y(w * d.x)} stroke={MISS} strokeWidth={3} strokeDasharray="5 4" />
            </g>
          );
        })}
      </g>
      {ends && <line data-rule="rule" {...ends} stroke={INK} strokeWidth={4} strokeLinecap="round" />}
      {days.map((d) => <Dot key={d.x} s={s} d={d} />)}
      {!anchoring && !(guided && turning && guide < 1) &&
        days.map((d, i) => {
          const miss = e[i]!;
          if (Math.abs(miss) < 0.05) return null;
          const text = counted && !formal ? fmt(Math.round(miss * miss * 10) / 10) : signed(Math.round(miss * 10) / 10);
          // The count goes inside a square that can hold it.
          const middle = counted && !formal && Math.abs(miss) > 1.4;
          const spot = middle
            ? // A square under its dot has the rule running through it: the count sits above the rule.
              place(text, [{ x: s.x(d.x + (d.x + Math.abs(miss) <= s.xMax ? (miss > 0 ? 0.28 : 0.5) : -0.5) * Math.abs(miss)), y: s.y(miss > 0 ? d.y - 0.3 * miss : (d.y + w * d.x) / 2) + 5, anchor: "middle" }], 13)
            : place(text, spotsBeside(s.x(d.x), s.y(d.y), s.x(d.x), s.y(w * d.x), 13, counted ? true : false), 13);
          return <Tag key={d.x} {...spot} color={MISS}>{text}</Tag>;
        })}
      {formal && (() => {
        const d = days[0]!;
        const truth = place("true", spotsAround(s.x(d.x), s.y(d.y), 13, -1, -1, 13), 13);
        const guess = place("guess", spotsAround(s.x(d.x), s.y(w * d.x), 11, 1, 1, 13), 13);
        return (
          <>
            <Tag {...truth} color={emerald}>true</Tag>
            <Tag {...guess} color={INK}>guess</Tag>
          </>
        );
      })()}
      <g key={`bar-${changed?.tick ?? 0}`}>
        <MissBar x={bar} s={s} value={squared ? total * grown : 0} max={max} color={INK} show={counted}
          best={wrong ? (turning ? tiles(days, best) : values.total) : undefined} />
        {formal && <Tag x={bar} y={H - 6} color={INK} size={12}>cost</Tag>}
      </g>
      {!anchoring && <PlaneTicks s={s} yStep={2} avoid={days} clear={labels} />}
      {board.can("w") && <PlaneHandle x={s.x(5)} y={s.y((values.w ?? 1) * 5)} color={violet} cursor="ns-resize" onDrag={(pt) => board.set("w", s.fromY(pt.y) / 5)} />}
    </Svg>
  );
}

const BEND_X = Array.from({ length: 73 }, (_, i) => 0.4 + (i * 6.4) / 72);

function BendBoard({ spec, stage, values, target, verdict, anchorT, guide, changed }: BoardProps) {
  const H = 300;
  const s = usePlane({ width: W - 72, height: H, pad: 22, xMin: 0, xMax: 7, yMin: 0, yMax: 8 });
  const clip = `${useId().replace(/:/g, "")}-plane`;
  const p: Values = stage >= 3 ? target : { ...spec.stage2Exploration.fixed };
  const { bends, seen, fresh } = setOf(p);
  const anchoring = stage === 1;
  const guided = guide != null;
  const picked = stage === 3 ? values.rule : undefined;
  const chosen = anchoring
    ? anchorT < 0.5 ? bends : THROUGH_ALL
    : stage === 2 ? (values.bend ?? 1)
    : guided ? (guide < 0.45 ? THROUGH_ALL : bends)
    : picked;
  const newDays = anchoring ? anchorT > 0.72 : stage === 2 ? (values.fresh ?? 0) >= 0.5 : stage === 4 || !!verdict || guided || (values.fresh ?? 0) >= 0.5;
  const wrong = !!verdict && !verdict.correct;
  const rule = stage === 4 ? THROUGH_ALL : chosen;
  // A bent rule is moved point by point, so the change can be followed.
  const goal = rule === undefined ? undefined : fitRule(seen, Math.round(rule));
  const heights = useSettle(BEND_X.map((x) => (goal ? ruleAt(goal, x) : 0)), !!goal);
  const path = (ys: number[]) => BEND_X.map((x, i) => `${i ? "L" : "M"}${s.x(x)},${s.y(ys[i]!)}`).join(" ");
  const judged = newDays && goal && (stage !== 3 || !!verdict || guided);
  const known = goal ? ruleMiss(goal, seen) : 0;
  const missed = goal ? ruleMiss(goal, fresh) : 0;
  const max = 24;

  return (
    <Svg width={W} height={H} anchoring={anchoring} label={sceneLabel(spec, stage)}>
      <defs>
        <clipPath id={clip}><rect x={14} y={6} width={W - 88} height={H - 24} /></clipPath>
      </defs>
      <PlaneGrid s={s} />
      <g clipPath={`url(#${clip})`}>
        {wrong && <path data-rule="truth" d={path(BEND_X.map((x) => ruleAt(fitRule(seen, bends), x)))} fill="none" stroke={slate} strokeWidth={3} strokeDasharray="3 4" />}
        {goal && seen.map((d) => <line key={d.x} x1={s.x(d.x)} x2={s.x(d.x)} y1={s.y(d.y)} y2={s.y(ruleAt(goal, d.x))} stroke={emerald} strokeWidth={2.5} strokeDasharray="4 3" />)}
        {judged && fresh.map((d) => <line key={d.x} data-rule="gap" x1={s.x(d.x)} x2={s.x(d.x)} y1={s.y(d.y)} y2={s.y(ruleAt(goal, d.x))} stroke={blue} strokeWidth={2.5} strokeDasharray="4 3" />)}
        {goal && <path data-rule="rule" key={`rule-${changed?.name === "bend" ? changed.tick : 0}`} d={path(heights)} fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />}
      </g>
      {seen.map((d) => <Dot key={d.x} s={s} d={d} />)}
      {newDays && fresh.map((d) => <NewDay key={d.x} s={s} d={d} />)}
      {/* What the rule misses on each kind of day, over the mark of that kind. */}
      {goal && <MissBar x={W - 52} s={s} value={known} max={max} color={emerald} show={!anchoring} />}
      {judged && <MissBar x={W - 20} s={s} value={missed} max={max} color={blue} show={!anchoring} />}
      <circle cx={W - 52} cy={H - 9} r={6} fill={emerald} />
      <circle cx={W - 20} cy={H - 9} r={5} fill={GROUND} stroke={blue} strokeWidth={3} />
      {!anchoring && stage !== 4 && <PlaneTicks s={s} yStep={2} avoid={[...seen, ...(newDays ? fresh : [])]} />}
    </Svg>
  );
}

function Board(props: BoardProps) {
  const mode = ruleMode(props.spec);
  return mode === 1 ? <GuessBoard {...props} /> : mode === 2 ? <MissBoard {...props} /> : <BendBoard {...props} />;
}

// ── Definition ─────────────────────────────────────────────────────────────────────────────────────

const RULE_NAMES: Readonly<Record<number, string>> = {
  0: "lesson.choice.rule-fit.flat",
  1: "lesson.choice.rule-fit.straight",
  2: "lesson.choice.rule-fit.oneBend",
  [THROUGH_ALL]: "lesson.choice.rule-fit.everyDot",
};

function solve(target: Values, spec?: ModuleSpec): Values {
  const mode = ruleMode(spec);
  if (mode === 3) return { rule: setOf(target).bends, fresh: 1 };
  if (mode === 2) return target.build === 1 ? { w: bestTilt(missDays(target)) } : { w: target.w ?? 1, total: totals(target).tiles };
  return target.build === 1 ? { w: target.truth ?? 2 } : { w: target.truth ?? 2, guess: guesses(target).rule };
}

const sorted = (values: number[]) => [...new Set(values.map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b);

function pick(variableName: string, label: string, choices: number[], more: Partial<ControlDef> = {}): ControlDef {
  return { variableName, label, min: choices[0]!, max: choices.at(-1)!, step: 1, colorToken: "slate", choices, ...more };
}

export const ruleFit: InteractiveDefinition = {
  Board,
  axes: { x: "x" },
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target, spec);
    const controls = spec.stage2Exploration.controls;
    if (stage === 3) return target.build === 1 ? { w: controls.find((c) => c.variableName === "w")?.initial ?? 0.5 } : {};
    return Object.fromEntries(controls.map((c) => [c.variableName, c.initial]));
  },
  predictionControls(spec, target) {
    const mode = ruleMode(spec);
    if (mode === 3) return [pick("rule", "Rule", bendChoices(target), { choiceLabels: RULE_NAMES })];
    if (target.build === 1) {
      const c = spec.stage2Exploration.controls.find((x) => x.variableName === "w")!;
      return [{ variableName: "w", label: c.label, min: c.min, max: c.max, step: c.step, colorToken: c.colorToken }];
    }
    const options = sorted(Object.values(mode === 2 ? totals(target) : guesses(target)));
    return [mode === 2 ? pick("total", "Tiles in all", options, { columns: 4 }) : pick("guess", "Your guess", options, { columns: 4 })];
  },
  solve,
  evaluate(values, target, tolerance, spec): Verdict {
    const mode = ruleMode(spec);
    if (mode === 3) {
      const { bends } = setOf(target);
      const delta = (values.rule ?? NaN) - bends;
      return delta === 0 ? { correct: true, delta: 0 } : { correct: false, delta, kind: delta > 0 ? "memorised" : "tooStiff" };
    }
    if (target.build === 1) {
      const delta = (values.w ?? 0) - solve(target, spec).w!;
      return Math.abs(delta) <= tolerance + EPS ? { correct: true, delta: 0 } : { correct: false, delta, kind: mode === 2 ? "notLowest" : "tilt" };
    }
    if (mode === 2) {
      const t = totals(target);
      const delta = (values.total ?? NaN) - t.tiles;
      if (Math.abs(delta) < EPS) return { correct: true, delta: 0 };
      const kind = (["cancelled", "lengths", "sumSquared"] as const).find((k) => Math.abs(t[k] - (values.total ?? NaN)) < EPS);
      return { correct: false, delta, kind };
    }
    const g = guesses(target);
    const delta = (values.guess ?? NaN) - g.rule;
    if (Math.abs(delta) < EPS) return { correct: true, delta: 0 };
    const kind = (["nearest", "oneMore", "sameJump"] as const).find((k) => Math.abs(g[k] - (values.guess ?? NaN)) < EPS);
    return { correct: false, delta, kind };
  },
  formatDelta: (v) => (v.kind === "memorised" || v.kind === "tooStiff" ? "" : signed(Math.round(v.delta * 10) / 10)),
};
