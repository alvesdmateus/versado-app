import { useEffect, useId, useState } from "react";
import i18n from "i18next";
import { useTranslation } from "react-i18next";
import { bandColor, bandFill, fmt, GROUND, INK, MISS, MUTE, signed } from "../bands";
import { Arrow, lerp, lineEnds, PlaneGrid, PlaneTicks, span, Svg, Tag, usePlane, type PlaneScale } from "./board-kit";
import { PlaneHandle, RAIL_CROSS, RAIL_GUTTER, Rails, svgPoint, useBoardInput } from "./rail";
import type { BoardProps, ControlDef, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * Inequalities are regions. A point is compared with the line at its own x: higher, lower or level.
 *  - Exploring drags one test point; every peg it visits keeps its result, so the region grows out
 *    of single comparisons.
 *  - The prediction shades a side (`side`: 1 above, −1 below) and decides about the line itself
 *    (`edge`: 0 left out, 1 included).
 * Inclusion never rests on colour: an included line is solid with filled pegs, an excluded one is
 * dashed with hollow pegs, and the shaded side is hatched.
 */

const W = 296;
const H = 328;
const PLANE = { width: W, height: H, pad: 22, xMin: -4, xMax: 4, yMin: -4, yMax: 5 } as const;
/** Headroom for the name of the vertical rail. */
const BOX = { x: 0, y: -14, w: W, h: H + 14 };
/** Room for both rails, kept when the prediction takes them away: the plane never moves. */
const GUTTER = { left: RAIL_GUTTER, bottom: RAIL_GUTTER };
/** A review never has rails: the plane keeps its size, centred, without the room under it (short phones need it). */
const ALONE_BOX = { x: -RAIL_GUTTER / 2, y: 0, w: W + RAIL_GUTTER, h: H };

type Side = 1 | -1;
type Relation = "above" | "below" | "level";

export function relation(x: number, y: number, m: number, c: number): Relation {
  const gap = y - (m * x + c);
  return Math.abs(gap) < 1e-9 ? "level" : gap > 0 ? "above" : "below";
}

/** Integer pegs of the plane, split by the line. */
export function pegs(m: number, c: number, which: Relation) {
  const out: { x: number; y: number }[] = [];
  for (let x = PLANE.xMin; x <= PLANE.xMax; x++)
    for (let y = PLANE.yMin; y <= PLANE.yMax; y++) if (relation(x, y, m, c) === which) out.push({ x, y });
  return out;
}

/**
 * Up to three test pegs on one side: two steps from the line where that fits, else one. They skip
 * x = 0, where the axis numbers live.
 */
export function testPoints(m: number, c: number, side: Side) {
  const inside = (y: number) => y >= PLANE.yMin && y <= PLANE.yMax;
  const all = [-3, -2, -1, 1, 2, 3].flatMap((x) => {
    const line = m * x + c;
    if (!inside(line)) return [];
    const y = [line + 2 * side, line + side].find(inside);
    return y === undefined ? [] : [{ x, y, line }];
  });
  if (all.length <= 3) return all;
  return [all[0]!, all[Math.floor(all.length / 2)]!, all[all.length - 1]!];
}

/** The half-plane above or below the line, clipped to the board. */
function regionPath(s: PlaneScale, m: number, c: number, side: Side) {
  const clampY = (y: number) => Math.min(s.yMax, Math.max(s.yMin, y));
  const cuts = m === 0 ? [] : [(s.yMin - c) / m, (s.yMax - c) / m].filter((x) => x > s.xMin && x < s.xMax);
  const xs = [s.xMin, ...cuts.sort((a, b) => a - b), s.xMax];
  const far = side > 0 ? s.yMax : s.yMin;
  const pts = [...xs.map((x) => [x, clampY(m * x + c)] as const), [s.xMax, far] as const, [s.xMin, far] as const];
  return `M${pts.map(([x, y]) => `${s.x(x)},${s.y(y)}`).join("L")}Z`;
}

/** The line as an expression, e.g. "2x − 1". */
export function lineText(m: number, c: number) {
  const x = m === 1 ? "x" : m === -1 ? "−x" : `${m < 0 ? "−" : ""}${fmt(Math.abs(m))}x`;
  return c === 0 ? x : `${x} ${c < 0 ? "−" : "+"} ${fmt(Math.abs(c))}`;
}

/** The shaded side. A wrong one is drawn open: broken hatching and hollow pegs. */
function Region({ s, m, c, side, miss, opacity = 1 }: { s: PlaneScale; m: number; c: number; side: Side; miss: boolean; opacity?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <g opacity={opacity}>
      <defs>
        <pattern id={id} width={9} height={9} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1={0} x2={0} y1={0} y2={9} stroke={INK} strokeOpacity={0.45} strokeWidth={1.5} strokeDasharray={miss ? "4 5" : undefined} />
        </pattern>
      </defs>
      <path d={regionPath(s, m, c, side)} fill={bandFill("ink", miss ? 8 : 20)} />
      <path d={regionPath(s, m, c, side)} fill={`url(#${id})`} data-region={side > 0 ? "above" : "below"} />
      {pegs(m, c, side > 0 ? "above" : "below").map((p) => (
        <circle key={`${p.x}:${p.y}`} cx={s.x(p.x)} cy={s.y(p.y)} r={3} fill={miss ? GROUND : INK} stroke={INK} strokeWidth={miss ? 1.5 : 0} />
      ))}
    </g>
  );
}

/**
 * The boundary: undecided (thin), left out (dashed, hollow pegs) or included (solid, filled pegs). Its dashes are
 * the notation the lesson teaches, and they stand still; only marching dashes are a miss.
 */
function Boundary({ s, m, c, edge, miss }: { s: PlaneScale; m: number; c: number; edge: number | undefined; miss: boolean }) {
  const ends = lineEnds(s, m, c);
  if (!ends) return null;
  const decided = edge !== undefined;
  return (
    <g data-edge={decided ? (edge === 1 ? "in" : "out") : "open"}>
      <line {...ends} stroke={INK} strokeWidth={decided ? 4 : 2} strokeDasharray={edge === 0 ? "9 8" : undefined} strokeLinecap={edge === 0 ? "butt" : "round"} />
      {decided &&
        pegs(m, c, "level").map((p) => (
          <g key={`${p.x}:${p.y}`}>
            <circle cx={s.x(p.x)} cy={s.y(p.y)} r={5.5} fill={edge === 1 ? INK : GROUND} stroke={INK} strokeWidth={2.5} />
            {miss && <circle className="gb-march" cx={s.x(p.x)} cy={s.y(p.y)} r={11} fill="none" stroke={MISS} strokeWidth={2.5} strokeDasharray="5 4" />}
          </g>
        ))}
    </g>
  );
}

function Board({ spec, stage, values, target, verdict, anchorT, guide, input, alone }: BoardProps) {
  const { t } = useTranslation("learn");
  const s = usePlane(PLANE);
  const board = useBoardInput(input, values);
  const emerald = bandColor("emerald");
  const violet = bandColor("violet");
  const fixed = spec.stage2Exploration.fixed ?? {};
  const exploring = stage === 2;

  // Exploring leaves every tested peg behind: the learner's own comparisons draw the two sides.
  const px = values.px ?? 0;
  const py = values.py ?? 0;
  const [tested, setTested] = useState<{ x: number; y: number }[]>([]);
  useEffect(() => {
    if (!exploring) setTested([]);
    else setTested((all) => (all.some((p) => p.x === px && p.y === py) ? all : [...all, { x: px, y: py }]));
  }, [exploring, px, py]);

  if (stage === 1) {
    const m = lerp(-0.75, fixed.m ?? 1, easeInOut(span(anchorT, 0.3, 0.9)));
    const c = fixed.c ?? 1;
    const drawn = span(anchorT, 0, 0.25);
    const ends = lineEnds(s, m, c);
    const lit = anchorT > 0.25;
    return (
      <Svg anchoring width={W} height={H} box={BOX} label={t("lineRegion.aria.anchor")} gutter={GUTTER}>
        <PlaneGrid s={s} />
        {lit &&
          pegs(m, c, "above").map((p) => <circle key={`${p.x}:${p.y}`} cx={s.x(p.x)} cy={s.y(p.y)} r={4.5} fill={INK} />)}
        {ends && (
          <line x1={ends.x1} y1={ends.y1} x2={lerp(ends.x1, ends.x2, drawn)} y2={lerp(ends.y1, ends.y2, drawn)} stroke={INK} strokeWidth={4} strokeLinecap="round" />
        )}
      </Svg>
    );
  }

  if (exploring) {
    const m = fixed.m ?? 1;
    const c = fixed.c ?? 0;
    const line = m * px + c;
    const now = relation(px, py, m, c);
    const ends = lineEnds(s, m, c);
    return (
      <Svg
        width={W}
        height={H}
        box={BOX}
        label={t(`lineRegion.aria.${now}`, { x: fmt(px), y: fmt(py), line: fmt(line) })}
        gutter={GUTTER}
      >
        <PlaneGrid s={s} />
        {tested.map((p) => {
          const r = relation(p.x, p.y, m, c);
          return (
            <circle
              key={`${p.x}:${p.y}`}
              data-tested={r}
              cx={s.x(p.x)}
              cy={s.y(p.y)}
              r={4.5}
              fill={r === "above" ? INK : GROUND}
              stroke={r === "below" ? MUTE : INK}
              strokeWidth={2}
            />
          );
        })}
        {ends && <line {...ends} stroke={INK} strokeWidth={4} strokeLinecap="round" />}
        {/* The comparison: from the line to the point, at the point's own x */}
        {now === "level" ? (
          <circle cx={s.x(px)} cy={s.y(py)} r={13} fill="none" stroke={INK} strokeWidth={2.5} />
        ) : (
          <>
            <Arrow x1={s.x(px)} y1={s.y(line)} x2={s.x(px)} y2={s.y(py)} color={now === "above" ? INK : MUTE} dashed={now === "below"} />
            <circle cx={s.x(px)} cy={s.y(line)} r={4.5} fill={INK} />
          </>
        )}
        <PlaneTicks s={s} avoid={[{ x: px, y: py }, { x: px, y: line }]} />
        {/* The two heights, at the two ends of the gap. Level, they flank the ring as equal numbers;
            at the plane's side edges only one fits. */}
        {!(now === "level" && (px === s.xMin || px === s.xMax)) && (
          <HeightTag s={s} x={px} y={line} color={INK} left={now === "below" ? m > 0 : true} gap={now === "level" ? 16 : 10}>
            {fmt(line)}
          </HeightTag>
        )}
        <HeightTag s={s} x={px} y={py} color={emerald} left={false} gap={now === "level" ? 16 : 14}>
          {fmt(py)}
        </HeightTag>
        <Rails
          input={input}
          values={values}
          bind={{
            px: { axis: "x", at: s.x, cross: H + RAIL_CROSS, reach: s.y(py) },
            py: { axis: "y", at: s.y, cross: -RAIL_CROSS, reach: s.x(px) },
          }}
        />
        {(board.can("px") || board.can("py")) && (
          <PlaneHandle
            x={s.x(px)}
            y={s.y(py)}
            color={violet}
            onDrag={(pt) => {
              board.set("px", s.fromX(pt.x));
              board.set("py", s.fromY(pt.y));
            }}
          />
        )}
      </Svg>
    );
  }

  // ── Prediction, practice and formalization: one line, one side, one decision about the line ──
  const m = target.m ?? 1;
  const c = target.c ?? 0;
  const formal = stage === 4;
  const guided = guide != null;
  // Guided: the line, then one point compared with it, then its whole side, then the line itself.
  const shade = guided ? span(guide, 0.5, 0.7) : 1;
  const edge = guided && guide < 0.85 ? undefined : values.edge;
  const side = values.side === undefined ? undefined : values.side > 0 ? 1 : -1;
  const wrongSide = verdict !== null && !verdict.correct && side !== undefined && side !== target.side;
  const wrongEdge = verdict !== null && !verdict.correct && !wrongSide;
  const proving = formal || guided || verdict !== null;
  const proofs = side === undefined || wrongEdge || !proving ? [] : testPoints(m, c, side);
  // One comparison is enough to read the formula or the demonstration from; a check shows three.
  const shown = formal ? proofs.slice(1, 2) : guided ? proofs.slice(-1) : proofs;
  const compare = guided ? span(guide, 0.2, 0.4) : 1;
  const text = lineText(m, c);

  const label =
    side === undefined
      ? t("lineRegion.aria.predict", { line: text })
      : t(side > 0 ? "lineRegion.aria.shadedAbove" : "lineRegion.aria.shadedBelow", {
          line: text,
          edge: edge === undefined ? t("lineRegion.aria.edgeOpen") : t(edge === 1 ? "lineRegion.aria.edgeIn" : "lineRegion.aria.edgeOut"),
        });

  return (
    <Svg width={W} height={H} label={label} {...(alone ? { box: ALONE_BOX } : { box: BOX, gutter: GUTTER })}>
      <PlaneGrid s={s} />
      {side !== undefined && shade > 0 && <Region s={s} m={m} c={c} side={side} miss={wrongSide} opacity={shade} />}
      <Boundary s={s} m={m} c={c} edge={edge} miss={wrongEdge} />
      {compare > 0 &&
        shown.map((p) => (
          <g key={p.x}>
            {wrongSide ? (
              <line className="gb-march" x1={s.x(p.x)} x2={s.x(p.x)} y1={s.y(p.line)} y2={s.y(p.y)} stroke={MISS} strokeWidth={3} strokeDasharray="6 4" />
            ) : (
              <Arrow x1={s.x(p.x)} y1={s.y(p.line)} x2={s.x(p.x)} y2={s.y(lerp(p.line, p.y, compare))} color={INK} />
            )}
            <circle cx={s.x(p.x)} cy={s.y(lerp(p.line, p.y, compare))} r={6.5} fill={wrongSide ? MISS : violet} />
          </g>
        ))}
      <PlaneTicks s={s} avoid={[...pegs(m, c, "level"), ...shown]} />
      {formal &&
        shown.map((p) => (
          // Read along the gap: the point's height, the sign, the line's height at the same x.
          <g key={`f${p.x}`}>
            <Tag x={s.x(p.x) + (m > 0 ? -12 : 12)} y={s.y(p.line) + (side === 1 ? 14 : -4)} color={INK} anchor={m > 0 ? "end" : "start"} size={15}>
              {text}
            </Tag>
            <Tag x={s.x(p.x) + 12} y={s.y((p.line + p.y) / 2) + 6} color={INK} anchor="start" size={18}>
              {sign(side!, edge)}
            </Tag>
            <Tag x={s.x(p.x) + 12} y={s.y(p.y) + 6} color={emerald} anchor="start" size={15}>
              y
            </Tag>
          </g>
        ))}

      {/* Direct manipulation: tap a side to shade it (the choice boxes stay the keyboard path) */}
      {board.can("side") && (
        <rect
          aria-hidden
          x={s.x(s.xMin)}
          y={s.y(s.yMax)}
          width={s.x(s.xMax) - s.x(s.xMin)}
          height={s.y(s.yMin) - s.y(s.yMax)}
          fill="transparent"
          style={{ cursor: "pointer" }}
          // A click, not a press: a swipe that starts here scrolls the page and picks nothing
          onClick={(e) => {
            const pt = svgPoint(e.currentTarget, e.clientX, e.clientY);
            const r = s.fromY(pt.y) - (m * s.fromX(pt.x) + c);
            if (Math.abs(r) > 0.2) board.set("side", Math.sign(r));
          }}
        />
      )}
    </Svg>
  );
}

const easeInOut = (t: number) => t * t * (3 - 2 * t);

/** "<", ">", "≤" or "≥" for a shaded side and its line. */
export function sign(side: number, edge: number | undefined) {
  return side > 0 ? (edge === 1 ? "≥" : ">") : edge === 1 ? "≤" : "<";
}

/** A height written beside a mark, flipped inward near the plane's edges. */
function HeightTag({ s, x, y, color, left, gap, children }: { s: PlaneScale; x: number; y: number; color: string; left: boolean; gap: number; children: string }) {
  const toLeft = x >= s.xMax ? true : x <= s.xMin ? false : left;
  return (
    <Tag x={s.x(x) + (toLeft ? -gap : gap)} y={s.y(y) + 5} color={color} anchor={toLeft ? "end" : "start"} size={15}>
      {children}
    </Tag>
  );
}

function solve(target: Values): Values {
  return { side: target.side ?? 1, edge: target.edge ?? 0 };
}

export const lineRegion: InteractiveDefinition = {
  Board,
  axes: { px: "x", py: "y" },
  initialValues(spec, stage, target) {
    // Nothing is shaded until the learner commits to a side.
    if (stage === 3) return {};
    if (stage === 4) return solve(target);
    const v: Values = {};
    for (const c of spec.stage2Exploration.controls) v[c.variableName] = c.initial;
    return v;
  },
  predictionControls() {
    const controls: ControlDef[] = [
      {
        variableName: "side",
        label: i18n.t("learn:lineRegion.side") as string,
        min: -1,
        max: 1,
        step: 2,
        colorToken: "slate",
        choices: [1, -1],
        choiceLabels: { 1: "lineRegion.choice.above", [-1]: "lineRegion.choice.below" },
      },
      {
        variableName: "edge",
        label: i18n.t("learn:lineRegion.edge") as string,
        min: 0,
        max: 1,
        step: 1,
        colorToken: "slate",
        choices: [0, 1],
        choiceLabels: { 0: "lineRegion.choice.lineOut", 1: "lineRegion.choice.lineIn" },
      },
    ];
    return controls;
  },
  solve,
  evaluate(values, target): Verdict {
    const goal = solve(target);
    const side = values.side ?? 0;
    const edge = values.edge ?? -1;
    if (side !== goal.side) {
      // On a rising line the side above is also the side to the left, so shading the wrong one is what
      // "less is left, more is right" gives. On a falling line that habit happens to be right.
      const leftRight = (target.m ?? 1) > 0;
      return leftRight ? { correct: false, delta: side - goal.side!, kind: "leftRight" } : { correct: false, delta: side - goal.side! };
    }
    if (edge !== goal.edge) return { correct: false, delta: edge - goal.edge!, kind: edge === 1 ? "edgeIn" : "edgeOut" };
    return { correct: true, delta: 0 };
  },
  formatDelta(v) {
    return signed(v.delta);
  },
};
