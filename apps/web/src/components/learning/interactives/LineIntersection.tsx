import { useTranslation } from "react-i18next";
import { bandColor, fmt, MISS, missFill, MUTE, signed } from "../bands";
import { lineEnds, PlaneGrid, PlaneTicks, Svg, Tag, usePlane } from "./board-kit";
import { DragArea, PlaneHandle, RAIL_CROSS, RAIL_GUTTER, Rails, useBoardInput } from "./rail";
import type { BoardProps, InteractiveDefinition, Values } from "./types";

/**
 * Equations are crossings: where m·x + b meets the flat line y = c.
 * Prediction: both lines stop short of the crossing, with the climb of one step drawn at the start,
 * so the learner works out where they meet instead of reading it off the board.
 */

const W = 340;
const H = 420;
/** The prediction shows each line only up to this x, then one dotted step of where it is heading. */
export const STUB_X = 1.25;
export const HEADING = 1;

function crossing(m: number, b: number, c: number) {
  return (c - b) / m;
}

function Board({ stage, values, target, verdict, anchorT, changed, guide, input }: BoardProps) {
  const { t: tr } = useTranslation("learn");
  const s = usePlane({ width: W, height: H, pad: 26, xMin: -1, xMax: 6, yMin: -3, yMax: 12 });
  const blue = bandColor("blue");
  const amber = bandColor("amber");
  const emerald = bandColor("emerald");

  const m = stage >= 3 ? (target.m ?? 1) : 2;
  const b = stage >= 3 ? (target.b ?? 0) : 1;
  const c = stage === 1 ? 1 + anchorT * 6 : stage >= 3 ? (target.c ?? 0) : (values.c ?? 0);
  const xc = crossing(m, b, c);
  const guided = guide != null;
  const hidden = stage === 3 && verdict === null && !guided;
  /** A demonstration draws both lines out until they meet, and past it. */
  const drawnTo = guided ? STUB_X + (s.xMax - STUB_X) * guide : s.xMax;
  const marker = values.x ?? 0;
  const whole = lineEnds(s, m, b);
  const cut = s.x(drawnTo);
  const rising = whole && whole.x2 > cut ? { ...whole, x2: cut, y2: s.y(m * drawnTo + b) } : whole;
  // Where the climbing line enters the board: below the floor row for a low start.
  const enterX = Math.max(s.xMin, m === 0 ? s.xMin : ((m > 0 ? s.yMin : s.yMax) - b) / m);
  const climbs = (x0: number, x1: number) => ({ x1: s.x(x0), y1: s.y(m * x0 + b), x2: s.x(x1), y2: s.y(m * x1 + b) });
  const pulse = changed?.name === "c" ? changed.tick : 0;
  const board = useBoardInput(input, values);

  return (
    <Svg
      anchoring={stage === 1}
      width={W}
      height={H}
      label={tr("pictures.levelLine", { c: fmt(c) })}
      gutter={{ left: RAIL_GUTTER, bottom: RAIL_GUTTER }}
    >
      <PlaneGrid s={s} yStep={2} />
      {hidden ? (
        <g data-lines="stubs">
          <line x1={s.x(0)} y1={s.y(b)} x2={s.x(1)} y2={s.y(b)} stroke={MUTE} strokeWidth={2} strokeDasharray="3 3" />
          <line x1={s.x(1)} y1={s.y(b)} x2={s.x(1)} y2={s.y(m + b)} stroke={blue} strokeWidth={2} />
          <Tag x={s.x(1) + 8} y={s.y(b + m / 2) + 5} color={blue} anchor="start">
            {signed(m)}
          </Tag>
          <line {...climbs(enterX, STUB_X)} stroke={blue} strokeWidth={4} strokeLinecap="round" />
          <line {...climbs(STUB_X, STUB_X + HEADING)} stroke={blue} strokeWidth={3} strokeDasharray="2 7" strokeLinecap="round" />
          <circle cx={s.x(0)} cy={s.y(b)} r={5} fill={blue} />
          {/* Assisted practice (`target.climb`): the whole climb, beside the climb of one step */}
          {target.climb === 1 && (
            <g>
              <line x1={s.x(0)} y1={s.y(b)} x2={s.x(0)} y2={s.y(c)} stroke={emerald} strokeWidth={3} strokeDasharray="4 4" />
              <Tag x={s.x(0) + 9} y={s.y((b + c) / 2) + 5} color={emerald} anchor="start">
                {signed(c - b)}
              </Tag>
            </g>
          )}
        </g>
      ) : (
        rising && <line className={stage === 3 && !guided ? "gb-snap" : undefined} {...rising} stroke={blue} strokeWidth={4} strokeLinecap="round" />
      )}
      <line
        key={`flat-${pulse}`}
        className="gb-pulse"
        x1={s.x(s.xMin)}
        x2={s.x(hidden ? STUB_X : drawnTo)}
        y1={s.y(c)}
        y2={s.y(c)}
        stroke={amber}
        strokeWidth={4}
        strokeLinecap="round"
        style={{ ["--sw" as string]: "4px" }}
      />
      {hidden && (
        <line x1={s.x(STUB_X)} x2={s.x(STUB_X + HEADING)} y1={s.y(c)} y2={s.y(c)} stroke={amber} strokeWidth={3} strokeDasharray="2 7" strokeLinecap="round" />
      )}
      <Tag x={s.x(s.xMin) + 4} y={s.y(c) - 8} color={amber} anchor="start">
        {fmt(c)}
      </Tag>
      {stage === 4 && (
        <Tag x={s.x(s.xMax) - 4} y={s.y(m * (s.xMax - 0.4) + b) + 4} color={blue} anchor="end">
          {`${fmt(m)}x ${b < 0 ? "−" : "+"} ${fmt(Math.abs(b))}`}
        </Tag>
      )}

      {/* Diagnostic gap on the floor between the marker and the true crossing */}
      {stage === 3 && verdict && !verdict.correct && (
        <g>
          <rect
            x={s.x(Math.min(marker, xc))}
            y={s.y(0) - 8}
            width={Math.abs(s.x(marker) - s.x(xc))}
            height={16}
            fill={missFill(30)}
            stroke={MISS}
            strokeWidth={2}
            strokeDasharray="6 4"
            className="gb-march"
          />
          <Tag x={(s.x(marker) + s.x(xc)) / 2} y={s.y(0) + 30} color={MISS} size={12}>
            {signed(marker - xc)}
          </Tag>
        </g>
      )}

      {!hidden && xc >= s.xMin && xc <= drawnTo && (
        <g>
          <line x1={s.x(xc)} y1={s.y(c)} x2={s.x(xc)} y2={s.y(0)} stroke={emerald} strokeWidth={2} strokeDasharray="4 4" />
          <circle className="gb-snap" cx={s.x(xc)} cy={s.y(c)} r={8} fill={emerald} />
          <circle className="gb-snap" cx={s.x(xc)} cy={s.y(0)} r={4} fill={emerald} />
          <Tag x={s.x(xc) + 12} y={s.y(c) - 10} color={emerald} anchor="start">
            {`(${fmt(xc)}, ${fmt(c)})`}
          </Tag>
          {/* The answer x is a spot on the floor, straight under the crossing */}
          {stage === 4 && (
            <Tag x={s.x(xc) + 9} y={s.y(0) - 10} color={emerald} anchor="start">
              {`x = ${fmt(xc)}`}
            </Tag>
          )}
        </g>
      )}

      {/* The learner's floor marker */}
      {stage === 3 && (
        <g>
          <polygon
            className="gb-snap"
            points={`${s.x(marker)},${s.y(0) - 2} ${s.x(marker) - 9},${s.y(0) - 18} ${s.x(marker) + 9},${s.y(0) - 18}`}
            fill={bandColor("slate")}
          />
          {/* Beside the marker while the line's start, part of the question, is right above it */}
          <Tag {...(hidden && marker < 1 && b > 0 && b < 2 ? { x: s.x(marker) + 13, y: s.y(0) - 7, anchor: "start" } : { x: s.x(marker), y: s.y(0) - 24 })}>
            {`x = ${fmt(guided ? Math.round(marker) : marker)}`}
          </Tag>
        </g>
      )}
      <PlaneTicks s={s} yStep={2} />
      {/* The flat line's height rides a vertical rail; the floor marker rides a horizontal one */}
      <Rails
        input={input}
        values={values}
        bind={{
          c: { axis: "y", at: s.y, cross: -RAIL_CROSS, reach: s.x(s.xMin) },
          x: { axis: "x", at: s.x, cross: H + RAIL_CROSS, reach: s.y(0) },
        }}
      />

      {/* Direct manipulation: lift the flat line itself, or slide the marker along the floor */}
      {board.can("c") && (
        <DragArea cursor="ns-resize" onDrag={(pt) => board.set("c", s.fromY(pt.y))}>
          <line x1={s.x(s.xMin)} x2={s.x(s.xMax)} y1={s.y(c)} y2={s.y(c)} stroke="transparent" strokeWidth={26} />
        </DragArea>
      )}
      {board.can("x") && (
        <PlaneHandle x={s.x(marker)} y={s.y(0)} color={bandColor("slate")} cursor="ew-resize" r={6} onDrag={(pt) => board.set("x", s.fromX(pt.x))} />
      )}
    </Svg>
  );
}

function solve(target: Values): Values {
  return { x: crossing(target.m ?? 1, target.b ?? 0, target.c ?? 0), c: target.c ?? 0 };
}

export const lineIntersection: InteractiveDefinition = {
  Board,
  axes: { c: "y", x: "x" },
  initialValues(spec, stage, target) {
    if (stage === 3) return { x: 0 };
    if (stage === 4) return solve(target);
    const v: Values = {};
    for (const c of spec.stage2Exploration.controls) v[c.variableName] = c.initial;
    return v;
  },
  predictionControls() {
    return [{ variableName: "x", label: "Marker", min: 0, max: 6, step: 0.25, colorToken: "slate" }];
  },
  solve,
  evaluate(values, target, tolerance) {
    const delta = (values.x ?? 0) - solve(target).x!;
    return { correct: Math.abs(delta) <= tolerance + 1e-9, delta };
  },
  formatDelta(v) {
    return signed(v.delta);
  },
};
