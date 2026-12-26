import type { ModuleSpec, ModuleStage } from "@versado/core";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { bandColor, INK, isQuantity, MUTE, PEG, SEAM } from "../bands";

/**
 * Shared SVG building blocks for interactive boards: a peg lattice
 * (the geoboard ground) and a labelled coordinate plane.
 */

/** What the spoken layer (`spoken.tsx`) hands the picture: its name, its task text and whether it holds controls. */
export interface BoardSpeech {
  /** Overrides the board's own label at the prediction gate: the moves on offer and their values. */
  label?: string;
  describedBy?: string;
  /** The picture holds live controls. An `img` hides its children from assistive tech, a `group` does not. */
  operable: boolean;
}

export const BoardSpeechContext = createContext<BoardSpeech>({ operable: false });

/** The smallest a board label may print on screen, in CSS pixels, however narrow the board is drawn. */
export const MIN_LABEL_PX = 10;

/** The board as drawn: the font size, in board units, that prints `MIN_LABEL_PX`, and where its left edge is. */
const Drawn = createContext({ smallest: 0, left: 0 });

/** A label's font size in board units: the one it was drawn for, or larger where that would be too small to read. */
export const useLabelSize = (size: number) => Math.max(size, useContext(Drawn).smallest);

/** The same for a label that ends at `end`: it never grows so much that the board's left edge cuts it. */
export function useLabelSizeBefore(end: number, text: string, size: number) {
  const { smallest, left } = useContext(Drawn);
  return roomySize(Math.max(size, smallest), size, end - left, text);
}

/** `wanted`, or the largest size that fits `room`, but never below the size the board was drawn for. */
export function roomySize(wanted: number, drawnFor: number, room: number, text: string): number {
  return Math.max(drawnFor, Math.min(wanted, room / (text.length * 0.56)));
}

/**
 * What a board is called before the spoken layer names it: the words of the scene on screen. Never the
 * lesson's goal, which holds the terms the learner only meets at formalization.
 */
export function sceneLabel(spec: ModuleSpec, stage: ModuleStage): string {
  return stage === 1
    ? spec.stage1Anchoring.caption
    : stage === 2
      ? spec.stage2Exploration.prompt
      : stage === 3
        ? spec.stage3Prediction.challengePrompt
        : spec.stage4Formalization.caption;
}

export function Svg({
  width,
  height,
  label,
  children,
  box,
  anchoring = false,
  gutter,
}: {
  width: number;
  height: number;
  label: string;
  children: ReactNode;
  /** Optional crop: fit the visible figure instead of the whole lattice. */
  box?: { x: number; y: number; w: number; h: number };
  /** Stage-1 anchoring: zero numbers or notation on the board (bible §2, Stage 1). */
  anchoring?: boolean;
  /** Extra room left of / below the board for axis rails, outside the board's own coordinates. */
  gutter?: { left?: number; bottom?: number };
}) {
  const left = gutter?.left ?? 0;
  const bottom = gutter?.bottom ?? 0;
  const vb = box ?? { x: 0, y: 0, w: width, h: height };
  const speech = useContext(BoardSpeechContext);
  const units = vb.w + left;
  const frame = useRef<SVGSVGElement>(null);
  const [smallest, setSmallest] = useState(0);
  const edge = vb.x - left;
  const drawn = useMemo(() => ({ smallest, left: edge }), [smallest, edge]);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const { width: drawn } = el.getBoundingClientRect();
      // Tenths of a unit: a sub-pixel change of width does not draw the board again.
      if (drawn > 0) setSmallest(Math.ceil(((MIN_LABEL_PX * units) / drawn) * 10) / 10);
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, [units]);
  return (
    <svg
      ref={frame}
      viewBox={`${vb.x - left} ${vb.y} ${vb.w + left} ${vb.h + bottom}`}
      // No `touch-none` here: a swipe on an empty part scrolls the page. Rails and handles hold the finger (`holdsTouch`).
      className={`block h-auto w-full select-none${anchoring ? " gb-anchoring" : ""}`}
      role={speech.operable ? "group" : "img"}
      aria-label={speech.label || label}
      aria-describedby={speech.describedBy}
      style={{ fontFamily: "var(--font-sans)", fontVariantNumeric: "tabular-nums" }}
    >
      <Drawn.Provider value={drawn}>{children}</Drawn.Provider>
    </svg>
  );
}

