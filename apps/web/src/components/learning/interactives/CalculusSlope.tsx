import { useEffect, useId, useRef, useState } from "react";
import type { ModuleSpec } from "@versado/core";
import { bandColor, bandFill, clamp, fmt, GROUND, INK, MISS, SEAM, signed } from "../bands";
import { ChoiceGrid, ControlStack } from "../controls";
import { Arrow, labelBox, DirectionArrow, lerp, lineEnds, PlaneGrid, PlaneTicks, span, Svg, Tag, usePlane, useSettle, type PlaneScale } from "./board-kit";
import { PlaneHandle, RAIL_CROSS, RAIL_GUTTER, Rails, useBoardInput } from "./rail";
import { catching, OwnControls, SetupNote } from "./setup-note";
import type { BoardInput, BoardProps, ControlDef, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * Linked curve/slope panels: a shrinking bridge, a local lens, and a surfer. The curve is ink, the place across
 * blue, a rise emerald and steepness violet, on the curve and on its own panel; the bridge stays grey, because
 * its steepness is only an average.
 */
const W = 340;
const LOWER = 252;
const PANEL_H = 218;
/** The bridge (mode 1) is one tall panel: its slope rail is the whole lesson, so no linked trace below. */
const BRIDGE_H = 340;
const MIN_GAP = 0.01;
const EPS = 1e-9;
const blue = bandColor("blue");
const emerald = bandColor("emerald");
const violet = bandColor("violet");
const slate = bandColor("slate");

export function slopeMode(spec?: ModuleSpec): number {
  return spec?.stage2Exploration.fixed?.mode ?? 1;
}

/** Only review changes the curve/anchor; practice setup keys never change the case. */
export function slopeCase(target: Values, spec?: ModuleSpec) {
  const mode = slopeMode(spec);
  return {
    mode,
    anchor: target.anchor_x ?? (mode === 1 && target.answer === -2 ? -1 : spec?.stage2Exploration.fixed?.anchor_x ?? 1),
    straight: mode === 2 && (target.answer ?? 1) >= 5,
  };
}

/** Expanded difference quotient avoids cancellation and never substitutes h=0. */
export function bridgeSlope(anchor: number, gap: number) {
  return 2 * anchor + clamp(gap, MIN_GAP, 3);
}

export function slopeGraph(answer: number, x: number): number {
  switch (answer) {
    case 1: return 2 * x;
    case 2: return x * x;
    case 3: return 2 * Math.abs(x);
    case 4: return -2 * x;
    case 5: return 3;
    case 6: return 3 * x + 1;
    case 7: return 1;
    default: return 0;
  }
}

/** Half a step of the surfer's rail: the pin reads as standing on a level spot or a floor crossing this close. */
const ON_SPOT = 0.05 + EPS;

/**
 * What the hill x³ − 3x does where a misplaced pin stands, so the words fit the picture just revealed:
 * it turns (the other way than asked), crosses the floor, or simply climbs or falls.
 */
export function hillAt(x: number): "valley" | "hilltop" | "height" | "climbing" | "falling" {
  if (Math.abs(x - 1) <= ON_SPOT) return "valley";
  if (Math.abs(x + 1) <= ON_SPOT) return "hilltop";
  if ([-Math.sqrt(3), 0, Math.sqrt(3)].some((root) => Math.abs(x - root) <= ON_SPOT)) return "height";
  return Math.abs(x) > 1 ? "climbing" : "falling";
}

function solve(target: Values, spec?: ModuleSpec): Values {
  const { mode, anchor, straight } = slopeCase(target, spec);
  if (mode === 3) return { surfer_x: target.surfer_x ?? -1, ...(target.answer !== undefined ? { answer: target.answer } : {}) };
  return {
    answer: mode === 1 ? 2 * anchor : straight ? 5 : 1,
    ...(target.step_gap_h !== undefined ? { step_gap_h: target.step_gap_h } : {}),
    ...(target.zoom_magnification !== undefined ? { zoom_magnification: target.zoom_magnification } : {}),
  };
}

function control(spec: ModuleSpec, name: string): ControlDef {
  const c = spec.stage2Exploration.controls.find((c) => c.variableName === name)!;
  return { variableName: name, label: c.label, min: c.min, max: c.max, step: c.step, colorToken: c.colorToken };
}

const graphLabels: Readonly<Record<number, string>> = {
  1: "lesson.choice.calculus-slope.rising",
  2: "lesson.choice.calculus-slope.bowl",
  3: "lesson.choice.calculus-slope.vShape",
  4: "lesson.choice.calculus-slope.falling",
  5: "lesson.choice.calculus-slope.constantThree",
  6: "lesson.choice.calculus-slope.originalLine",
  7: "lesson.choice.calculus-slope.constantOne",
  8: "lesson.choice.calculus-slope.constantZero",
};

function predictionControls(spec: ModuleSpec, target: Values): ControlDef[] {
  const { mode, anchor, straight } = slopeCase(target, spec);
  if (mode === 3 && target.answer === undefined) return [control(spec, "surfer_x")];
  const choices = mode === 1 ? [2 * anchor, 2 * anchor + 3, 0, -2 * anchor] : mode === 2 ? (straight ? [5, 6, 7, 8] : [1, 2, 3, 4]) : [-1, 1, 0];
  const setup = mode === 1 ? "step_gap_h" : mode === 2 ? "zoom_magnification" : "surfer_x";
  return [
    ...(target[setup] !== undefined ? [control(spec, setup)] : []),
    {
      variableName: "answer", label: mode === 2 ? "Slope trail" : "Steepness", min: Math.min(...choices), max: Math.max(...choices), step: 1,
      colorToken: "violet", choices,
      // Four short slopes sit in one row, so the bridge and its choices fit a small phone.
      ...(mode === 1 ? { columns: 4 } : {}),
      ...(mode === 2 ? { choiceLabels: graphLabels } : mode === 3 ? { choiceLabels: {
        [-1]: "lesson.choice.calculus-slope.downhill", [1]: "lesson.choice.calculus-slope.uphill", [0]: "lesson.choice.calculus-slope.level",
      } } : {}),
    },
  ];
}

/**
 * The strip under the lower panel, in board units, where the graph-shape options sit. The board
 * reserves it for rails, which this prediction never shows, so the options cost no page height.
 */
const PICK = { x: 24, w: W - 48, h: 76 };
/** Linked panels (modes 2-3) sit close so options, controls and formulas still fit a phone screen. */
const LENS_LOWER = 240;
const LENS_LOW_H = 182;
const PREVIEW = { w: 64, h: 56, pad: 5, reach: 1.6 };

/**
 * Small trails for the graph-shape options. One vertical scale per option set keeps heights
 * comparable (a constant 3 sits above a constant 1), so the pictures carry the answer, not the words.
 */
function previewTrails(options: number[]) {
  const xs = Array.from({ length: 33 }, (_, j) => (j - 16) / 10);
  const all = options.flatMap((a) => xs.map((x) => slopeGraph(a, x)));
  const hi = Math.max(0, ...all);
  const lo = Math.min(0, ...all);
  const sx = (PREVIEW.w / 2 - PREVIEW.pad) / PREVIEW.reach;
  const sy = (PREVIEW.h - 2 * PREVIEW.pad) / (hi - lo);
  const y = (v: number) => PREVIEW.pad + (hi - v) * sy;
  return {
    axisY: y(0),
    path: (a: number) => xs.map((x, j) => `${j ? "L" : "M"}${PREVIEW.w / 2 + x * sx},${y(slopeGraph(a, x))}`).join(" "),
  };
}

/** Sample in data coordinates; SVG clipping handles both curve and diagnostic overshoots. */
function curve(s: PlaneScale, f: (x: number) => number, from = s.xMin, to = s.xMax, n = 100) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const x = lerp(from, to, i / n);
    return `${i ? "L" : "M"}${s.x(x)},${s.y(f(x))}`;
  }).join(" ");
}

