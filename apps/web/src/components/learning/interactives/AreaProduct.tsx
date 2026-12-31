import { useTranslation } from "react-i18next";
import { bandColor, bandFill, clamp, INK, MISS, MUTE, signed } from "../bands";
import { Lattice, Svg, Tag } from "./board-kit";
import { PlaneHandle, RAIL_CROSS, RAIL_GUTTER, Rails, useBoardInput } from "./rail";
import type { BoardProps, InteractiveDefinition, Values } from "./types";

/** Multiplying is area: an a × b rectangle tiled by unit squares on a peg lattice. */

const U = 28;
const COLS = 10;
const ROWS = 9;
/** The tallest rectangle the height rail builds. */
const MAX_HEIGHT = 8;
const OX = 60; // room for the end-anchored "b = n" height label in stage 4
const W = OX + COLS * U + 20;
const H = ROWS * U + 64;
const OY = H - 36;

function Board({ stage, values, target, verdict, anchorT, changed, guide, input }: BoardProps) {
  const { t: tr } = useTranslation("learn");
  let a: number;
  let b: number;
  if (stage === 1) {
    a = 1 + Math.round(clamp(anchorT / 0.5, 0, 1) * 4);
    b = 1 + Math.round(clamp((anchorT - 0.5) / 0.5, 0, 1) * 2);
  } else {
    // A guided demonstration lays whole rows, one at a time.
    a = Math.round(values.a ?? 1);
    b = Math.round(values.b ?? 1);
  }

  const predicting = stage === 3;
  const showTiles = !predicting || verdict !== null || guide != null;
  const area = target.area ?? 0;
  // With both sides free (no `target.a`) the goal is counted on the learner's own width: it may not be whole
  // rows, or fit on the board.
  const exactRows = predicting ? area / (target.a ?? a) : 0;
  const goalRows = Math.min(exactRows, ROWS);
  const wholeRows = Number.isInteger(exactRows) && exactRows <= ROWS;
  const tiles: { x: number; y: number }[] = [];
  if (showTiles) for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) tiles.push({ x: i, y: j });

  // Too many tiles: the ones past the goal, counted row by row, are left out and outlined as one open shape.
  const tooMany = predicting && !!verdict && !verdict.correct && verdict.delta > 0;
  const extraRow = Math.floor(area / a);
  const extraCol = area % a;
  const inset = 4;
  const [left, right, top] = [OX + inset, OX + a * U - inset, OY - b * U + inset];
  const extraShape =
    extraCol > 0
      ? `M${OX + extraCol * U + inset},${OY - extraRow * U - inset}H${right}V${top}${extraRow + 1 < b ? `H${left}V${OY - (extraRow + 1) * U - inset}H${OX + extraCol * U + inset}` : `H${OX + extraCol * U + inset}`}Z`
      : `M${left},${OY - extraRow * U - inset}H${right}V${top}H${left}Z`;
  const extraMiddle = OX + ((extraRow + 1 === b ? extraCol + a : a) * U) / 2;

  const pulse = (name: string) => (changed?.name === name ? `${name}-${changed.tick}` : name);
  const board = useBoardInput(input, values);
  const blue = bandColor("blue");
  const emerald = bandColor("emerald");

  return (
    <Svg
      anchoring={stage === 1}
      width={W}
      height={H}
      label={tr("pictures.rectangle", { a, b })}
      gutter={{ left: RAIL_GUTTER, bottom: RAIL_GUTTER }}
    >
      <Lattice cols={COLS} rows={ROWS} unit={U} ox={OX} oy={OY - ROWS * U} />

      {/* The tiles are the product, so ink */}
      {tiles
        .filter((t) => !tooMany || t.y * a + t.x < area)
        .map((t) => (
          <rect key={`${t.x}:${t.y}`} data-tile x={OX + t.x * U + 2} y={OY - (t.y + 1) * U + 2} width={U - 4} height={U - 4} rx={3} fill={bandFill("ink", 40)} />
        ))}

      {/* Diagnostic: the rows the answer is missing, drawn where they belong */}
      {predicting && verdict && verdict.delta < 0 && (
        <g>
          <rect
            x={OX}
            y={OY - goalRows * U}
            width={a * U}
            height={(goalRows - b) * U}
            fill="none"
            stroke={MISS}
            strokeWidth={2}
            strokeDasharray="6 4"
            className="gb-march"
          />
          <Tag x={OX + (a * U) / 2} y={OY - ((goalRows + b) / 2) * U + 5} color={MISS}>
            {signed(verdict.delta)} tiles
          </Tag>
        </g>
      )}
      {tooMany && (
        <g>
          <path data-extra d={extraShape} fill="none" stroke={MISS} strokeWidth={2} strokeDasharray="6 4" className="gb-march" />
          <Tag x={extraMiddle} y={OY - ((goalRows + b) / 2) * U + 5} color={MISS}>
            {signed(verdict.delta)} tiles
          </Tag>
        </g>
      )}

      {/* The same gap in rows, beside the height band that has to grow or shrink */}
      {predicting && verdict && !verdict.correct && wholeRows && (
        <Tag x={OX - 12} y={OY - ((goalRows + b) / 2) * U + 5} color={MISS} anchor="end">
          {signed(b - goalRows)}
        </Tag>
      )}

      {/* Rectangle outline */}
      <rect
        className="gb-snap"
        x={OX}
        y={OY - b * U}
        width={a * U}
        height={b * U}
        fill="none"
        stroke={INK}
        strokeWidth={1.5}
      />
      {/* Width band along the bottom, height band along the left */}
      <line
        key={pulse("a")}
        className="gb-pulse"
        x1={OX}
        x2={OX + a * U}
        y1={OY}
        y2={OY}
        stroke={blue}
        strokeWidth={5}
        strokeLinecap="round"
      />
      <line
        key={pulse("b")}
        className="gb-pulse"
        x1={OX}
        x2={OX}
        y1={OY}
        y2={OY - b * U}
        stroke={emerald}
        strokeWidth={5}
        strokeLinecap="round"
      />

      <Tag x={OX + (a * U) / 2} y={OY + 22} color={blue}>
        {stage === 4 ? `a = ${a}` : a}
      </Tag>
      <Tag x={OX - 12} y={OY - (b * U) / 2 + 5} color={emerald} anchor="end">
        {stage === 4 ? `b = ${b}` : b}
      </Tag>

      {showTiles ? (
        <Tag x={OX + (a * U) / 2} y={OY - (b * U) / 2 + 6} color={INK} size={18} weight={800}>
          {stage === 4 ? `area = ${a * b}` : a * b}
        </Tag>
      ) : (
        <Tag x={OX + (COLS * U) / 2} y={OY - ROWS * U + 18} color={MUTE} size={14} weight={700}>
          {`goal ${target.area} tiles`}
        </Tag>
      )}

      {/* Width slides along the bottom, height along the left: each rail beside the band it stretches */}
      <Rails
        input={input}
        values={values}
        bind={{
          a: { axis: "x", at: (v) => OX + v * U, cross: H + RAIL_CROSS, reach: OY },
          b: { axis: "y", at: (v) => OY - v * U, cross: -RAIL_CROSS, reach: OX },
        }}
      />

      {/* Direct manipulation on the plane: grab a vertex of the rectangle itself */}
      {board.can("b") && (
        <PlaneHandle x={OX} y={OY - b * U} color={emerald} cursor="ns-resize" onDrag={(p) => board.set("b", (OY - p.y) / U)} />
      )}
      {board.can("a") && (
        <PlaneHandle x={OX + a * U} y={OY} color={blue} cursor="ew-resize" onDrag={(p) => board.set("a", (p.x - OX) / U)} />
      )}
      {board.can("a") && board.can("b") && (
        <PlaneHandle
          x={OX + a * U}
          y={OY - b * U}
          color={INK}
          onDrag={(p) => {
            board.set("a", (p.x - OX) / U);
            board.set("b", (OY - p.y) / U);
          }}
        />
      )}
    </Svg>
  );
}