/** Pegs at every integer lattice point of a rectangular region. */
export function Lattice({
  cols,
  rows,
  unit,
  ox = 0,
  oy = 0,
  r = 1.8,
}: {
  cols: number;
  rows: number;
  unit: number;
  ox?: number;
  oy?: number;
  r?: number;
}) {
  const pegs = useMemo(() => {
    const out: { x: number; y: number }[] = [];
    for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) out.push({ x: ox + i * unit, y: oy + j * unit });
    return out;
  }, [cols, rows, unit, ox, oy]);
  return (
    <g aria-hidden>
      {pegs.map((p) => (
        <circle key={`${p.x}:${p.y}`} cx={p.x} cy={p.y} r={r} fill={PEG} />
      ))}
    </g>
  );
}

export interface PlaneScale {
  x: (v: number) => number;
  y: (v: number) => number;
  /** Inverse of x / y: a board (viewBox) coordinate back to a plane value, for dragging. */
  fromX: (px: number) => number;
  fromY: (py: number) => number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  xUnit: number;
  yUnit: number;
}

export function usePlane(opts: {
  width: number;
  height: number;
  pad: number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}): PlaneScale {
  const { width, height, pad, xMin, xMax, yMin, yMax } = opts;
  return useMemo(() => {
    const xUnit = (width - pad * 2) / (xMax - xMin);
    const yUnit = (height - pad * 2) / (yMax - yMin);
    return {
      x: (v: number) => pad + (v - xMin) * xUnit,
      y: (v: number) => height - pad - (v - yMin) * yUnit,
      fromX: (px: number) => xMin + (px - pad) / xUnit,
      fromY: (py: number) => yMin + (height - pad - py) / yUnit,
      xMin,
      xMax,
      yMin,
      yMax,
      xUnit,
      yUnit,
    };
  }, [width, height, pad, xMin, xMax, yMin, yMax]);
}

/** Tick labels sit off their peg and knock out whatever is drawn behind them. */
const KNOCKOUT = {
  paintOrder: "stroke",
  stroke: "var(--color-gb-ground)",
  strokeWidth: 3,
  strokeLinejoin: "round",
} as const;

const TICK_SIZE = 11;