/** Practice is sequential. A setup becomes locked before the answer can be picked. */
export function practiceInput(input: BoardInput | undefined, values: Values, target: Values, spec: ModuleSpec): BoardInput | undefined {
  if (!input || target.answer === undefined) return input;
  const key = slopeMode(spec) === 1 ? "step_gap_h" : slopeMode(spec) === 2 ? "zoom_magnification" : "surfer_x";
  if (target[key] === undefined) return input;
  // The surfer's pin is itself a prediction: the direction appears once it is placed anywhere
  // (unlocking on the right spot would give the spot away), and it stays movable after a miss.
  if (slopeMode(spec) === 3 && !input.locked?.includes(key)) {
    const start = spec.stage2Exploration.controls.find((c) => c.variableName === key)?.initial ?? -1.5;
    const placed = Math.abs((values[key] ?? start) - start) > EPS;
    return { ...input, controls: placed ? input.controls : input.controls.filter((c) => c.variableName !== "answer") };
  }
  const goal = target[key]!;
  const ready = Math.abs((values[key] ?? Infinity) - goal) < EPS;
  return {
    ...input,
    onChange: catching(input, key, goal),
    controls: ready ? input.controls : input.controls.filter((c) => c.variableName !== "answer"),
    locked: ready ? [...new Set([...(input.locked ?? []), key])] : input.locked,
  };
}

