import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { bandColor, fmt, PANEL, SEAM } from "../bands";
import { useLabelSize, useLabelSizeBefore } from "./board-kit";
import type { Axis, BoardInput, ControlDef, Values } from "./types";

/**
 * Axis rails: the app-wide control pattern for anything that lives on a board axis.
 *
 * A quantity that moves an element horizontally is driven by a horizontal rail under the board;
 * one that moves it vertically, by a vertical rail beside it. The rail is drawn in the board's own
 * coordinates, so the thumb sits level with the element it moves (spatial contiguity) and a faint
 * leader joins the two. Parameters with no position on an axis (slopes, curvature, totals) stay
 * as band sliders under the board.
 *
 * Pointer → board coordinates goes through `svgPoint`, shared with future free (2-D) handles such
 * as draggable vertices and vector tips.
 */

/** Room the board reserves for its rails, in viewBox units. */
export const RAIL_GUTTER = 44;

/** Where a rail runs across its axis: centred in the gutter. */
export const RAIL_CROSS = RAIL_GUTTER / 2;

/** Map a pointer position along the rail to a control value: linear, snapped to the step, clamped. */
export function railValue(p: number, p0: number, p1: number, min: number, max: number, step: number): number {
  if (p1 === p0) return min;
  const raw = min + ((p - p0) / (p1 - p0)) * (max - min);
  const snapped = min + Math.round((raw - min) / step) * step;
  const clean = Number(snapped.toFixed(6));
  return Math.min(max, Math.max(min, clean));
}

/** Keyboard stepping for a rail (arrows, page keys, home/end), or null when the key is not ours. */
export function railKey(key: string, value: number, min: number, max: number, step: number): number | null {
  const big = Math.max(step, Math.round((max - min) / 10 / step) * step);
  const next =
    key === "ArrowUp" || key === "ArrowRight"
      ? value + step
      : key === "ArrowDown" || key === "ArrowLeft"
        ? value - step
        : key === "PageUp"
          ? value + big
          : key === "PageDown"
            ? value - big
            : key === "Home"
              ? min
              : key === "End"
                ? max
                : null;
  if (next === null) return null;
  return Math.min(max, Math.max(min, Number((min + Math.round((next - min) / step) * step).toFixed(6))));
}

/** Client (pointer) coordinates → the SVG's own viewBox coordinates. */
export function svgPoint(el: SVGGraphicsElement, clientX: number, clientY: number): { x: number; y: number } {
  const svg = el.ownerSVGElement ?? (el as unknown as SVGSVGElement);
  const ctm = svg.getScreenCTM();
  if (!ctm) return { x: clientX, y: clientY };
  const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
  return { x: pt.x, y: pt.y };
}

const keepTouch = (e: TouchEvent) => {
  const el = e.currentTarget as SVGGElement;
  if (e.cancelable && !el.matches("[data-locked]")) e.preventDefault();
};

/**
 * `ref` for anything dragged on a board: a finger put down here drags it, and the page stays still.
 * The board around it scrolls the page, and Chrome reads `touch-action` only from the whole `<svg>`,
 * never from a part of it. React listens to touches passively, so this listener is added by hand.
 */
export function holdsTouch(el: SVGGElement | null) {
  el?.addEventListener("touchstart", keepTouch, { passive: false });
}

export interface RailBinding {
  axis: Axis;
  /** Board coordinate along the axis for a value (the board's own scale). */
  at: (v: number) => number;
  /** Cross-axis position of the rail (x of a vertical rail, y of a horizontal one). */
  cross: number;
  /** Cross-axis coordinate of the element the value moves; a faint leader joins thumb and element. */
  reach?: number;
  /** What a value is called where the board prints names instead of numbers (a lettered row). */
  name?: (v: number) => string;
  /** Room the board keeps above its top edge, for the name of a rail that starts near it. */
  head?: number;
}