/** Tick labels: render LAST so they sit above plotted marks, knocked out from them. */
export function PlaneTicks({
  s,
  yStep = 1,
  avoid = [],
  clear = [],
}: {
  s: PlaneScale;
  yStep?: number;
  /** Plane points carrying marks (targets, start dots): tick labels next to them step aside. */
  avoid?: { x: number; y: number }[];
  /** Labels already placed: an axis number under one of them steps aside, so two numbers never mix. */
  clear?: Box[];
}) {
  const size = useLabelSize(TICK_SIZE);
  // Larger numbers keep their top where it was, clear of the axis.
  const row = 15 + (size - TICK_SIZE) * 0.8;
  const covered = (v: number, x: number, y: number, anchor: Spot["anchor"]) =>
    clear.some((box) => overlap(box, pad(labelBox(String(v), { x, y, anchor }, size), 3)) > 0);
  const near = (px: number, py: number) => avoid.some((a) => Math.hypot(s.x(a.x) - px, s.y(a.y) - py) < 16);
  const xs: number[] = [];
  // On a tight plane the "-1" label (left-aligned after its peg) runs into the origin "0" (right-aligned
  // before the axis) and the pair reads as "-10". Rough tabular widths are enough to tell.
  const digit = size * 0.59;
  const intoOrigin = (v: number) => v < 0 && s.x(v) + 5 + String(v).length * digit > s.x(0) - 7 - digit - 2;
  for (let v = Math.ceil(s.xMin); v <= s.xMax; v++) if (v !== 0 && !intoOrigin(v) && !near(s.x(v) + 9, s.y(0) + 11) && !covered(v, s.x(v) + 5, s.y(0) + row, "start")) xs.push(v);
  const ys: number[] = [];
  // On a squat plane a y label just below the axis lands on the x-label row (baseline y0 + 15).
  const onXRow = (v: number) => Math.abs(s.y(v) - 5 - (s.y(0) + row)) < size + 1;
  for (let v = Math.ceil(s.yMin); v <= s.yMax; v++)
    if (v !== 0 && v % yStep === 0 && !onXRow(v) && !near(s.x(0) - 11, s.y(v) - 9) && !covered(v, s.x(0) - 7, s.y(v) - 5, "end")) ys.push(v);
  const x0 = s.x(0);
  const y0 = s.y(0);
  return (
    <g aria-hidden>
      {xs.map((v) => (
        <text key={`x${v}`} x={s.x(v) + 5} y={y0 + row} fontSize={size} fill={MUTE} textAnchor="start" {...KNOCKOUT}>
          {v}
        </text>
      ))}
      {ys.map((v) => (
        <text key={`y${v}`} x={x0 - 7} y={s.y(v) - 5} fontSize={size} fill={MUTE} textAnchor="end" {...KNOCKOUT}>
          {v}
        </text>
      ))}
      {!covered(0, x0 - 7, y0 + row, "end") && (
        <text x={x0 - 7} y={y0 + row} fontSize={size} fill={MUTE} textAnchor="end" {...KNOCKOUT}>
          0
        </text>
      )}
    </g>
  );
}

/**
 * Keeps a label's baseline out of the x-axis tick-label row (drawn at y0 + 15), moving it just
 * above the axis or just below the row so it never prints on top of the numbers.
 */
export function clearOfXTicks(s: PlaneScale, y: number, down: boolean): number {
  const y0 = s.y(0);
  if (y <= y0 + 3 || y >= y0 + 30) return y;
  return down ? y0 + 32 : y0 - 6;
}

/** Pegs and axes only; pair with <PlaneTicks /> drawn after the marks. */
export function PlaneGrid({ s }: { s: PlaneScale; yStep?: number }) {
  const xs: number[] = [];
  for (let v = Math.ceil(s.xMin); v <= s.xMax; v++) xs.push(v);
  const ys: number[] = [];
  for (let v = Math.ceil(s.yMin); v <= s.yMax; v++) ys.push(v);
  const x0 = s.x(0);
  const y0 = s.y(0);
  return (
    <g aria-hidden>
      {xs.map((xv) =>
        ys.map((yv) => <circle key={`${xv}:${yv}`} cx={s.x(xv)} cy={s.y(yv)} r={1.6} fill={PEG} />)
      )}
      <line x1={s.x(s.xMin)} x2={s.x(s.xMax)} y1={y0} y2={y0} stroke={SEAM} strokeWidth={1.5} />
      <line x1={x0} x2={x0} y1={s.y(s.yMin)} y2={s.y(s.yMax)} stroke={SEAM} strokeWidth={1.5} />
    </g>
  );
}

/** A rectangle in board units, used to keep labels off strokes, marks and each other. */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Where a label may sit: its text anchor point, as `Tag` takes it. */
export interface Spot {
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
}

function overlap(a: Box, b: Box): number {
  return Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
}

const pad = (b: Box, by: number): Box => ({ x0: b.x0 - by, x1: b.x1 + by, y0: b.y0, y1: b.y1 });

