import i18n from "i18next";
import { useTranslation } from "react-i18next";
import { bandColor, bandFill, GROUND, INK, MUTE, signed } from "../bands";
import { Lattice, span, Svg, Tag, useSettle } from "./board-kit";
import { PlaneHandle, RAIL_CROSS, RAIL_GUTTER, Rails, useBoardInput } from "./rail";
import type { BoardProps, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * Cutting a square out: a b-by-b corner leaves an a-by-a square, and the strip under the rest turns a
 * quarter and docks on the right. What was an L is one rectangle, a + b long and a − b tall.
 * The corner is cut at the bottom right so both rails grow the way they point (a right, b up), and
 * the part that stays never moves: only the strip does.
 * The prediction asks for the two sides of that rectangle before the strip has moved.
 */

const U = 19;
const COLS = 13;
const ROWS = 10;
const OX = 34;
/** Headroom above the pegs for the name on the prediction's full-height rail. */
const BASE = 38 + ROWS * U;
const W = OX + COLS * U + 15;
const H = BASE + 28;
const X = (v: number) => OX + v * U;
const Y = (v: number) => BASE - v * U;
/** Stage 1 shows its own pair of squares, never the one the prediction asks about. */
const ANCHOR = { a: 5, b: 2 } as const;

type Kind = "squared" | "uncut" | "unglued" | "unturned";

/** Name the mistake in a pair of predicted sides, or undefined when it is only a wrong measure. */
export function diagnose(long: number, short: number, a: number, b: number): Kind | undefined {
  if (long === a + b && short === a - b) return undefined;
  if (long === a - b && short === a - b) return "squared";
  if (short === a) return "uncut";
  if (long === a) return "unglued";
  if (long === 2 * a - b) return "unturned";
  return undefined;
}

/** A filled piece of the big square, in peg coordinates (y up). */
function Piece({ x, y, w, h, strong = false }: { x: number; y: number; w: number; h: number; strong?: boolean }) {
  const r = { x: X(x), y: Y(y + h), width: w * U, height: h * U };
  return (
    <>
      <rect className="gb-snap" {...r} fill={GROUND} />
      <rect className="gb-snap" {...r} fill={bandFill("blue", strong ? 44 : 26)} stroke={bandColor("blue")} strokeWidth={1.5} />
    </>
  );
}

/**
 * The strip on its way: it slides out through the empty corner and stands up on the right
 * (t 0 → 1). Drawn about its own centre, so it turns as one rigid piece.
 */
function Strip({ a, b, t }: { a: number; b: number; t: number }) {
  const from = { x: (a - b) / 2, y: b / 2 };
  const via = { x: a + b / 2, y: b / 2 - 0.5 };
  const to = { x: a + b / 2, y: (a + b) / 2 };
  const u = 1 - t;
  const cx = X(u * u * from.x + 2 * u * t * via.x + t * t * to.x);
  const cy = Y(u * u * from.y + 2 * u * t * via.y + t * t * to.y);
  const box = { x: -((a - b) * U) / 2, y: -(b * U) / 2, width: (a - b) * U, height: b * U };
  return (
    <g data-strip={t >= 1 ? "docked" : t > 0 ? "moving" : "home"} transform={`translate(${cx} ${cy}) rotate(${90 * t})`}>
      <rect {...box} fill={GROUND} />
      <rect {...box} fill={bandFill("blue", 44)} stroke={bandColor("blue")} strokeWidth={1.5} />
    </g>
  );
}

function Ghost({ x, y, w, h, token }: { x: number; y: number; w: number; h: number; token?: "rose" }) {
  return (
    <rect
      className="gb-snap"
      x={X(x)}
      y={Y(y + h)}
      width={w * U}
      height={h * U}
      fill={token ? bandFill(token, 10) : "none"}
      stroke={token ? bandColor(token) : MUTE}
      strokeWidth={token ? 2 : 1}
      strokeDasharray={token ? "5 4" : "3 3"}
    />
  );
}

/** The rebuilt rectangle, outlined as one shape. */
function Rebuilt({ a, b, opacity = 1, pulseKey }: { a: number; b: number; opacity?: number; pulseKey?: string }) {
  return (
    <rect
      key={pulseKey}
      className="gb-pulse"
      x={X(0)}
      y={Y(a)}
      width={(a + b) * U}
      height={(a - b) * U}
      fill="none"
      stroke={bandColor("emerald")}
      strokeWidth={3.5}
      strokeLinejoin="round"
      opacity={opacity}
      style={{ ["--sw" as string]: "3.5px" }}
    />
  );
}

const easeInOut = (t: number) => t * t * (3 - 2 * t);

/** The whole move on one 0 → 1 timeline: cut, slide and turn, dock. Anchoring and guided practice. */
function Story({ a, b, t }: { a: number; b: number; t: number }) {
  const out = easeInOut(span(t, 0.08, 0.3));
  const move = easeInOut(span(t, 0.4, 0.82));
  const cutting = span(t, 0, 0.08);
  return (
    <>
      <Ghost x={0} y={0} w={a - b} h={b} />
      <Ghost x={a - b} y={0} w={b} h={b} token="rose" />
      {/* The cut corner drops away to the right, leaving its dashed outline */}
      {out < 1 && (
        <g transform={`translate(${out * 3 * U} ${out * 0.6 * U})`} opacity={1 - out}>
          <rect x={X(a - b)} y={Y(b)} width={b * U} height={b * U} fill={GROUND} />
          <rect
            x={X(a - b)}
            y={Y(b)}
            width={b * U}
            height={b * U}
            fill={bandFill(cutting < 1 ? "blue" : "rose", 30)}
            stroke={bandColor(cutting < 1 ? "blue" : "rose")}
            strokeWidth={2}
          />
        </g>
      )}
      <Piece x={0} y={b} w={a} h={a - b} />
      <Strip a={a} b={b} t={move} />
      {t > 0.84 && <Rebuilt a={a} b={b} opacity={span(t, 0.84, 0.95)} />}
    </>
  );
}

function Board({ stage, values, target, verdict, anchorT, changed, guide, input }: BoardProps) {
  const { t } = useTranslation("learn");
  const board = useBoardInput(input, values);
  const revealed = stage === 3 && verdict !== null;
  // The reveal turns the strip into place with the world's spring (instant under reduced motion).
  const [turn] = useSettle([revealed ? 1 : 0], stage === 3 && guide == null, 420) as [number];

  const gutter = { left: RAIL_GUTTER, bottom: RAIL_GUTTER };
  if (stage === 1) {
    return (
      <Svg anchoring width={W} height={H} label={t("differenceOfSquares.aria.anchor")} gutter={gutter}>
        <Lattice cols={COLS} rows={ROWS} unit={U} ox={OX} oy={Y(ROWS)} />
        <Story a={ANCHOR.a} b={ANCHOR.b} t={anchorT} />
      </Svg>
    );
  }

  const gate = stage === 3;
  const formal = stage === 4;
  const guided = guide != null;
  const a = (gate ? target.a : values.a) ?? 5;
  const b = (gate ? target.b : values.b) ?? 1;
  const long = values.long ?? 1;
  const short = values.short ?? 1;
  const missed = revealed && !verdict!.correct;
  const asking = gate && !revealed && !guided;
  const docked = !gate || revealed || (guided && guide >= 0.95);

  const blue = bandColor("blue");
  const rose = bandColor("rose");
  const emerald = bandColor("emerald");
  const red = bandColor("red");
  const dims = { a, b, long: a + b, short: a - b };
  const label = asking
    ? t("differenceOfSquares.aria.predict", { a, b, long, short })
    : t("differenceOfSquares.aria.rebuilt", dims);

  return (
    <Svg width={W} height={H} label={label} gutter={gutter}>
      <Lattice cols={COLS} rows={ROWS} unit={U} ox={OX} oy={Y(ROWS)} />

      {guided ? (
        <Story a={a} b={b} t={guide} />
      ) : (
        <>
          {(!gate || revealed) && <Ghost x={0} y={0} w={a - b} h={b} />}
          <Ghost x={a - b} y={0} w={b} h={b} token="rose" />
          {/* With the formula, the square everything came from is named as a whole */}
          {formal && (
            <rect x={X(0)} y={Y(a)} width={a * U} height={a * U} fill="none" stroke={blue} strokeWidth={2} strokeDasharray="5 4" />
          )}
          <Piece x={0} y={b} w={a} h={a - b} />
          {gate ? <Strip a={a} b={b} t={turn} /> : <Piece x={a} y={b} w={b} h={a - b} strong />}
          {docked && <Rebuilt a={a} b={b} pulseKey={changed && !gate ? `${changed.name}-${changed.tick}` : "still"} />}
        </>
      )}

      {/* The learner's rectangle, on the part that stays put */}
      {asking && (
        <rect className="gb-snap" x={X(0)} y={Y(b + short)} width={long * U} height={short * U} fill={bandFill("slate", 22)} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      )}
      {missed && (
        <g>
          {/* Even-odd: only what one rectangle has and the other does not */}
          <path
            data-miss
            fillRule="evenodd"
            fill={bandFill("red", 30)}
            d={`M${X(0)},${Y(b)}V${Y(a)}H${X(a + b)}V${Y(b)}Z M${X(0)},${Y(b)}V${Y(b + short)}H${X(long)}V${Y(b)}Z`}
          />
          <rect className="gb-march" x={X(0)} y={Y(b + short)} width={long * U} height={short * U} fill="none" stroke={red} strokeWidth={3} strokeDasharray="6 4" />
        </g>
      )}

      {/* Lengths on the edges they measure */}
      <Tag x={X(a / 2)} y={Y(a) - 13} color={blue}>
        {formal ? "a" : a}
      </Tag>
      <Tag x={X(a) + 8} y={Y(b / 2) + 5} color={rose} anchor="start">
        {formal ? "b" : b}
      </Tag>
      {docked && (
        <>
          <Tag x={X(a + b / 2)} y={Y(a) - 13} color={rose}>
            {formal ? "+ b" : b}
          </Tag>
          <Tag x={X(0) - 10} y={Y((a + b) / 2) + 5} color={emerald} anchor="end">
            {formal ? "a − b" : a - b}
          </Tag>
        </>
      )}
      {asking && (
        <Tag
          x={long > 10 ? X(long) - 10 : X(long) + 12}
          y={Y(b + short / 2) + 5}
          anchor={long > 10 ? "end" : "start"}
          size={14}
        >
          {`${long} × ${short}`}
        </Tag>
      )}
      {/* Beside the rail's leader, never under it */}
      {missed && (
        <Tag x={X(long + (long < 7 ? 3.3 : -3.3))} y={BASE + 22} color={red} size={14}>
          {`${long} × ${short} → ${a + b} × ${a - b}`}
        </Tag>
      )}
      {formal && (
        <>
          <Tag x={X(a / 2)} y={BASE + 20} color={blue} size={15}>
            a²
          </Tag>
          <Tag x={X(a - b / 2)} y={Y(b / 2) + 5} color={rose} size={14}>
            b²
          </Tag>
          <Tag x={X((a + b) / 2)} y={Y((a + b) / 2) + 6} color={emerald} size={16}>
            (a + b)(a − b)
          </Tag>
        </>
      )}

      <Rails
        input={input}
        values={values}
        bind={{
          a: { axis: "x", at: X, cross: H + RAIL_CROSS, reach: BASE },
          b: { axis: "y", at: Y, cross: -RAIL_CROSS, reach: X(a - b) },
          long: { axis: "x", at: X, cross: H + RAIL_CROSS, reach: Y(b) },
          short: { axis: "y", at: (v) => Y(b + v), cross: -RAIL_CROSS, reach: revealed ? X(0) - 30 : X(0) },
        }}
      />

      {/* Direct manipulation: the big square's corner, the cut's corner, or the predicted rectangle's */}
      {board.can("a") && (
        <PlaneHandle x={X(a)} y={Y(a)} color={blue} cursor="ew-resize" onDrag={(pt) => board.set("a", (pt.x - OX) / U)} />
      )}
      {board.can("b") && (
        <PlaneHandle x={X(a - b)} y={Y(b)} color={rose} cursor="ns-resize" onDrag={(pt) => board.set("b", (BASE - pt.y) / U)} />
      )}
      {asking && (board.can("long") || board.can("short")) && (
        <PlaneHandle
          x={X(long)}
          y={Y(b + short)}
          color={INK}
          cursor={!board.can("short") ? "ew-resize" : !board.can("long") ? "ns-resize" : "move"}
          onDrag={(pt) => {
            board.set("long", (pt.x - OX) / U);
            board.set("short", (BASE - pt.y) / U - b);
          }}
        />
      )}
    </Svg>
  );
}

function solve(target: Values): Values {
  const a = target.a ?? 5;
  const b = target.b ?? 1;
  return { a, b, long: a + b, short: a - b };
}

export const differenceOfSquares: InteractiveDefinition = {
  Board,
  axes: { a: "x", b: "y", long: "x", short: "y" },
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target);
    // The smallest frame: starting from the part that stays put would give the short side away.
    if (stage === 3) return { a: target.a ?? 5, b: target.b ?? 1, long: 1, short: 1 };
    const v: Values = {};
    for (const c of spec.stage2Exploration.controls) v[c.variableName] = c.initial;
    return v;
  },
  predictionControls(_spec, target) {
    return [
      { variableName: "long", label: i18n.t("learn:differenceOfSquares.long") as string, min: 1, max: COLS, step: 1, colorToken: "slate" },
      // The frame stands on the part that stays put, so it can be as tall as the board allows.
      { variableName: "short", label: i18n.t("learn:differenceOfSquares.short") as string, min: 1, max: ROWS - (target.b ?? 1), step: 1, colorToken: "slate" },
    ];
  },
  solve,
  evaluate(values, target): Verdict {
    const goal = solve(target);
    const long = values.long ?? 1;
    const short = values.short ?? 1;
    const dLong = long - goal.long!;
    const dShort = short - goal.short!;
    if (dLong === 0 && dShort === 0) return { correct: true, delta: 0 };
    const delta = dLong !== 0 ? dLong : dShort;
    const kind = diagnose(long, short, goal.a!, goal.b!);
    return kind ? { correct: false, delta, kind } : { correct: false, delta };
  },
  formatDelta(v) {
    return signed(v.delta);
  },
};
