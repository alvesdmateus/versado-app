import { useId } from "react";
import type { ModuleSpec } from "@versado/core";
import { bandColor, bandFill, clamp, fmt, signed, SEAM } from "../bands";
import { Arrow, labelPlacer, lerp, markBox, PlaneGrid, PlaneTicks, span, spotsAround, spotsBeside, strokeBoxes, Svg, Tag, usePlane, useSettle, type Box, type PlaneScale, type Spot } from "./board-kit";
import { ArrowBody, PlaneHandle, RAIL_CROSS, RAIL_GUTTER, Rails, useBoardInput } from "./rail";
import type { BoardProps, InteractiveDefinition, Values } from "./types";

/** A diagonal forward warp and its undo. Task a/d are responses; only forwardA/forwardD replace the case. */
const W = 340;
const H = 340;
const GUTTER = { left: RAIL_GUTTER, bottom: RAIL_GUTTER };
/** The undo arrows run on their own tracks, hugging the axes just below and left of the forward arrows. */
const UNDO_OFFSET = -0.6;
const TAG = 13;
type Diagonal = { a: number; d: number };
const VERTICES = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
const SOURCES = [{ x: 1, y: 1 }, { x: 1, y: 2 }, { x: 1, y: 3 }];

export function forwardOf(target: Values, spec?: ModuleSpec): Diagonal {
  const fixed = spec?.stage2Exploration.fixed ?? {};
  return { a: target.forwardA ?? fixed.a ?? 2, d: target.forwardD ?? fixed.d ?? 0.5 };
}

/** Positive diagonal powers: 1 = forward, 0 = identity, -1 = inverse. Collapse cannot rewind. */
export function rewindFactors(forward: Diagonal, rewind: number, singular = false): Diagonal {
  if (singular || forward.d === 0) return { a: forward.a, d: 0 };
  const t = clamp(rewind, -1, 1);
  return { a: forward.a ** t, d: forward.d ** t };
}

function solve(target: Values, spec?: ModuleSpec): Values {
  const forward = forwardOf(target, spec);
  return {
    a: target.a ?? 1 / forward.a,
    d: target.d ?? 1 / forward.d,
    // An assisted task presets the forward view, not either undo response.
    ...(target.rewind === undefined ? {} : { rewind: target.rewind }),
  };
}

/**
 * The rail counts in the pieces the stretched edge splits into: thirds undo a threefold stretch, halves a
 * double one or any squeeze. Twelfths were 2 px apart on a phone, so nobody could hold one.
 */
const undoStep = (goal: number) => (goal < 1 ? goal : 0.5);

function tile(s: PlaneScale, m: Diagonal) {
  return VERTICES.map((p) => `${s.x(p.x * m.a)},${s.y(p.y * m.d)}`).join(" ");
}

/** Keep repeating reciprocals exact in the revealed multiplication (3 × 1/3 = 1). */
function factorText(value: number) {
  if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-4) {
    for (const denominator of [3, 6, 12]) {
      const numerator = Math.round(value * denominator);
      if (Math.abs(value - numerator / denominator) < 1e-6) return `${numerator}/${denominator}`;
    }
  }
  return fmt(value);
}

function WarpedGrid({ s, m }: { s: PlaneScale; m: Diagonal }) {
  return (
    <g aria-hidden>
      {Array.from({ length: 21 }, (_, i) => i - 10).map((k) => (
        <g key={k}>
          <line x1={s.x(k * m.a)} x2={s.x(k * m.a)} y1={s.y(-10 * m.d)} y2={s.y(10 * m.d)} stroke={SEAM} />
          <line y1={s.y(k * m.d)} y2={s.y(k * m.d)} x1={s.x(-10 * m.a)} x2={s.x(10 * m.a)} stroke={SEAM} />
        </g>
      ))}
    </g>
  );
}