/** The room a label takes. A quantity is 0.6em wide per letter (JetBrains Mono), words about 0.56em. */
export function labelBox(text: string, { x, y, anchor }: Spot, size: number): Box {
  const w = text.length * size * (isQuantity(text) ? 0.6 : 0.56);
  const x0 = anchor === "start" ? x : anchor === "end" ? x - w : x - w / 2;
  return { x0, x1: x0 + w, y0: y - size * 0.8, y1: y + size * 0.2 };
}

/** The room a stroke takes, as small boxes along it. */
export function strokeBoxes(x1: number, y1: number, x2: number, y2: number, half = 4): Box[] {
  const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 6));
  return Array.from({ length: n + 1 }, (_, i) => {
    const x = lerp(x1, x2, i / n);
    const y = lerp(y1, y2, i / n);
    return { x0: x - half, x1: x + half, y0: y - half, y1: y + half };
  });
}

/** The room a round mark takes (a dot, a ring, a handle). */
export const markBox = (x: number, y: number, r: number): Box => ({ x0: x - r, x1: x + r, y0: y - r, y1: y + r });

/** The row of numbers under the x axis: a board value printed there would read as one of them. */
export const tickRow = (s: PlaneScale): Box => ({ x0: s.x(s.xMin), x1: s.x(s.xMax), y0: s.y(0) + 6, y1: s.y(0) + 16 });

/** Spots around a mark, the one facing (ux, uy) in board pixels first, then turning away from it. */
export function spotsAround(x: number, y: number, r: number, ux: number, uy: number, size: number): Spot[] {
  const toward = Math.atan2(uy, ux);
  return [0, 1, -1, 2, -2, 3, -3, 4].map((turn) => {
    const a = toward + (turn * Math.PI) / 4;
    const cx = Math.cos(a);
    return {
      x: x + cx * r,
      y: y + Math.sin(a) * r + size * (0.3 + 0.45 * Math.sin(a)),
      anchor: cx > 0.3 ? "start" : cx < -0.3 ? "end" : "middle",
    };
  });
}

/** Spots beside a stroke, from its middle outwards, on the side `left` of its direction first. */
export function spotsBeside(x1: number, y1: number, x2: number, y2: number, size: number, left = true, near = 9): Spot[] {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const side = left ? 1 : -1;
  const spots: Spot[] = [];
  // Close to the stroke first; the far pass steps over the row of axis numbers.
  for (const [t, gap] of [near, near + 18].flatMap((g) => [0.5, 0.35, 0.65, 0.2, 0.8].map((at) => [at, g] as const))) {
    for (const dir of [side, -side]) {
      const nx = ((y2 - y1) / len) * dir;
      const ny = (-(x2 - x1) / len) * dir;
      spots.push({
        x: lerp(x1, x2, t) + nx * gap,
        y: lerp(y1, y2, t) + ny * gap + size * (0.3 + 0.45 * ny),
        anchor: nx > 0.3 ? "start" : nx < -0.3 ? "end" : "middle",
      });
    }
  }
  return spots;
}

/**
 * Places labels one by one: each takes its first spot that is inside the frame and clear of `taken`,
 * or the least crowded one. Placed labels join `taken`; pass `labels` to `PlaneTicks` as `clear`.
 */
export function labelPlacer(frame: Box, taken: Box[]) {
  const labels: Box[] = [];
  const place = (text: string, spots: Spot[], size: number): Spot => {
    let best = spots[0]!;
    let least = Infinity;
    for (const spot of spots) {
      const box = labelBox(text, spot, size);
      const outside = (box.x1 - box.x0) * (box.y1 - box.y0) - overlap(box, frame);
      const cost = outside * 10 + [...taken, ...labels].reduce((sum, other) => sum + overlap(box, other), 0);
      if (cost < least - 0.5) [best, least] = [spot, cost];
      if (cost < 0.5) break;
    }
    labels.push(labelBox(text, best, size));
    return best;
  };
  return { place, labels };
}