function Board({ spec, stage, values, target, verdict, anchorT, guide, input, changed }: BoardProps) {
  const { mode, anchor, straight } = slopeCase(target, spec);
  const anchoring = stage === 1;
  const guided = guide !== undefined && guide !== null;
  const hidden = stage === 3 && verdict === null && !guided;
  const wrong = stage === 3 && verdict !== null && !verdict.correct;
  const tags = !anchoring && (!guided || guide >= 1);
  const formal = stage === 4;
  const id = useId().replace(/:/g, "");
  const topClip = `${id}-top`;
  const lowClip = `${id}-low`;
  const lensClip = `${id}-lens`;
  const topH = mode === 1 ? BRIDGE_H : PANEL_H;
  const top = usePlane({ width: W, height: topH, pad: 24, xMin: mode === 1 ? -2 : -2.2, xMax: mode === 1 ? 4 : 2.2, yMin: mode === 1 ? -2 : straight ? -6 : mode === 3 ? -3 : -1, yMax: mode === 1 ? 17 : straight ? 8 : mode === 3 ? 3 : 5 });
  const lower = mode === 1 ? LOWER : LENS_LOWER;
  const lowH = mode === 1 ? PANEL_H - 24 : LENS_LOW_H;
  const boardH = mode === 1 ? BRIDGE_H : lower + lowH + 34;
  const pickY = lower + lowH + 2;
  const low = usePlane({ width: W, height: lowH, pad: 24, xMin: top.xMin, xMax: top.xMax, yMin: -4, yMax: mode === 3 ? 10 : 6 });
  const f = (x: number) => mode === 3 ? x ** 3 - 3 * x : straight ? 3 * x + 1 : x * x;
  const df = (x: number) => mode === 3 ? 3 * x * x - 3 : straight ? 3 : 2 * x;
  const exactGap = anchoring ? lerp(3, MIN_GAP, span(anchorT, 0.2, 0.92)) : guided ? lerp(3, target.step_gap_h ?? MIN_GAP, guide) : values.step_gap_h ?? target.step_gap_h ?? 3;
  const requestedGap = clamp(exactGap, MIN_GAP, 3);
  const [shrinkingGap = requestedGap] = useSettle([stage === 3 && !hidden ? MIN_GAP : requestedGap], stage === 3 && !guided && mode === 1);
  const gap = mode === 1 && stage === 3 && verdict !== null && !guided ? clamp(shrinkingGap, MIN_GAP, 3) : requestedGap;
  /** The demonstration sweeps the whole hill; one that asks for a pin then comes back to it, so it ends on the answer. */
  const demoProbe = (t: number) =>
    mode === 3 && target.surfer_x !== undefined
      ? lerp(lerp(-1.8, 1.8, span(t, 0, 0.6)), target.surfer_x, span(t, 0.65, 1))
      : lerp(-1.8, 1.8, t);
  const probe = anchoring ? lerp(-1.8, 1.8, span(anchorT, 0.3, 0.95)) : guided ? demoProbe(guide) : mode === 3 ? values.surfer_x ?? -1.5 : values.probe_x ?? 1;
  const zoom = anchoring ? lerp(1, 50, span(anchorT, 0.05, 0.6)) : guided ? lerp(1, 50, span(guide, 0, 0.4)) : values.zoom_magnification ?? 1;
  const finiteSlope = bridgeSlope(anchor, gap);
  const [settledSlope = finiteSlope, reveal = 1] = useSettle([hidden ? finiteSlope : 2 * anchor, hidden ? 0 : 1], stage === 3 && !guided);
  const activeInput = stage === 3 ? practiceInput(input, values, target, spec) : input;
  // Coordinate notation fits at the rail's low end; the full lesson name remains its group label.
  const railInput = activeInput && { ...activeInput, controls: activeInput.controls.map((c) => c.variableName === "probe_x" || c.variableName === "surfer_x" ? { ...c, label: "x" } : c) };
  const board = useBoardInput(activeInput, values);
  // The graph-shape answer is picked on the lower panel itself, not in a grid under the board.
  const onBoardAnswer = mode === 2 && stage === 3;
  const free = activeInput?.controls.filter((c) => c.variableName !== "probe_x" && c.variableName !== "surfer_x" && !(onBoardAnswer && c.variableName === "answer")) ?? [];
  const candidate = mode === 2 ? values.answer : undefined;
  const options = straight ? [5, 6, 7, 8] : [1, 2, 3, 4];
  const answerInput = activeInput?.controls.find((c) => c.variableName === "answer");
  // Reaching the setup locks its slider, and a locked slider drops keyboard focus: hand it to the answer.
  const frame = useRef<HTMLDivElement>(null);
  const setupDone = !!answerInput && (activeInput?.locked?.length ?? 0) > (input?.locked?.length ?? 0);
  useEffect(() => {
    if (setupDone && (document.activeElement === document.body || document.activeElement?.matches(":disabled"))) {
      frame.current?.parentElement?.querySelector<HTMLElement>('[role="radio"]:not([disabled])')?.focus({ preventScroll: true });
    }
  }, [setupDone]);
  // Answers that wait for a setup say so in the place they will take.
  const setupControl = stage === 3 && !answerInput && !onBoardAnswer ? input?.controls.find((c) => !c.choices) : undefined;
  const waiting = setupControl && input!.controls.some((c) => c.variableName === "answer") ? setupControl : undefined;
  const answerControl = answerInput ?? predictionControls(spec, target).find((c) => c.variableName === "answer")!;
  const trails = previewTrails(options);
  const solution = solve(target, spec);
  const showTop = mode !== 3 || !hidden;
  const topPoint = mode === 1 ? anchor : probe;
  const limiting = lineEnds(top, settledSlope, anchor * anchor - settledSlope * anchor);
  const bridge = lineEnds(top, finiteSlope, anchor * anchor - finiteSlope * anchor);
  const pulse = changed?.tick ?? 0;
  // Bridge readouts: the steepness sits off the chord's outer side; tiny gaps move rise and run
  // clear of the anchor (rise right of the pin, run under the axis where the tick steps aside).
  const ay = anchor * anchor;
  const chord = { x1: top.x(anchor), y1: top.y(ay), x2: top.x(anchor + gap), y2: top.y((anchor + gap) ** 2) };
  const chordLen = Math.hypot(chord.x2 - chord.x1, chord.y2 - chord.y1) || 1;
  const normal = { x: (chord.y2 - chord.y1) / chordLen, y: -(chord.x2 - chord.x1) / chordLen };
  const tight = chord.x2 - chord.x1 < 40;
  const runAt = { x: anchor + gap / 2, y: 0 };
  // Exploring the lens leaves the slope trail only where the probe has been (the learner builds it).
  const [sweep, setSweep] = useState({ stage, lo: probe, hi: probe });
  useEffect(() => {
    setSweep((r) => r.stage !== stage ? { stage, lo: probe, hi: probe }
      : probe < r.lo || probe > r.hi ? { stage, lo: Math.min(r.lo, probe), hi: Math.max(r.hi, probe) } : r);
  }, [stage, probe]);
  const swept = mode === 2 && stage === 2 && sweep.stage === 2 ? [sweep.lo, sweep.hi] as const : [probe, probe] as const;
  // The lens sits on the side away from the probe, so it never covers the point it magnifies.
  const lensX = probe > 0 ? 72 : 268;
  const lensY = 78;
  // A direction miss with the pin in place shows the chosen heading against the true one, not a gap.
  const pinOff = mode === 3 && Math.abs((values.surfer_x ?? NaN) - (solution.surfer_x ?? NaN)) > Math.max(spec.stage3Prediction.tolerance, 0) + EPS;
  // How far off the pin is; the axis numbers under it step aside.
  const missTag = tags && wrong && mode === 3 && pinOff
    ? { text: `Δx ${signed(probe - solution.surfer_x!)}`, x: low.x((probe + solution.surfer_x!) / 2), y: low.y(0) + 22, anchor: "middle" as const }
    : undefined;
  const label = anchoring ? spec.stage1Anchoring.caption : stage === 2 ? spec.stage2Exploration.prompt : formal ? spec.stage4Formalization.caption : spec.stage3Prediction.challengePrompt;

  return <>
    <div ref={frame} className="relative">
    <Svg width={W} height={boardH} anchoring={anchoring} gutter={mode === 1 ? undefined : { bottom: RAIL_GUTTER }} label={label}>
      <defs>
        <clipPath id={topClip}><rect x={24} y={24} width={W - 48} height={topH - 48} /></clipPath>
        <clipPath id={lowClip}><rect x={24} y={24} width={W - 48} height={lowH - 48} /></clipPath>
        <clipPath id={lensClip}><circle cx={lensX} cy={lensY} r={49} /></clipPath>
      </defs>
      <PlaneGrid s={top} />
      <g clipPath={`url(#${topClip})`}>
        {showTop && <path data-slope="curve" d={curve(top, f)} fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />}
        {mode === 2 && straight && <DirectionArrow s={top} m={3} c={1} color={INK} />}
        {mode === 1 && <>
          {anchoring && anchorT >= 0.5 && <line data-slope="bridge-ghost" {...lineEnds(top, 5, -4)!} stroke={slate} strokeWidth={2} strokeDasharray="3 3" opacity={0.3} />}
          {bridge && <line data-slope="bridge" {...bridge} stroke={slate} strokeWidth={3} />}
          <DirectionArrow s={top} m={finiteSlope} c={anchor * anchor - finiteSlope * anchor} color={slate} />
          <line x1={top.x(anchor)} x2={top.x(anchor + gap)} y1={top.y(anchor * anchor)} y2={top.y(anchor * anchor)} stroke={blue} strokeWidth={4} />
          <line x1={top.x(anchor + gap)} x2={top.x(anchor + gap)} y1={top.y(anchor * anchor)} y2={top.y((anchor + gap) ** 2)} stroke={emerald} strokeWidth={4} />
          <circle cx={top.x(anchor)} cy={top.y(anchor * anchor)} r={6} fill={slate} stroke={GROUND} strokeWidth={2} />
          <circle key={`gap-${pulse}`} className="gb-pulse" cx={top.x(anchor + gap)} cy={top.y((anchor + gap) ** 2)} r={6} fill={blue} />
          {!hidden && <g data-slope="limit">
            {limiting && <line {...limiting} stroke={violet} strokeWidth={4} />}
            <DirectionArrow s={top} m={settledSlope} c={anchor * anchor - settledSlope * anchor} color={violet} />
          </g>}
        </>}
        {mode !== 1 && showTop && <>
          <line x1={top.x(probe)} x2={top.x(probe)} y1={24} y2={PANEL_H - 24} stroke={blue} strokeDasharray="3 3" opacity={0.5} />
          {mode === 3 && <>
            {anchoring && anchorT >= 0.5 && <line data-slope="surfer-ghost" x1={top.x(-1) - 18} x2={top.x(-1) + 18} y1={top.y(2)} y2={top.y(2)} stroke={blue} strokeWidth={7} opacity={0.3} />}
            <line data-slope="surfer" x1={top.x(probe - 0.24)} y1={top.y(f(probe) - 0.24 * df(probe))} x2={top.x(probe + 0.24)} y2={top.y(f(probe) + 0.24 * df(probe))} stroke={blue} strokeWidth={7} strokeLinecap="round" />
            {Math.abs(df(probe)) < EPS && <circle data-slope="level" cx={top.x(probe)} cy={top.y(f(probe))} r={13} fill={bandFill("violet", 22)} stroke={violet} strokeWidth={2} />}
          </>}
          <circle key={`probe-${pulse}`} className="gb-pulse" cx={top.x(probe)} cy={top.y(f(probe))} r={6} fill={blue} />
        </>}
        {wrong && mode === 1 && values.answer !== undefined && <g data-slope="miss">
          <line {...lineEnds(top, values.answer, anchor * anchor - values.answer * anchor)!} stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />
          <DirectionArrow s={top} m={values.answer} c={anchor * anchor - values.answer * anchor} color={MISS} />
          <path d={`M ${top.x(anchor + 0.8)} ${top.y(anchor * anchor + 0.8 * values.answer)} L ${top.x(anchor + 0.8)} ${top.y(anchor * anchor + 0.8 * 2 * anchor)}`} fill="none" stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />
        </g>}
      </g>
      {tags && mode === 1 && <>
        <Tag x={top.x(runAt.x)} y={Math.max(chord.y1 + 19, top.y(0) + 15)} color={blue}>{formal ? "h" : fmt(gap)}</Tag>
        {tight
          ? <Tag x={chord.x2 + 14} y={chord.y1 + 7} anchor="start" color={emerald} size={12}>{formal ? "f(x+h) − f(x)" : fmt(gap * finiteSlope)}</Tag>
          : <Tag x={Math.min(W - 12, chord.x2 + 8)} y={(chord.y1 + chord.y2) / 2 - 8} anchor={gap > 2 ? "end" : "start"} color={emerald} size={12}>{formal ? "f(x+h) − f(x)" : fmt(gap * finiteSlope)}</Tag>}
        <Tag x={(chord.x1 + chord.x2) / 2 + normal.x * 14} y={(chord.y1 + chord.y2) / 2 + normal.y * 14 + 4} anchor={normal.x < 0 ? "end" : "start"} color={slate}>{fmt(finiteSlope)}</Tag>
        {!hidden && <Tag x={top.x(anchor + 1)} y={top.y(anchor * anchor + 2 * anchor) - 12} color={violet}>{formal ? "f′(x)" : fmt(2 * anchor)}</Tag>}
        {wrong && <Tag x={top.x(anchor + 0.8) + 10} y={top.y(anchor * anchor + 0.8 * 2 * anchor) + 18} color={MISS} anchor="start">{`Δ ${signed(verdict.delta)}`}</Tag>}
      </>}
      {mode === 2 && <g data-slope="lens">
        <line x1={top.x(probe)} y1={top.y(f(probe))} x2={lensX + (lensX > W / 2 ? -48 : 48)} y2={lensY + 32} stroke={slate} strokeWidth={1.5} strokeDasharray="3 3" />
        <circle cx={lensX} cy={lensY} r={51} fill={GROUND} stroke={slate} strokeWidth={2} />
        <g clipPath={`url(#${lensClip})`}>
          <path data-slope="lens-curve" d={Array.from({ length: 81 }, (_, i) => {
            const dx = (i - 40) * 1.3 / (30 * zoom);
            return `${i ? "L" : "M"}${lensX + dx * 30 * zoom},${lensY - (f(probe + dx) - f(probe)) * 30 * zoom}`;
          }).join(" ")} fill="none" stroke={INK} strokeWidth={3} />
          <circle cx={lensX} cy={lensY} r={4} fill={blue} />
          {anchoring && anchorT > 0.6 && <path d={`M ${lensX - 43} 100 Q ${lensX} 24 ${lensX + 43} 100`} fill="none" stroke={slate} opacity={0.3} strokeDasharray="3 3" strokeWidth={2} />}
        </g>
        {tags && <Tag x={lensX} y={lensY + 63} color={slate}>{`×${fmt(zoom)}`}</Tag>}
      </g>}
      {tags && mode !== 1 && showTop && !(formal && mode === 3) && <Tag x={top.x(probe) - 10} y={top.y(f(probe)) - 15} anchor="end" color={formal && mode === 2 ? INK : blue}>
        {formal ? mode === 2 ? straight ? "3x+1" : "x²" : "x" : fmt(probe)}
      </Tag>}
      {tags && mode === 3 && showTop && <Tag x={top.x(probe)} y={top.y(f(probe)) + 23} color={violet}>{formal && Math.abs(df(probe)) < EPS ? "f′(x) = 0" : df(probe) > EPS ? "+" : df(probe) < -EPS ? "−" : "0"}</Tag>}
      {mode === 3 && hidden && <g data-slope="hidden-pin">
        <line x1={top.x(probe)} x2={top.x(probe)} y1={25} y2={PANEL_H - 24} stroke={blue} strokeDasharray="3 3" />
        <circle cx={top.x(probe)} cy={top.y(0)} r={7} fill={blue} />
        <Tag x={top.x(probe)} y={top.y(0) - 15} color={blue}>{fmt(probe)}</Tag>
      </g>}
      {!anchoring && <PlaneTicks s={top} yStep={mode === 1 ? 4 : 2} avoid={[{ x: topPoint, y: f(topPoint) }, ...(mode === 1 ? [runAt] : [])]} />}

      {mode !== 1 && <g transform={`translate(0 ${lower})`}>
        <PlaneGrid s={low} />
        <g clipPath={`url(#${lowClip})`}>
          {/* A completed derivative is withheld only for the graph-shape prediction. */}
          {mode === 2 && stage === 2 && swept[1] > swept[0] && <path data-slope="swept" d={curve(low, df, swept[0], swept[1], 40)} fill="none" stroke={violet} strokeWidth={4} strokeLinecap="round" />}
          {(mode === 3 || !hidden && !(mode === 2 && stage <= 2)) && <path data-slope="trace" d={curve(low, df, low.xMin, mode === 2 && guided ? lerp(low.xMin, low.xMax, guide) : mode === 2 && stage === 3 ? lerp(low.xMin, low.xMax, clamp(reveal, 0, 1)) : low.xMax)} fill="none" stroke={violet} strokeWidth={4} strokeLinecap="round" />}
          {mode !== 3 && !hidden && !(mode === 2 && stage <= 2) && !(guided && guide < 1) && <DirectionArrow s={low} m={straight ? 0 : 2} c={straight ? 3 : 0} color={violet} />}
          {mode === 2 && hidden && candidate !== undefined && <path data-slope="candidate" d={curve(low, (x) => slopeGraph(candidate, x))} fill="none" stroke={slate} strokeWidth={3} strokeDasharray="3 3" />}
          {mode === 3 || !hidden ? <>
            <line x1={low.x(topPoint)} x2={low.x(topPoint)} y1={24} y2={lowH - 24} stroke={blue} strokeDasharray="3 3" opacity={0.45} />
            <circle data-slope="slope-dot" cx={low.x(topPoint)} cy={low.y(df(topPoint))} r={6} fill={violet} />
          </> : null}
          {wrong && mode === 2 && candidate !== undefined && <g data-slope="miss">
            <path d={curve(low, (x) => slopeGraph(candidate, x))} fill="none" stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />
            <line x1={low.x(-1)} x2={low.x(-1)} y1={low.y(slopeGraph(candidate, -1))} y2={low.y(df(-1))} stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />
          </g>}
          {wrong && mode === 3 && pinOff && <g data-slope="miss">
            <line x1={low.x(probe)} x2={low.x(solution.surfer_x!)} y1={low.y(0)} y2={low.y(0)} stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />
            <circle cx={low.x(solution.surfer_x!)} cy={low.y(0)} r={11} fill="none" stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />
          </g>}
        </g>
        {tags && (mode === 3 || !hidden) && <Tag x={low.x(topPoint) + 10} y={low.y(df(topPoint)) + (df(topPoint) < -0.5 ? 18 : -12)} anchor="start" color={violet}>{formal ? mode === 2 ? straight ? "3" : "2x" : "f′(x)" : fmt(df(topPoint))}</Tag>}
        {tags && wrong && mode === 2 && candidate !== undefined && <Tag x={low.x(-1) + 10} y={low.y((slopeGraph(candidate, -1) + df(-1)) / 2)} anchor="start" color={MISS}>{`Δ ${signed(slopeGraph(candidate, -1) - df(-1))}`}</Tag>}
        {missTag && <Tag x={missTag.x} y={missTag.y} color={MISS}>{missTag.text}</Tag>}
        {!anchoring && <PlaneTicks s={low} yStep={2} avoid={[{ x: topPoint, y: df(topPoint) }]} clear={missTag ? [labelBox(missTag.text, missTag, 13)] : []} />}
      </g>}
      {mode !== 1 && showTop && <line x1={top.x(probe)} x2={top.x(probe)} y1={PANEL_H - 24} y2={lower + 24} stroke={blue} strokeDasharray="3 3" opacity={0.4} />}

      {/* A static shelf comparison makes zero-without-a-turn visible without another variable. */}
      {(formal || wrong && verdict.kind === "shelf") && mode === 3 && <g data-slope="shelf" transform={`translate(184 ${lower + lowH - 8})`}>
        <path d={Array.from({ length: 41 }, (_, i) => { const x = (i - 20) / 20; return `${i ? "L" : "M"}${60 + 50 * x},${19 - 13 * x ** 3}`; }).join(" ")} fill="none" stroke={INK} strokeWidth={2} />
        <path d="M 10 24 Q 60 46 110 24" fill="none" stroke={violet} strokeWidth={2} />
        <line x1={48} x2={72} y1={19} y2={19} stroke={blue} strokeWidth={5} />
        <Tag x={60} y={12} color={violet} size={11}>0</Tag>
        <Tag x={112} y={44} color={INK} size={11}>x³</Tag>
        <Tag x={8} y={44} color={violet} size={11}>+ 0 +</Tag>
      </g>}
      {formal && mode === 3 && <g data-slope="turn-signs">
        <circle cx={top.x(-1)} cy={top.y(2)} r={5} fill={INK} />
        <circle cx={top.x(1)} cy={top.y(-2)} r={5} fill={INK} />
        <Tag x={top.x(-1) + 8} y={top.y(2) - 12} color={INK} size={12} anchor="start">{spec.stage4Formalization.colorMapping[1]?.symbol}</Tag>
        <Tag x={top.x(-1) - 8} y={top.y(2) - 12} color={violet} size={11} anchor="end">+ 0 −</Tag>
        <Tag x={top.x(1)} y={top.y(-2) - 12} color={INK} size={12}>{spec.stage4Formalization.colorMapping[2]?.symbol}</Tag>
        <Tag x={top.x(1)} y={top.y(-2) + 22} color={violet} size={11}>− 0 +</Tag>
      </g>}
      <g role="group" aria-label={mode === 3 ? spec.stage2Exploration.controls.find((c) => c.variableName === "surfer_x")?.label : spec.stage2Exploration.controls.find((c) => c.variableName === "probe_x")?.label}>
      <Rails input={railInput} values={values} bind={{
        probe_x: { axis: "x", at: top.x, cross: boardH + RAIL_CROSS, reach: top.y(f(probe)) },
        surfer_x: { axis: "x", at: top.x, cross: boardH + RAIL_CROSS, reach: hidden ? top.y(0) : top.y(f(probe)) },
      }} />
      </g>
      {(board.can("probe_x") || board.can("surfer_x")) && <PlaneHandle x={top.x(probe)} y={hidden && mode === 3 ? top.y(0) : top.y(f(probe))} color={blue} cursor="ew-resize" onDrag={(pt) => board.set(mode === 3 ? "surfer_x" : "probe_x", top.fromX(pt.x))} />}
      {stage === 3 && !hidden && mode === 3 && target.answer !== undefined && <Arrow x1={top.x(probe)} y1={top.y(f(probe))} x2={top.x(probe + 0.45)} y2={top.y(f(probe + 0.45))} color={violet} width={3} />}
      {wrong && mode === 3 && !pinOff && values.answer !== undefined && <g data-slope="miss">
        <Arrow x1={top.x(probe)} y1={top.y(f(probe))} x2={top.x(probe) + 34} y2={top.y(f(probe)) - 22 * values.answer} color={MISS} width={3} className="gb-march" dashed />
      </g>}
    </Svg>
    {/* Stays through a miss, so the learner can pick again while the evidence is on the board. */}
    {onBoardAnswer && <div data-slope="candidates" className="absolute" style={{
      left: `${(PICK.x / W) * 100}%`, top: `${(pickY / (boardH + RAIL_GUTTER)) * 100}%`,
      width: `${(PICK.w / W) * 100}%`, height: `${(PICK.h / (boardH + RAIL_GUTTER)) * 100}%`,
    }}>
      <ChoiceGrid
        control={{ ...answerControl, choices: options }}
        value={candidate}
        onChange={(v) => activeInput?.onChange("answer", v)}
        disabled={!answerInput || activeInput?.locked?.includes("answer")}
        columns={options.length}
        className="h-full"
        preview={(answer, checked) => <svg viewBox={`0 0 ${PREVIEW.w} ${PREVIEW.h}`} className="block h-full w-full" aria-hidden>
          <line x1={PREVIEW.pad} x2={PREVIEW.w - PREVIEW.pad} y1={trails.axisY} y2={trails.axisY} stroke={SEAM} />
          <line x1={PREVIEW.w / 2} x2={PREVIEW.w / 2} y1={0} y2={PREVIEW.h} stroke={SEAM} />
          <path {...(checked ? { "data-slope": "candidate" } : {})} d={trails.path(answer)} fill="none" stroke={checked ? violet : slate} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        </svg>}
      />
    </div>}
    </div>
    {(free.length > 0 || waiting) && <OwnControls>
      {free.length > 0 && <ControlStack controls={free} values={values} onChange={activeInput!.onChange} locked={activeInput?.locked} />}
      {/* The surfer's spot is a prediction of its own: the note names its rail, never where it belongs. */}
      {waiting && (mode === 3 ? <SetupNote label="x" /> : <SetupNote label={waiting.label} value={target[waiting.variableName]} />)}
    </OwnControls>}
  </>;
}