const control = (spec: Parameters<InteractiveDefinition["predictionControls"]>[0], name: string) =>
  spec.stage2Exploration.controls.find((c) => c.variableName === name)!;

function solve(target: Values): Values {
  const area = target.area ?? 0;
  if (target.a !== undefined) return { a: target.a, b: area / target.a };
  // Both sides free: any rectangle of that area is right; this one is the nearest to a square that fits.
  const widths = Array.from({ length: COLS }, (_, i) => i + 1).filter((w) => area % w === 0 && area / w <= MAX_HEIGHT);
  const a = widths.sort((p, q) => Math.abs(p - area / p) - Math.abs(q - area / q))[0] ?? 1;
  return { a, b: area / a };
}

export const areaProduct: InteractiveDefinition = {
  Board,
  axes: { a: "x", b: "y" },
  initialValues(spec, stage, target): Values {
    if (stage === 3) return { a: target.a ?? 1, b: 1 };
    if (stage === 4) return solve(target);
    const v: Values = {};
    for (const c of spec.stage2Exploration.controls) v[c.variableName] = c.initial;
    return v;
  },
  predictionControls(spec, target) {
    return (target.a === undefined ? ["a", "b"] : ["b"]).map((name) => {
      const { variableName, label, min, max, step, colorToken } = control(spec, name);
      return { variableName, label, min, max, step, colorToken };
    });
  },
  solve,
  evaluate(values, target) {
    const delta = (target.a ?? values.a ?? 0) * (values.b ?? 0) - (target.area ?? 0);
    return { correct: delta === 0, delta };
  },
  formatDelta(v) {
    return `${signed(v.delta)} tiles`;
  },
};