/** The text of a label's children: strings and numbers, side by side. */
const plain = (node: ReactNode): string => (Array.isArray(node) ? node.map(plain).join("") : typeof node === "string" || typeof node === "number" ? String(node) : "");

/** A small label chip anchored to a point on the board (spatial contiguity). Quantities in mono, words in Figtree. */
export function Tag({
  x,
  y,
  children,
  color = INK,
  anchor = "middle",
  size = 13,
  weight = 700,
  k = 1,
}: {
  x: number;
  y: number;
  children: ReactNode;
  color?: string;
  anchor?: "start" | "middle" | "end";
  size?: number;
  weight?: number;
  /** Scale factor when the board is cropped, so labels keep their on-screen size. */
  k?: number;
}) {
  const drawn = useLabelSize(size * k);
  // The spoken layer carries these numbers in full sentences; loose fragments would only be noise.
  return (
    <text
      aria-hidden
      x={x}
      y={y}
      fontFamily={isQuantity(plain(children)) ? "var(--font-mono)" : undefined}
      fontSize={drawn}
      fontWeight={weight}
      fill={color}
      textAnchor={anchor}
      paintOrder="stroke"
      stroke="var(--color-gb-ground)"
      strokeWidth={4 * k}
      strokeLinejoin="round"
    >
      {children}
    </text>
  );
}

/**
 * What a formula's x and y measure, read off one point of the graph: steps along the floor (slate),
 * then the height up to the line or curve (blue). The caller places the two labels.
 */
export function Reading({ s, x, y }: { s: PlaneScale; x: number; y: number }) {
  const blue = bandColor("blue");
  return (
    <g>
      <line x1={s.x(0)} y1={s.y(0)} x2={s.x(x)} y2={s.y(0)} stroke={bandColor("slate")} strokeWidth={4} strokeLinecap="round" />
      <line x1={s.x(x)} y1={s.y(0)} x2={s.x(x)} y2={s.y(y)} stroke={blue} strokeWidth={3} strokeDasharray="4 5" strokeLinecap="round" />
      <circle cx={s.x(x)} cy={s.y(y)} r={5} fill={blue} />
    </g>
  );
}

/** The point to read x and y from: a target off the axes if there is one, else the rightmost peg that shows both. */
export function readingPoint(s: PlaneScale, f: (x: number) => number, targets: { x: number; y: number }[]) {
  const clear = (x: number) => Math.abs(x) >= 2 && Math.abs(f(x)) >= 1 && f(x) <= s.yMax && f(x) >= s.yMin;
  const named = targets.find((p) => clear(p.x));
  if (named) return { x: named.x, y: f(named.x) };
  for (let x = Math.floor(s.xMax); x >= s.xMin; x--) if (clear(x)) return { x, y: f(x) };
  return null;
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Fast start, soft stop, never past the end: a shape or number on its way must not show a value it does not have. */
const easeOut = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));

/** Whether a finger or mouse holds one of the board's controls right now. */
const held = () =>
  typeof document !== "undefined" &&
  document.querySelector(".gb-rail[data-active], .gb-handle[data-active], .gb-range:active") !== null;

/**
 * Move numeric values to their target in ≤240ms, stopping exactly on it. Returns the displayed values.
 * Under reduced motion, when disabled, or while a control is held, they are the target itself: the board
 * keeps up with the finger. New input replaces a move in progress.
 */
