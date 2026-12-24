import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { bandColor, fmt, signed, INK } from "../bands";
import { Arrow, labelPlacer, markBox, PlaneGrid, PlaneTicks, span, spotsAround, spotsBeside, strokeBoxes, Svg, Tag, tickRow, usePlane, useSettle, type PlaneScale } from "./board-kit";
import { ArrowBody, ArrowCarry, carryTo, PlaneHandle, RAIL_CROSS, RAIL_GUTTER, Rails, tipHit, trimInput, useBoardInput } from "./rail";
import type { BoardProps, InteractiveDefinition, Values } from "./types";

/**
 * A vector is a move: so many steps across, so many up — wherever it starts. The main arrow leaves
 * the dot A; while exploring, faded copies leave other spots and change with it, so "the same move"
 * is something the learner sees rather than reads. Exploring also lets the learner pick the arrow up and set
 * it down at another start: its step counts ride along unchanged.
 */

const W = 340;
const H = 340;
const RANGE = { xMin: -5, xMax: 5, yMin: -5, yMax: 5 } as const;

/** Where the move starts while exploring (keeps every tip of the ±4 range on the board). */
const EXPLORE_START = { x: -1, y: -1 };
/** Other starting spots whose copies mirror the main arrow while exploring. */
const COPY_STARTS = [
  { x: -4, y: 2 },
  { x: 2, y: -4 },
];

/** Where Enter or a tap sets the arrow down, in turn. Each is pulled back on the board if the move is long. */
const CARRY_STOPS = [EXPLORE_START, { x: -4, y: -4 }, { x: 0, y: 3 }];

/** Stage 1: one move, carried from one spot and then stamped from three others. */
const ANCHOR_MOVE = { x: 3, y: 2 };
const ANCHOR_STARTS = [
  { x: -4, y: -3 },
  { x: -1, y: 1 },
  { x: 1, y: -4 },
  { x: -4, y: 1 },
];

function inside(s: PlaneScale, p: { x: number; y: number }) {
  return p.x >= s.xMin && p.x <= s.xMax && p.y >= s.yMin && p.y <= s.yMax;
}

/** Board labels, sized so they read as 13px once the rail gutters shrink the drawing on a phone. */
const TAG = 14.5;

/** A small flag planted on a point: the destination. Its cloth flies away from the dot, clear of the arrow. */
function Flag({ s, x, y, color, flip }: { s: PlaneScale; x: number; y: number; color: string; flip: boolean }) {
  const d = flip ? -1 : 1;
  const px = s.x(x);
  const py = s.y(y);
  return (
    <g>
      <line x1={px} y1={py} x2={px} y2={py - 24} stroke={INK} strokeWidth={2} strokeLinecap="round" />
      <polygon points={`${px},${py - 24} ${px + 15 * d},${py - 19} ${px},${py - 13}`} fill={color} />
      <circle cx={px} cy={py} r={4} fill={color} />
    </g>
  );
}

/** Across leg (blue) then up leg (amber) under a move. */
function Legs({ s, from, dx, dy }: { s: PlaneScale; from: { x: number; y: number }; dx: number; dy: number }) {
  const cx = from.x + dx;
  return (
    <g>
      {Math.abs(dx) > 1e-9 && (
        <line x1={s.x(from.x)} y1={s.y(from.y)} x2={s.x(cx)} y2={s.y(from.y)} stroke={bandColor("blue")} strokeWidth={3} strokeDasharray="4 4" strokeLinecap="round" />
      )}
      {Math.abs(dy) > 1e-9 && (
        <line x1={s.x(cx)} y1={s.y(from.y)} x2={s.x(cx)} y2={s.y(from.y + dy)} stroke={bandColor("amber")} strokeWidth={3} strokeDasharray="4 4" strokeLinecap="round" />
      )}
    </g>
  );
}