export const calculusSlope: InteractiveDefinition = {
  Board,
  // The host uses axes to assign control ownership. Local sliders/choices stay with this board
  // so it can fade practice sequentially; only probe/surfer are rendered as positional rails.
  axes: { probe_x: "x", surfer_x: "x", step_gap_h: "x", zoom_magnification: "y", answer: "y" },
  ownsBelow: (name, spec) => name !== "probe_x" && name !== "surfer_x" && !(slopeMode(spec) === 2 && name === "answer"),
  initialValues(spec, stage, target) {
    const initial = Object.fromEntries(spec.stage2Exploration.controls.map((c) => [c.variableName, c.initial]));
    if (stage === 4) return { ...initial, ...solve(target, spec) };
    if (stage === 3) {
      if (slopeMode(spec) === 3) return { surfer_x: initial.surfer_x ?? -1.5 };
      if (slopeMode(spec) === 2) return { probe_x: initial.probe_x ?? 1, zoom_magnification: initial.zoom_magnification ?? 1 };
      return { step_gap_h: initial.step_gap_h ?? 3 };
    }
    return initial;
  },
  predictionControls,
  solve,
  evaluate(values, target, tolerance, spec) {
    const mode = slopeMode(spec);
    const goal = solve(target, spec);
    const keys = Object.keys(goal);
    if (keys.some((k) => !Number.isFinite(values[k]))) return { correct: false, delta: 0 };
    const failed = keys.find((k) => Math.abs(values[k]! - goal[k]!) > (k === "answer" ? EPS : Math.max(0, tolerance) + EPS));
    if (!failed) return { correct: true, delta: 0 };
    const delta = values[failed]! - goal[failed]!;
    let kind: Verdict["kind"];
    let needed: Verdict["needed"];
    if (mode === 1 && failed === "answer") kind = values.answer === 0 ? "zero" : values.answer === bridgeSlope(slopeCase(target, spec).anchor, 3) ? "secant" : values.answer! * goal.answer! < 0 ? "sign" : "secant";
    // The lesson's hillside climbs and its review's falls: the words follow the one on the board.
    if (mode === 1 && kind === "sign") needed = goal.answer! > 0 ? "up" : "down";
    if (mode === 2 && failed === "answer") kind = ({ 2: "height", 3: "sign", 4: "reversed", 6: "height", 7: "intercept", 8: "flat" } as const)[values.answer as 2 | 3 | 4 | 6 | 7 | 8];
    if (mode === 3) {
      // A wrong heading with the pin in place is its own miss: the pin may be the system's (assisted).
      if (failed === "answer") kind = values.answer === 0 ? "shelf" : "reversed";
      else kind = hillAt(values.surfer_x!);
    }
    return { correct: false, delta, ...(kind ? { kind } : {}), ...(needed ? { needed } : {}) };
  },
  formatDelta: (v) => `Δ ${signed(v.delta)}`,
};