export function useSettle(target: number[], animated = true, ms = 240): number[] {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  const raf = useRef(0);
  const enabled = animated && !held();
  /** Whether `shown` belongs to a running or finished move (false after a disabled stretch). */
  const live = useRef(false);
  const key = target.join("|");
  const reduced = prefersReducedMotion();

  useEffect(() => {
    cancelAnimationFrame(raf.current);
    if (!enabled || reduced) {
      // Nothing to animate: the caller gets `target` directly. Only remember it as the next move's
      // origin; setting state here on every animation frame (anchoring, guided demos) would make
      // React chain effect-driven renders until it warns about update depth.
      from.current = target;
      live.current = false;
      return;
    }
    const start = performance.now();
    const origin = from.current;
    const loop = (now: number) => {
      // A frame is stamped when it began, which can be just before `start`: without the floor it moves backwards.
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      const k = easeOut(t);
      const next = target.map((v, i) => (origin[i] ?? v) + (v - (origin[i] ?? v)) * k);
      from.current = next;
      live.current = true;
      setShown(next);
      if (t < 1) raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [key, enabled, reduced, ms]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!enabled || reduced) return target;
  // Until the first frame lands, hold the last value shown rather than a stale state.
  return live.current ? shown : from.current;
}

/** Clip a line y = m·x + b to the plane's visible box. */
export function lineEnds(s: PlaneScale, m: number, b: number) {
  const pts: { x: number; y: number }[] = [];
  const push = (x: number, y: number) => {
    if (x >= s.xMin - 1e-9 && x <= s.xMax + 1e-9 && y >= s.yMin - 1e-9 && y <= s.yMax + 1e-9) pts.push({ x, y });
  };
  push(s.xMin, m * s.xMin + b);
  push(s.xMax, m * s.xMax + b);
  if (m !== 0) {
    push((s.yMin - b) / m, s.yMin);
    push((s.yMax - b) / m, s.yMax);
  }
  pts.sort((p, q) => p.x - q.x);
  if (pts.length < 2) return null;
  return { x1: s.x(pts[0]!.x), y1: s.y(pts[0]!.y), x2: s.x(pts[pts.length - 1]!.x), y2: s.y(pts[pts.length - 1]!.y) };
}

/** Arrowhead at the right end of the line: the direction of travel, up or down. */
export function DirectionArrow({ s, m, c, color }: { s: PlaneScale; m: number; c: number; color: string }) {
  const ends = lineEnds(s, m, c);
  if (!ends) return null;
  const angle = Math.atan2(ends.y2 - ends.y1, ends.x2 - ends.x1);
  const len = 13;
  const spread = 0.45;
  const p = (a: number) => `${ends.x2 - len * Math.cos(a)},${ends.y2 - len * Math.sin(a)}`;
  return <polygon points={`${ends.x2},${ends.y2} ${p(angle - spread)} ${p(angle + spread)}`} fill={color} />;
}

/**
 * A straight arrow between two board points: a vector drawn as a move. The head sits on the tip;
 * a zero-length move collapses to a dot so "no move" still reads as a place.
 */
export function Arrow({
  x1,
  y1,
  x2,
  y2,
  color,
  width = 4,
  head = 13,
  opacity,
  dashed = false,
  className,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width?: number;
  head?: number;
  opacity?: number;
  dashed?: boolean;
  className?: string;
}) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1e-6) return <circle cx={x1} cy={y1} r={width + 1.5} fill={color} opacity={opacity} className={className} />;
  const h = Math.min(head, len * 0.6);
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  // The shaft stops at the head's base so a thick stroke never pokes through the point.
  const bx = x2 - ux * h * 0.8;
  const by = y2 - uy * h * 0.8;
  const angle = Math.atan2(uy, ux);
  const p = (a: number) => `${x2 - h * Math.cos(a)},${y2 - h * Math.sin(a)}`;
  return (
    <g opacity={opacity} className={className}>
      <line
        x1={x1}
        y1={y1}
        x2={bx}
        y2={by}
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeDasharray={dashed ? "6 5" : undefined}
      />
      <polygon points={`${x2},${y2} ${p(angle - 0.42)} ${p(angle + 0.42)}`} fill={color} />
    </g>
  );
}

/** Linear interpolation, for anchoring and reveal motion. */
export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

/** Progress of a sub-span [from, to] of a 0→1 timeline, clamped to 0→1. */
export function span(t: number, from: number, to: number) {
  return Math.min(1, Math.max(0, (t - from) / (to - from)));
}