function Board({ stage, values, target, verdict, anchorT, changed, guide, input }: BoardProps) {
  const { t: tr } = useTranslation("learn");
  const s = usePlane({ width: W, height: H, pad: 26, ...RANGE });
  const violet = bandColor("violet");
  const rose = bandColor("rose");
  const slate = bandColor("slate");
  const red = bandColor("red");
  const exploring = stage === 2;
  // Where the learner set the arrow down. It answers nothing, so it stays on the board and is not a control.
  const [spot, setSpot] = useState(EXPLORE_START);
  useEffect(() => setSpot(EXPLORE_START), [stage]);
  const from = exploring ? spot : { x: target.ax ?? 0, y: target.ay ?? 0 };
  // Near an edge, each step count stops where the arrow's tip would leave the board.
  const reach = exploring
    ? trimInput(input, { dx: [s.xMin - from.x, s.xMax - from.x], dy: [s.yMin - from.y, s.yMax - from.y] })
    : input;
  const board = useBoardInput(reach, values);
  const [dx, dy] = useSettle([values.dx ?? 0, values.dy ?? 0], stage !== 1 && guide == null) as [number, number];
  const [fx, fy] = useSettle([from.x, from.y], exploring) as [number, number];
  const base = { x: fx, y: fy };

  if (stage === 1) {
    // First 40%: the token rides the arrow. Then the same arrow is stamped from the other spots.
    const ride = span(anchorT, 0, 0.4);
    return (
      <Svg anchoring width={W} height={H} label={tr("pictures.sameArrow")}>
        <PlaneGrid s={s} />
        {ANCHOR_STARTS.map((a, i) => {
          const t = i === 0 ? ride : span(anchorT, 0.4 + (i - 1) * 0.2, 0.4 + i * 0.2);
          if (t <= 0) return null;
          const tip = { x: a.x + ANCHOR_MOVE.x * t, y: a.y + ANCHOR_MOVE.y * t };
          return (
            <g key={i}>
              <circle cx={s.x(a.x)} cy={s.y(a.y)} r={5} fill={slate} />
              <Arrow x1={s.x(a.x)} y1={s.y(a.y)} x2={s.x(tip.x)} y2={s.y(tip.y)} color={violet} opacity={i === 0 ? 1 : 0.85} />
              {i === 0 && <circle cx={s.x(tip.x)} cy={s.y(tip.y)} r={7} fill={INK} />}
            </g>
          );
        })}
      </Svg>
    );
  }

  const flag = exploring ? null : { x: target.bx ?? 0, y: target.by ?? 0 };
  const rdx = values.dx ?? 0;
  const rdy = values.dy ?? 0;
  const land = { x: base.x + dx, y: base.y + dy };
  const rland = { x: from.x + rdx, y: from.y + rdy };
  const formal = stage === 4;
  const missed = stage === 3 && verdict !== null && !verdict.correct;
  const morphing = guide != null && guide < 1;
  const pulse = changed ? `${changed.name}-${changed.tick}` : "still";

  // Two kinds of number share this board, and the form tells them apart: a spot is an address (x, y),
  // a move counts signed steps +3.
  const px = { from: { x: s.x(from.x), y: s.y(from.y) }, land: { x: s.x(rland.x), y: s.y(rland.y) } };
  const at = flag && { x: s.x(flag.x), y: s.y(flag.y) };
  const flip = !!flag && flag.x < from.x;
  const cloth = at ? [{ x0: at.x - (flip ? 16 : 5), x1: at.x + (flip ? 5 : 16), y0: at.y - 26, y1: at.y + 5 }] : [];
  const { place, labels } = labelPlacer({ x0: 2, y0: 2, x1: W - 2, y1: H }, [
    tickRow(s),
    markBox(px.from.x, px.from.y, 8),
    markBox(px.land.x, px.land.y, 12),
    ...(exploring ? [markBox((px.from.x + px.land.x) / 2, (px.from.y + px.land.y) / 2, 9)] : []),
    ...strokeBoxes(px.from.x, px.from.y, px.land.x, px.land.y),
    ...strokeBoxes(px.from.x, px.from.y, px.land.x, px.from.y),
    ...strokeBoxes(px.land.x, px.from.y, px.land.x, px.land.y),
    ...cloth,
    ...(missed && at ? strokeBoxes(px.land.x, px.land.y, at.x, at.y) : []),
  ]);
  const tags: { text: string; color: string; x: number; y: number; anchor: "start" | "middle" | "end" }[] = [];
  const put = (text: string, color: string, spots: Parameters<typeof place>[1]) => tags.push({ text, color, ...place(text, spots, TAG) });
  if (!morphing) {
    if (flag && at) {
      const ux = flip ? -1 : 1;
      const uy = flag.y >= from.y ? -1 : 1;
      put(`${formal ? "B " : ""}(${fmt(flag.x)}, ${fmt(flag.y)})`, rose, [
        { x: at.x + 21 * ux, y: at.y - 13, anchor: flip ? "end" : "start" },
        ...spotsAround(at.x, at.y, 14, ux, -uy, TAG),
        { x: at.x, y: at.y - 31, anchor: "middle" },
      ]);
      put(`${formal ? "A " : ""}(${fmt(from.x)}, ${fmt(from.y)})`, slate, spotsAround(px.from.x, px.from.y, 17, -ux, -uy, TAG));
    }
    if (rdx !== 0) put(formal ? `Δx = ${fmt(rdx)}` : signed(rdx), bandColor("blue"), spotsBeside(px.from.x, px.from.y, px.land.x, px.from.y, TAG, rdx > 0 === rdy <= 0));
    if (rdy !== 0) put(formal ? `Δy = ${fmt(rdy)}` : signed(rdy), bandColor("amber"), spotsBeside(px.land.x, px.from.y, px.land.x, px.land.y, TAG, rdx >= 0 === rdy < 0, 10));
    if (formal) put("v", violet, spotsBeside(px.from.x, px.from.y, px.land.x, px.land.y, TAG, rdx > 0 === rdy >= 0));
  }

  const carry = (p: { x: number; y: number }) => {
    const to = carryTo(s, p, rdx, rdy);
    if (to.x === from.x && to.y === from.y) return;
    setSpot(to);
    input?.onExplore?.();
  };
  const cursor = board.can("dx") && board.can("dy") ? "move" : board.can("dx") ? "ew-resize" : "ns-resize";
  const shape = (pt: { x: number; y: number }) => {
    board.set("dx", s.fromX(pt.x) - from.x);
    board.set("dy", s.fromY(pt.y) - from.y);
  };

  return (
    <Svg
      width={W}
      height={H}
      label={tr("pictures.move", { dx: fmt(rdx), dy: fmt(rdy) })}
      gutter={{ left: RAIL_GUTTER, bottom: RAIL_GUTTER }}
    >
      <PlaneGrid s={s} />

      {/* Copies from other spots: no numbers, they only mirror the main arrow */}
      {exploring &&
        [...COPY_STARTS, EXPLORE_START].filter((c) => (c.x !== from.x || c.y !== from.y) && inside(s, { x: c.x + rdx, y: c.y + rdy })).map((c, i) => (
          <g key={i} opacity={0.4}>
            <circle cx={s.x(c.x)} cy={s.y(c.y)} r={4} fill={slate} />
            <Arrow x1={s.x(c.x)} y1={s.y(c.y)} x2={s.x(c.x + dx)} y2={s.y(c.y + dy)} color={violet} width={3} />
          </g>
        ))}

      {flag && <Flag s={s} x={flag.x} y={flag.y} color={rose} flip={flip} />}

      {/* Diagnosis: the gap from where the move lands to the flag; a wrong-way move also gets the right one */}
      {missed && flag && (
        <g>
          {verdict?.kind === "sign" && (
            <Arrow x1={s.x(from.x)} y1={s.y(from.y)} x2={s.x(flag.x)} y2={s.y(flag.y)} color={red} width={3} dashed className="gb-march" />
          )}
          <line x1={s.x(rland.x)} y1={s.y(rland.y)} x2={s.x(flag.x)} y2={s.y(flag.y)} stroke={red} strokeWidth={2.5} strokeDasharray="5 4" className="gb-march" />
          <circle cx={s.x(rland.x)} cy={s.y(rland.y)} r={11} fill="none" stroke={red} strokeWidth={2.5} />
        </g>
      )}

      <g key={pulse} className="gb-pulse">
        <Legs s={s} from={base} dx={dx} dy={dy} />
      </g>
      <Arrow x1={s.x(base.x)} y1={s.y(base.y)} x2={s.x(land.x)} y2={s.y(land.y)} color={violet} width={5} />
      <circle cx={s.x(base.x)} cy={s.y(base.y)} r={6.5} fill={slate} />

      {tags.map(({ text, color, x, y, anchor }) => (
        <Tag key={text + color} x={x} y={y} color={color} anchor={anchor} size={TAG}>
          {text}
        </Tag>
      ))}

      <PlaneTicks s={s} avoid={[from, rland, ...(flag ? [flag] : [])]} clear={[...labels, ...cloth, ...strokeBoxes(px.from.x, px.from.y, px.land.x, px.land.y, 2)]} />
      {/* Each step count rides the axis it moves along; the thumb sits level with the arrow's tip */}
      <Rails
        input={reach}
        values={values}
        bind={{
          dx: { axis: "x", at: (v) => s.x(from.x + v), cross: H + RAIL_CROSS, reach: s.y(rland.y) },
          dy: { axis: "y", at: (v) => s.y(from.y + v), cross: -RAIL_CROSS, reach: s.x(rland.x) },
        }}
      />
      {exploring && input && (
        <ArrowCarry
          from={px.from}
          to={px.land}
          color={violet}
          label={tr("carry", { x: fmt(from.x), y: fmt(from.y) })}
          onCarry={(tail) => carry({ x: s.fromX(tail.x), y: s.fromY(tail.y) })}
          onStep={(x, y) => carry({ x: from.x + x, y: from.y + y })}
          onNext={() => carry(CARRY_STOPS[(CARRY_STOPS.findIndex((p) => p.x === from.x && p.y === from.y) + 1) % CARRY_STOPS.length]!)}
        />
      )}
      {(board.can("dx") || board.can("dy")) && (
        <>
          {!exploring && <ArrowBody from={px.from} to={px.land} color={violet} cursor={cursor} onDrag={shape} />}
          <PlaneHandle x={px.land.x} y={px.land.y} color={violet} cursor={cursor} onDrag={shape} hit={exploring ? tipHit(px.land.x - px.from.x, px.land.y - px.from.y) : undefined} />
        </>
      )}
    </Svg>
  );
}