export function AxisRail({
  control,
  value,
  binding,
  onChange,
  locked = false,
}: {
  control: ControlDef;
  value: number;
  binding: RailBinding;
  onChange?: (v: number) => void;
  locked?: boolean;
}) {
  const [dragging, setDragging] = useState(false);
  const { axis, at, cross, reach, name = fmt, head = 0 } = binding;
  const color = bandColor(control.colorToken);
  const p0 = at(control.min);
  const p1 = at(control.max);
  const above = useLabelSize(11);
  const before = useLabelSizeBefore(Math.min(p0, p1) - 16, control.label, 11);
  const size = axis === "y" ? above : before;
  const pv = at(Math.min(control.max, Math.max(control.min, value)));
  const seg = (a: number, b: number) =>
    axis === "y" ? { x1: cross, x2: cross, y1: a, y2: b } : { x1: a, x2: b, y1: cross, y2: cross };
  const thumb = axis === "y" ? { cx: cross, cy: pv } : { cx: pv, cy: cross };
  const interactive = !locked && !!onChange;

  const update = (e: PointerEvent<SVGGElement>) => {
    const pt = svgPoint(e.currentTarget, e.clientX, e.clientY);
    const v = railValue(axis === "y" ? pt.y : pt.x, p0, p1, control.min, control.max, control.step);
    if (v !== value) onChange?.(v);
  };

  const onKeyDown = (e: KeyboardEvent<SVGGElement>) => {
    if (!interactive) return;
    delete e.currentTarget.dataset.touched;
    // On a rail with hundreds of steps, a held key travels ten at a time; a tap still moves one.
    const fine = (control.max - control.min) / control.step > 200;
    const v = railKey(e.key, value, control.min, control.max, e.repeat && fine ? control.step * 10 : control.step);
    if (v === null) return;
    e.preventDefault();
    if (v !== value) onChange?.(v);
  };

  // The name sits past the low end of a horizontal rail and above the top of a vertical one. A name
  // too wide to centre on a left-gutter rail starts at the gutter's edge, so the viewBox never clips it.
  const halfWidth = control.label.length * size * 0.31;
  const clipsLeft = axis === "y" && cross < 0 && cross - halfWidth < -RAIL_GUTTER + 2;
  // A rail that reaches the top row of pegs leaves less room above: the name stays inside the board.
  const nameY = Math.max(10 - head, Math.min(p0, p1) - 20);
  const labelPos =
    axis === "y"
      ? clipsLeft
        ? { x: -RAIL_GUTTER + 2, y: nameY, anchor: "start" as const }
        : { x: cross, y: nameY, anchor: "middle" as const }
      : { x: Math.min(p0, p1) - 16, y: cross + 4, anchor: "end" as const };

  return (
    <g
      ref={holdsTouch}
      className="gb-rail"
      data-active={dragging || undefined}
      data-locked={locked || undefined}
      role="slider"
      tabIndex={interactive ? 0 : -1}
      aria-label={control.label}
      aria-orientation={axis === "y" ? "vertical" : "horizontal"}
      aria-valuemin={control.min}
      aria-valuemax={control.max}
      aria-valuenow={value}
      aria-valuetext={name(value)}
      aria-disabled={!interactive || undefined}
      onKeyDown={onKeyDown}
      onBlur={(e) => delete e.currentTarget.dataset.touched}
      onPointerDown={(e) => {
        if (!interactive) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        // This focus came from a finger, so the grip settles on release; the keyboard takes over at the next key.
        e.currentTarget.dataset.touched = "";
        e.currentTarget.focus({ preventScroll: true });
        setDragging(true);
        update(e);
      }}
      onPointerMove={(e) => dragging && update(e)}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      style={{ ["--band" as string]: color }}
    >
      {reach !== undefined && (
        <line
          {...(axis === "y" ? { x1: cross, x2: reach, y1: pv, y2: pv } : { x1: pv, x2: pv, y1: cross, y2: reach })}
          stroke={color}
          strokeWidth={1.5}
          strokeDasharray="2 4"
          opacity={dragging ? 0.85 : 0.4}
          pointerEvents="none"
        />
      )}
      {/* Generous invisible hit area along the whole track */}
      <line {...seg(p0, p1)} stroke="transparent" strokeWidth={RAIL_GUTTER - 4} strokeLinecap="round" />
      <line {...seg(p0, p1)} stroke={SEAM} strokeWidth={4} strokeLinecap="round" pointerEvents="none" />
      <line
        {...seg(p0, pv)}
        stroke={color}
        strokeWidth={4}
        strokeLinecap="round"
        opacity={locked ? 0.45 : 1}
        pointerEvents="none"
      />
      <circle className="gb-rail-ring" {...thumb} r={16} fill="none" stroke={bandColor("blue")} strokeWidth={3} pointerEvents="none" />
      {locked ? (
        <circle {...thumb} r={7} fill={color} pointerEvents="none" />
      ) : (
        <circle className="gb-rail-thumb" {...thumb} r={11} fill={PANEL} stroke={color} strokeWidth={3} pointerEvents="none" />
      )}
      <text
        x={labelPos.x}
        y={labelPos.y}
        textAnchor={labelPos.anchor}
        fontSize={size}
        fontWeight={700}
        fill={color}
        pointerEvents="none"
      >
        {control.label}
      </text>
    </g>
  );
}

/** Snap a raw value to a control's step and range. */
export function snapTo(control: ControlDef, raw: number): number {
  const snapped = control.min + Math.round((raw - control.min) / control.step) * control.step;
  return Math.min(control.max, Math.max(control.min, Number(snapped.toFixed(6))));
}

/**
 * The board's side of direct manipulation: which variables the learner may move right now, and a
 * setter that snaps, respects locks and skips no-op updates. Handles call `set` with raw board values.
 */