function Board({ spec, stage, values, target, verdict, anchorT, changed, guide, input }: BoardProps) {
  const s = usePlane({ width: W, height: H, pad: 30, xMin: -5, xMax: 5, yMin: -5, yMax: 5 });
  const clip = useId().replace(/:/g, "");
  const blue = bandColor("blue");
  const emerald = bandColor("emerald");
  const slate = bandColor("slate");
  const red = bandColor("red");
  const anchoring = stage === 1;
  const task = stage >= 3;
  const forward = forwardOf(task ? target : {}, spec);
  const undo = { a: values.a ?? 1, d: values.d ?? 1 };
  const hidden = stage === 3 && verdict === null && guide == null;
  const missed = stage === 3 && verdict !== null && !verdict.correct;
  const morphing = guide != null && guide < 1;
  const singular = !task && (anchoring ? anchorT >= 0.68 : (values.singular ?? 0) >= 0.5);
  let shown: Diagonal;
  if (anchoring) {
    const t = span(anchorT, 0.1, 0.55);
    shown = rewindFactors(forward, 1 - t);
    if (singular) {
      const crush = span(anchorT, 0.68, 0.88);
      shown = { a: lerp(1, forward.a, crush), d: 1 - crush };
    }
  } else if (!task) {
    shown = rewindFactors(forward, values.rewind ?? 1, singular);
  } else {
    shown = hidden ? forward : { a: forward.a * undo.a, d: forward.d * undo.d };
  }
  // A new hidden task or a collapse snaps immediately: an old spring must never disclose a result.
  const [a, d] = useSettle([shown.a, shown.d], !anchoring && !hidden && !singular && guide == null);
  const moving = { a: a!, d: d! };
  const board = useBoardInput(input, values);
  const pulse = changed ? `${changed.name}-${changed.tick}` : "still";
  const formal = stage === 4;
  const undoVisible = task || (!anchoring && !singular && (values.rewind ?? 1) < 0);
  const shownUndo = task ? undo : moving;
  const label = anchoring ? spec.stage1Anchoring.visualMetaphor : task ? spec.stage3Prediction.challengePrompt : spec.stage2Exploration.prompt;
  const bounded = (v: number) => clamp(v, -4.8, 4.8);
  const showProducts = task && !hidden && !morphing;
  // Every number finds its own room, clear of the arrows, frames and handles; the axis numbers step aside.
  const [ox, oy] = [s.x(0), s.y(0)];
  const [trackX, trackY] = [s.x(UNDO_OFFSET), s.y(UNDO_OFFSET)];
  const tip = { a: s.x(bounded(shownUndo.a)), d: s.y(bounded(shownUndo.d)) };
  // Where the tile comes to rest, so the numbers hold still while it settles.
  const corner = { x: s.x(bounded(shown.a)), y: s.y(bounded(shown.d)) };
  const taken: Box[] = [
    ...strokeBoxes(ox, oy, s.x(forward.a), oy),
    ...strokeBoxes(ox, oy, ox, s.y(singular ? 0 : forward.d)),
    ...(undoVisible ? [...strokeBoxes(ox, trackY, tip.a, trackY), ...strokeBoxes(trackX, oy, trackX, tip.d), markBox(tip.a, trackY, 11), markBox(trackX, tip.d, 11)] : []),
    ...[[s.x(1), s.y(1)] as const, ...(hidden ? [] : [[corner.x, corner.y] as const])].flatMap(([x, y]) => [...strokeBoxes(ox, y, x, y, 2), ...strokeBoxes(x, oy, x, y, 2)]),
    // The red frame of a miss: the gap runs from the original edge to where the undo left it.
    ...(missed ? [
      ...strokeBoxes(s.x(1), s.y(1), corner.x, s.y(1), 3), ...strokeBoxes(s.x(1), s.y(1), s.x(1), corner.y, 3), ...strokeBoxes(s.x(1), s.y(1), corner.x, corner.y, 3),
      { x0: Math.min(ox, corner.x), x1: Math.max(ox, corner.x), y0: Math.min(oy, corner.y), y1: Math.max(oy, corner.y) },
    ] : []),
  ];
  const { place, labels } = labelPlacer({ x0: 2, y0: 4, x1: W - 2, y1: s.y(-5) + 12 }, taken);
  const tags: ({ text: string; color: string } & Spot)[] = [];
  const put = (text: string, color: string, spots: Spot[], size = TAG) => {
    tags.push({ text, color, ...place(text, spots, size) });
    // Crossing a line is bearable, printing over another number is not: a placed number counts four times.
    const box = labels.at(-1)!;
    taken.push(box, box, box);
  };
  const acrossSpots = (x: number, down: number): Spot[] => [{ x, y: down, anchor: "middle" }, ...spotsAround(x, trackY, 15, 0, 1, TAG), ...[16, 32, 48, 64, 80].map((more): Spot => ({ x, y: down + more, anchor: "middle" }))];
  const upSpots = (y: number): Spot[] => ([[trackX - 14, "end"], [ox + 12, "start"]] as const).flatMap(([x, anchor]) => [0, -16, 16, -32, 32, 48, 64, -48, -64].map((dy) => ({ x, y: y + 4 + dy, anchor })));
  if (!anchoring && !morphing && !formal) {
    if (showProducts) {
      // Each product starts with its forward factor, so the plain "2" and "0.5" would only say it twice.
      put(`${factorText(forward.a)} × ${factorText(undo.a)} = ${fmt(shown.a)}`, emerald, acrossSpots(tip.a, trackY + 25));
      put(`${factorText(forward.d)} × ${factorText(undo.d)} = ${fmt(shown.d)}`, emerald, upSpots(tip.d));
      if (missed) {
        // Yours minus the original, along the red line it measures; a side that fits has no gap to name.
        const gap = (text: string, x2: number, y2: number) => put(text, red, [...spotsBeside(s.x(1), s.y(1), x2, y2, TAG), ...spotsBeside(s.x(1), s.y(1), x2, y2, TAG, true, 45)]);
        if (Math.abs(shown.a - 1) > 1e-6) gap(`Δ ${signed(shown.a - 1)}`, corner.x, s.y(1));
        if (Math.abs(shown.d - 1) > 1e-6) gap(`Δ ${signed(shown.d - 1)}`, s.x(1), corner.y);
      }
    } else {
      put(fmt(forward.a), blue, [{ x: s.x(forward.a), y: oy + 26, anchor: "middle" }, ...spotsAround(s.x(forward.a), oy, 12, 1, -0.5, TAG)]);
      put(fmt(singular ? 0 : forward.d), blue, [{ x: ox + 10, y: s.y(singular ? 0 : forward.d) - 12, anchor: "start" }, ...spotsAround(ox, s.y(singular ? 0 : forward.d), 12, 0, -1, TAG)]);
      if (undoVisible) {
        put(factorText(shownUndo.a), emerald, acrossSpots(tip.a, trackY + 25));
        put(factorText(shownUndo.d), emerald, upSpots(tip.d));
      }
    }
    if (!missed) put("1 × 1", slate, [{ x: s.x(1) + 6, y: s.y(1) - 6, anchor: "start" }, ...spotsAround(s.x(1), s.y(1), 12, 1, 0, TAG), ...spotsAround(s.x(1), s.y(1), 28, 1, -1, TAG)]);
  }
  if (formal) {
    const a = `${factorText(forward.a)} × ${factorText(undo.a)} = ${fmt(shown.a)}`;
    const d = `${factorText(forward.d)} × ${factorText(undo.d)} = ${fmt(shown.d)}`;
    const fix = (text: string, color: string, x: number, y: number, anchor: Spot["anchor"], size = 12) => put(text, color, [{ x, y, anchor }], size);
    fix(`A: ${fmt(forward.a)}`, blue, s.x(forward.a), oy + 26, "middle");
    fix(`A: ${fmt(forward.d)}`, blue, ox + 10, s.y(forward.d) - 12, "start");
    // "I" names the restored square from inside it; at the corner it met the "A: d" tag.
    fix("I", slate, s.x(0.5), s.y(0.5) + 5, "middle");
    fix(`1/a = ${factorText(undo.a)}`, emerald, s.x(undo.a), trackY + 24, "middle");
    fix(`1/d = ${factorText(undo.d)}`, emerald, trackX - 10, s.y(undo.d) - 10, "end");
    fix(a, emerald, s.x(undo.a), trackY + 42, "middle");
    fix(d, emerald, trackX - 10, s.y(undo.d) + 8, "end");
  }

  return (
    <Svg width={W} height={H} label={label} anchoring={anchoring} gutter={GUTTER}>
      <defs>
        <clipPath id={clip}><rect x={s.x(-5)} y={s.y(5)} width={s.x(5) - s.x(-5)} height={s.y(-5) - s.y(5)} /></clipPath>
      </defs>
      <PlaneGrid s={s} />
      <g clipPath={`url(#${clip})`}>
        <WarpedGrid s={s} m={moving} />
        {/* The original home remains visible, even when different source dots merge. */}
        <polygon points={tile(s, { a: 1, d: 1 })} fill="none" stroke={slate} strokeWidth={2.5} strokeDasharray="3 3" />
        <polygon data-forward-frame points={tile(s, forward)} fill={bandFill("blue", 12)} stroke={blue} strokeWidth={2} strokeDasharray="4 4" />
        {!hidden && VERTICES.slice(1).map((p, i) => (
          <line key={i} x1={s.x(p.x * forward.a)} y1={s.y(p.y * forward.d)} x2={s.x(p.x * moving.a)} y2={s.y(p.y * moving.d)} stroke={emerald} strokeWidth={2} strokeDasharray="3 3" />
        ))}
        <g key={pulse} className={anchoring ? undefined : "gb-pulse"}>
          <polygon data-moving-frame points={tile(s, moving)} fill={bandFill(hidden ? "blue" : "emerald", 22)} stroke={hidden ? blue : emerald} strokeWidth={3} strokeLinejoin="round" />
        </g>
        {singular && SOURCES.map((p, i) => (
          <g key={i}>
            <line x1={s.x(p.x)} y1={s.y(p.y)} x2={s.x(p.x * moving.a)} y2={s.y(p.y * moving.d)} stroke={slate} strokeWidth={1.5} strokeDasharray="3 3" />
            <circle cx={s.x(p.x)} cy={s.y(p.y)} r={5} fill="none" stroke={slate} strokeWidth={2} />
            <circle data-merged-dot cx={s.x(p.x * moving.a)} cy={s.y(p.y * moving.d)} r={6 + i * 3} fill="none" stroke={blue} strokeWidth={2} />
          </g>
        ))}
        {missed && (
          <g data-discrepancy stroke={red} strokeWidth={2.5} strokeDasharray="6 4" className="gb-march" fill="none">
            <polygon points={tile(s, moving)} />
            {VERTICES.slice(1).map((p, i) => <line key={i} x1={s.x(p.x * moving.a)} y1={s.y(p.y * moving.d)} x2={s.x(p.x)} y2={s.y(p.y)} />)}
            <line x1={s.x(1)} y1={s.y(1)} x2={s.x(moving.a)} y2={s.y(1)} />
            <line x1={s.x(1)} y1={s.y(1)} x2={s.x(1)} y2={s.y(moving.d)} />
            {Math.abs(moving.a) > 5 && <line x1={s.x(bounded(moving.a)) - 5} y1={s.y(1) - 5} x2={s.x(bounded(moving.a)) + 5} y2={s.y(1) + 5} strokeDasharray="none" />}
            {Math.abs(moving.d) > 5 && <line x1={s.x(1) - 5} y1={s.y(bounded(moving.d)) - 5} x2={s.x(1) + 5} y2={s.y(bounded(moving.d)) + 5} strokeDasharray="none" />}
          </g>
        )}
      </g>
      {/* Forward and undo factors have separate arrow tracks; the rails align with the undo tips. */}
      <Arrow x1={s.x(0)} y1={s.y(0)} x2={s.x(forward.a)} y2={s.y(0)} color={blue} width={4} />
      <Arrow x1={s.x(0)} y1={s.y(0)} x2={s.x(0)} y2={s.y(singular ? 0 : forward.d)} color={blue} width={4} />
      {undoVisible && (
        <g data-undo-factors>
          <Arrow x1={s.x(0)} y1={s.y(UNDO_OFFSET)} x2={s.x(shownUndo.a)} y2={s.y(UNDO_OFFSET)} color={emerald} />
          <Arrow x1={s.x(UNDO_OFFSET)} y1={s.y(0)} x2={s.x(UNDO_OFFSET)} y2={s.y(shownUndo.d)} color={emerald} />
        </g>
      )}
      {tags.map((tag, i) => <Tag key={i} x={tag.x} y={tag.y} color={tag.color} anchor={tag.anchor} size={formal ? 12 : TAG}>{tag.text}</Tag>)}
      {!anchoring && <PlaneTicks s={s} avoid={[{ x: forward.a, y: 0 }, { x: 0, y: forward.d }, { x: 1, y: 1 }]} clear={labels} />}
      <Rails input={task ? input : undefined} values={values} bind={{
        a: { axis: "x", at: s.x, cross: H + RAIL_CROSS, reach: s.y(UNDO_OFFSET), name: factorText },
        d: { axis: "y", at: s.y, cross: -RAIL_CROSS, reach: s.x(UNDO_OFFSET), name: factorText },
      }} />
      {task && board.can("a") && <ArrowBody from={{ x: s.x(0), y: s.y(UNDO_OFFSET) }} to={{ x: s.x(undo.a), y: s.y(UNDO_OFFSET) }} color={emerald} cursor="ew-resize" onDrag={(p) => board.set("a", s.fromX(p.x))} />}
      {task && board.can("d") && <ArrowBody from={{ x: s.x(UNDO_OFFSET), y: s.y(0) }} to={{ x: s.x(UNDO_OFFSET), y: s.y(undo.d) }} color={emerald} cursor="ns-resize" onDrag={(p) => board.set("d", s.fromY(p.y))} />}
      {task && board.can("a") && <PlaneHandle x={s.x(undo.a)} y={s.y(UNDO_OFFSET)} color={emerald} cursor="ew-resize" onDrag={(p) => board.set("a", s.fromX(p.x))} />}
      {task && board.can("d") && <PlaneHandle x={s.x(UNDO_OFFSET)} y={s.y(undo.d)} color={emerald} cursor="ns-resize" onDrag={(p) => board.set("d", s.fromY(p.y))} />}
    </Svg>
  );
}