function solve(target: Values): Values {
  return { dx: (target.bx ?? 0) - (target.ax ?? 0), dy: (target.by ?? 0) - (target.ay ?? 0) };
}

export const vectorMove: InteractiveDefinition = {
  Board,
  axes: { dx: "x", dy: "y" },
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target);
    if (stage === 3) return { dx: 0, dy: 0 };
    const v: Values = {};
    for (const c of spec.stage2Exploration.controls) v[c.variableName] = c.initial;
    return v;
  },
  predictionControls(spec, target) {
    // The move's tip may reach anywhere on the board, so each rail spans the board from this start.
    const from: Record<string, number> = { dx: target.ax ?? 0, dy: target.ay ?? 0 };
    return spec.stage2Exploration.controls.map((c) => ({
      variableName: c.variableName,
      label: c.label,
      min: RANGE.xMin - (from[c.variableName] ?? 0),
      max: RANGE.xMax - (from[c.variableName] ?? 0),
      step: c.step,
      colorToken: c.colorToken,
    }));
  },
  solve,
  evaluate(values, target, tolerance) {
    const goal = solve(target);
    const dx = values.dx ?? 0;
    const dy = values.dy ?? 0;
    const near = (a: number, b: number) => Math.abs(a - b) <= tolerance + 1e-9;
    const correct = near(dx, goal.dx!) && near(dy, goal.dy!);
    const delta = Math.hypot(dx - goal.dx!, dy - goal.dy!);
    if (correct) return { correct, delta: 0 };
    // Giving the flag's own address is the core vector-vs-point confusion: name it first.
    if (near(dx, target.bx ?? 0) && near(dy, target.by ?? 0)) return { correct, delta, kind: "position" };
    if (near(dx, -goal.dx!) && near(dy, -goal.dy!)) return { correct, delta, kind: "sign" };
    return { correct, delta };
  },
  formatDelta(v) {
    return `${fmt(v.delta)} off`;
  },
};