export function useBoardInput(input: BoardInput | undefined, values: Values) {
  const find = (name: string) => input?.controls.find((c) => c.variableName === name);
  const can = (name: string) => !!find(name) && !input?.locked?.includes(name);
  const set = (name: string, raw: number) => {
    const c = find(name);
    if (!c || !can(name) || !Number.isFinite(raw)) return;
    const v = snapTo(c, raw);
    if (v !== values[name]) input!.onChange(name, v);
  };
  return { can, set };
}

/**
 * A draggable region on the board. Its children are the hit geometry (drawn transparent or visible);
 * every pointer position arrives in board (viewBox) coordinates. Rails remain the keyboard and
 * screen-reader path, so these regions stay out of the tab order and the accessibility tree.
 */
export function DragArea({
  onDrag,
  onStart,
  onEnd,
  cursor = "grab",
  children,
}: {
  onDrag: (pt: { x: number; y: number }) => void;
  /** Where the pointer took hold, before the first `onDrag`. */
  onStart?: (pt: { x: number; y: number }) => void;
  /** The pointer let go, or the system took the gesture away (`cancelled`). */
  onEnd?: (cancelled: boolean) => void;
  cursor?: "grab" | "ns-resize" | "ew-resize" | "move";
  children: ReactNode;
}) {
  const [dragging, setDragging] = useState(false);
  const at = (e: PointerEvent<SVGGElement>) => onDrag(svgPoint(e.currentTarget, e.clientX, e.clientY));
  const end = (cancelled: boolean) => {
    if (!dragging) return;
    setDragging(false);
    onEnd?.(cancelled);
  };
  return (
    <g
      ref={holdsTouch}
      className="gb-handle"
      data-active={dragging || undefined}
      aria-hidden
      style={{ cursor: dragging && cursor === "grab" ? "grabbing" : cursor }}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
        onStart?.(svgPoint(e.currentTarget, e.clientX, e.clientY));
        at(e);
      }}
      onPointerMove={(e) => dragging && at(e)}
      onPointerUp={() => end(false)}
      onPointerCancel={() => end(true)}
    >
      {children}
    </g>
  );
}

/** A grip on a point of the plane (a vertex, an intercept): visible ring, finger-sized hit area. */
export function PlaneHandle({
  x,
  y,
  color,
  onDrag,
  cursor = "move",
  r = 8,
  hit = 22,
}: {
  x: number;
  y: number;
  color: string;
  onDrag: (pt: { x: number; y: number }) => void;
  cursor?: "grab" | "ns-resize" | "ew-resize" | "move";
  r?: number;
  hit?: number;
}) {
  return (
    <DragArea onDrag={onDrag} cursor={cursor}>
      <circle cx={x} cy={y} r={hit} fill="transparent" />
      <circle className="gb-handle-grip" cx={x} cy={y} r={r} fill={PANEL} stroke={color} strokeWidth={3} />
    </DragArea>
  );
}

type Pt = { x: number; y: number };

/** The finger area of a tip that shares its arrow with a carrying bead: on a short arrow each keeps its own half. */
export function tipHit(dx: number, dy: number): number {
  const length = Math.hypot(dx, dy);
  return length < 1 ? 22 : Math.max(10, Math.min(22, length / 2 - 1));
}

/** Bare shaft left at an arrow's tail, so arrows that share a base do not fight over a finger there. */
const TAIL_CLEAR = 16;

/** The finger-wide strip along an arrow, with a halo that shows it can be taken. Null when the tip covers it. */
function Shaft({ from, to, color }: { from: Pt; to: Pt; color: string }) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length <= TAIL_CLEAR) return null;
  const k = TAIL_CLEAR / length;
  const line = { x1: from.x + (to.x - from.x) * k, y1: from.y + (to.y - from.y) * k, x2: to.x, y2: to.y };
  return (
    <>
      <line className="gb-arrow-halo" {...line} stroke={color} strokeWidth={16} strokeLinecap="round" pointerEvents="none" />
      <line {...line} stroke="transparent" strokeWidth={28} strokeLinecap="round" />
    </>
  );
}

/**
 * The whole body of an arrow as a grip: taking it anywhere pulls the tip along, and the arrow never jumps
 * under the pointer because the distance from the pointer to the tip is kept. With `aim` the pointer's own
 * position is passed on, for arrows that only turn. Draw it before the tips' `PlaneHandle`s, which stay on top.
 */