export const matrixInverse: InteractiveDefinition = {
  Board,
  axes: { a: "x", d: "y" },
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target, spec);
    if (stage === 3) return { a: 1, d: 1, ...(target.rewind === undefined ? {} : { rewind: target.rewind }) };
    const values: Values = {};
    for (const control of spec.stage2Exploration.controls) values[control.variableName] = control.initial;
    return values;
  },
  predictionControls(spec, target) {
    const goal = solve(target, spec);
    return [
      { variableName: "a", label: "Across", min: -4, max: 4, step: undoStep(goal.a!), colorToken: "emerald" },
      { variableName: "d", label: "Up", min: -4, max: 4, step: undoStep(goal.d!), colorToken: "emerald" },
    ];
  },
  solve,
  evaluate(values, target, tolerance, spec) {
    const goal = solve(target, spec);
    const forward = forwardOf(target, spec);
    const a = values.a ?? 1;
    const d = values.d ?? 1;
    const near = (x: number, y: number) => Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) <= tolerance + 1e-9;
    // A named miss can fall between two marks of the rail: the marks beside it say the same thing.
    const beside = (x: number, y: number, step: number) => Math.abs(x - y) <= Math.max(tolerance, step / 2) + 1e-9;
    const is = (x: number, y: number) => beside(a, x, undoStep(goal.a!)) && beside(d, y, undoStep(goal.d!));
    const delta = Math.hypot(a - goal.a!, d - goal.d!);
    if (near(a, goal.a!) && near(d, goal.d!)) return { correct: true, delta: 0 };
    if (is(-forward.a, -forward.d)) return { correct: false, delta, kind: "negate" };
    if (is(forward.a, forward.d)) return { correct: false, delta, kind: "same" };
    if (is(1 - forward.a, 1 - forward.d)) return { correct: false, delta, kind: "subtract" };
    return { correct: false, delta };
  },
  formatDelta(verdict) {
    return `Δ = ${fmt(verdict.delta)}`;
  },
};