export function ArrowBody({
  from,
  to,
  color,
  onDrag,
  cursor = "grab",
  aim = false,
}: {
  from: Pt;
  to: Pt;
  color: string;
  onDrag: (tip: Pt) => void;
  cursor?: "grab" | "ns-resize" | "ew-resize" | "move";
  aim?: boolean;
}) {
  const hold = useRef<Pt>({ x: 0, y: 0 });
  return (
    <DragArea
      cursor={cursor}
      onStart={(pt) => (hold.current = aim ? { x: 0, y: 0 } : { x: to.x - pt.x, y: to.y - pt.y })}
      onDrag={(pt) => onDrag({ x: pt.x + hold.current.x, y: pt.y + hold.current.y })}
    >
      <Shaft from={from} to={to} color={color} />
    </DragArea>
  );
}

/**
 * Picks up a whole free arrow and sets it down elsewhere, keeping its shape: the body and a solid bead at its
 * middle (a hollow ring reshapes, a solid bead carries). No rail mirrors a carry, so the bead is a button of
 * its own: arrow keys carry one step, Enter or a tap goes to the next spot that makes sense on the board.
 */
export function ArrowCarry({
  from,
  to,
  color,
  label,
  onCarry,
  onDrop,
  onStep,
  onNext,
}: {
  from: Pt;
  to: Pt;
  color: string;
  label: string;
  /** The arrow's new tail, in board coordinates. */
  onCarry: (tail: Pt) => void;
  onDrop?: () => void;
  /** One keyboard step, in plane directions (up is +1). */
  onStep: (dx: number, dy: number) => void;
  onNext: () => void;
}) {
  const hold = useRef<Pt>({ x: 0, y: 0 });
  const taken = useRef<Pt>({ x: 0, y: 0 });
  const moved = useRef(false);
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  return (
    <g
      className="gb-carry"
      role="button"
      tabIndex={0}
      aria-label={label}
      onKeyDown={(e) => {
        const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
        if (step) onStep(step[0]!, step[1]!);
        else if (e.key === "Enter" || e.key === " ") onNext();
        else return;
        e.preventDefault();
      }}
      // Assistive tech activates a button with a click that no pointer made; a pointer's tap ends in onEnd.
      onClick={(e) => e.detail === 0 && onNext()}
    >
      <DragArea
        onStart={(pt) => {
          hold.current = { x: from.x - pt.x, y: from.y - pt.y };
          taken.current = pt;
          moved.current = false;
        }}
        onDrag={(pt) => {
          if (!moved.current && Math.hypot(pt.x - taken.current.x, pt.y - taken.current.y) < 4) return;
          moved.current = true;
          onCarry({ x: pt.x + hold.current.x, y: pt.y + hold.current.y });
        }}
        onEnd={(cancelled) => {
          if (moved.current) onDrop?.();
          else if (!cancelled) onNext();
        }}
      >
        <Shaft from={from} to={to} color={color} />
        <circle cx={mid.x} cy={mid.y} r={22} fill="transparent" />
        <circle className="gb-rail-ring" cx={mid.x} cy={mid.y} r={13} fill="none" stroke={bandColor("blue")} strokeWidth={3} pointerEvents="none" />
        <circle className="gb-handle-grip" cx={mid.x} cy={mid.y} r={6.5} fill={color} stroke={PANEL} strokeWidth={2.5} />
      </DragArea>
    </g>
  );
}

/** The closest tail to `tail` that keeps an arrow (dx, dy) on the board, on a peg. */
export function carryTo(
  plane: { xMin: number; xMax: number; yMin: number; yMax: number },
  tail: Pt,
  dx: number,
  dy: number
): Pt {
  const fit = (v: number, d: number, min: number, max: number) =>
    Math.min(max - Math.max(0, d), Math.max(min - Math.min(0, d), Math.round(v)));
  return { x: fit(tail.x, dx, plane.xMin, plane.xMax), y: fit(tail.y, dy, plane.yMin, plane.yMax) };
}

/** The same controls with their ranges cut to what fits on the board, for an arrow carried near an edge. */
export function trimInput(input: BoardInput | undefined, room: Record<string, readonly [number, number]>): BoardInput | undefined {
  return (
    input && {
      ...input,
      controls: input.controls.map((c) => {
        const r = room[c.variableName];
        return r ? { ...c, min: Math.max(c.min, r[0]), max: Math.min(c.max, r[1]) } : c;
      }),
    }
  );
}

/** Renders a rail for every bound control the board was handed; unbound ones stay under the board. */
export function Rails({
  input,
  values,
  bind,
}: {
  input?: BoardInput;
  values: Values;
  bind: Partial<Record<string, RailBinding>>;
}) {
  if (!input) return null;
  return (
    <>
      {input.controls.map((c) => {
        const binding = bind[c.variableName];
        if (!binding) return null;
        return (
          <AxisRail
            key={c.variableName}
            control={c}
            value={values[c.variableName] ?? c.min}
            binding={binding}
            onChange={(v) => input.onChange(c.variableName, v)}
            locked={input.locked?.includes(c.variableName)}
          />
        );
      })}
    </>
  );
}
