import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { bandColor, bandFill, INK, MISS, MUTE, PANEL, SEAM, type BandToken } from "../bands";
import { usePrefersReducedMotion } from "@/lib/motion";
import { isBlank, spans, type Span, type Stmt } from "./program";
import { holdsTouch, svgPoint } from "./rail";

/**
 * Shared parts of the programming boards: the code panel (Python lines in JetBrains Mono, each
 * token coloured like the board element it drives, with the ink line pointer), value tokens that fly
 * into named boxes, the output tray, and scrubbable literals (drag a number in the code to change it).
 */

export const MONO = "var(--font-mono)";
/** JetBrains Mono advances 0.6em per character. */
export const CHAR_W = 0.6;

export interface CodeLayout {
  x: number;
  top: number;
  lineH: number;
  size: number;
}

export const lineCenter = (l: CodeLayout, i: number) => l.top + i * l.lineH + l.lineH / 2;
/** Pointer position for step s: 0 sits above line 1, s ≥ 1 is level with line s (the line that just ran). */
export const pointerY = (l: CodeLayout, step: number) => (step <= 0 ? l.top - 8 : lineCenter(l, step - 1));
export const colX = (l: CodeLayout, col: number) => l.x + col * l.size * CHAR_W;

export interface Scrubber {
  /** Control name if this literal is editable right now. */
  slot: (line: number, span: Span) => string | undefined;
  can: (name: string) => boolean;
  set: (name: string, raw: number) => void;
  value: (name: string) => number;
  color: (name: string) => BandToken;
}

/** A blank in the code, filled with a piece from the tray (`ControlDef.piece`). */
export interface Slot {
  name: string;
  filled: boolean;
  band: BandToken;
  /** Takes the piece out again; absent when the blank cannot be changed now. */
  clear?: () => void;
}

/** Width of a value's blank: a digit alone would be too small to aim for. */
const SLOT_W = 34;

function SlotShape({ slot, x, y, width, height, line }: { slot: Slot; x: number; y: number; width: number; height: number; line: boolean }) {
  const color = bandColor(slot.band);
  return (
    <rect
      className="gb-slot"
      data-slot={slot.clear ? slot.name : undefined}
      aria-hidden
      x={x}
      y={y - height / 2}
      width={width}
      height={height}
      rx={line ? 4 : 7}
      fill={slot.filled ? `color-mix(in srgb, ${color} ${line ? 8 : 22}%, ${PANEL})` : PANEL}
      stroke={slot.filled ? color : MUTE}
      strokeWidth={1.75}
      strokeDasharray={slot.filled ? undefined : "4 4"}
      style={{ cursor: slot.filled && slot.clear ? "pointer" : undefined }}
      onClick={slot.filled ? slot.clear : undefined}
    />
  );
}

export function CodePanel({
  prog,
  layout,
  colorOf,
  litColor,
  pointer,
  diverge,
  scrub,
  slotOf,
  dim = false,
}: {
  prog: Stmt[];
  layout: CodeLayout;
  /** Band of a name (its box's colour). */
  colorOf: (name: string) => BandToken;
  /** The band of a line's number when it is not a plain value (amber), e.g. an added amount. */
  litColor?: (line: number) => BandToken | undefined;
  /** Line pointer step (0..prog.length), or null for no pointer. */
  pointer: number | null;
  /** Line index where the learner's model and the program part ways (dashed outline). */
  diverge?: number | null;
  scrub?: Scrubber;
  /** The blank on a line, if it has one: its number, or the whole line when the line itself is a piece. */
  slotOf?: (line: number) => { slot: Slot; whole: boolean } | undefined;
  /** Lines not run yet are drawn quieter (the pointer has not reached them). */
  dim?: boolean;
}) {
  const { x, size, lineH } = layout;
  const width = Math.max(...prog.map((s) => spans(s).reduce((n, p) => n + p.text.length, 0))) * size * CHAR_W;
  return (
    <g>
      {pointer !== null && pointer > 0 && (
        <rect
          className="gb-snap"
          x={x - 6}
          y={pointerY(layout, pointer) - lineH / 2 + 2}
          width={width + 12}
          height={lineH - 4}
          rx={4}
          fill={bandFill("ink", 18)}
        />
      )}
      {diverge !== null && diverge !== undefined && (
        <rect
          x={x - 6}
          y={lineCenter(layout, diverge) - lineH / 2 + 1}
          width={width + 12}
          height={lineH - 2}
          rx={4}
          fill="none"
          stroke={MISS}
          strokeWidth={2}
          strokeDasharray="6 4"
          className="gb-march"
        />
      )}
      {prog.map((s, i) => {
        const y = lineCenter(layout, i) + size * 0.36;
        const quiet = dim && pointer !== null && i >= pointer;
        const gap = slotOf?.(i);
        const whole = gap?.whole ? (
          <SlotShape slot={gap.slot} line x={x - 5} y={lineCenter(layout, i)} width={Math.max(width, 9 * size * CHAR_W) + 10} height={lineH - 4} />
        ) : null;
        if (isBlank(s) && whole) return <g key={i}>{whole}</g>;
        if (isBlank(s))
          return (
            <rect key={i} x={x - 4} y={lineCenter(layout, i) - lineH / 2 + 4} width={Math.max(width, 9 * size * CHAR_W) + 8} height={lineH - 8} rx={4} fill="none" stroke={SEAM} strokeWidth={1.5} strokeDasharray="4 4" />
          );
        return (
          <g key={i} opacity={quiet ? 0.55 : 1}>
            {whole}
            {gap && !gap.whole && (
              <SlotShape slot={gap.slot} line={false} x={colX(layout, litCol(s)) - 5} y={lineCenter(layout, i)} width={SLOT_W} height={lineH - 4} />
            )}
            <text pointerEvents="none" aria-hidden x={x} y={y} fontFamily={MONO} fontSize={size} fontWeight={500} fill={INK} xmlSpace="preserve">
              {spans(s).filter((p) => p.kind !== "lit" || !gap || gap.whole || gap.slot.filled).map((p, j) => (
                <tspan key={j} fill={spanColor(p, colorOf, litColor?.(i))} fontWeight={p.kind === "op" ? 500 : 700}>
                  {p.text}
                </tspan>
              ))}
            </text>
            {scrub &&
              spans(s).map((p, j) => {
                const name = scrub.slot(i, p);
                if (!name) return null;
                return (
                  <ScrubLiteral
                    key={j}
                    x={colX(layout, p.col)}
                    y={lineCenter(layout, i)}
                    width={p.text.length * size * CHAR_W}
                    height={lineH - 6}
                    color={scrub.color(name)}
                    active={scrub.can(name)}
                    onScrub={(delta, start) => scrub.set(name, start + delta)}
                    start={() => scrub.value(name)}
                  />
                );
              })}
          </g>
        );
      })}
      {pointer !== null && (
        <circle className="gb-snap" cx={x - 14} cy={pointerY(layout, pointer)} r={5} fill={INK} />
      )}
    </g>
  );
}

/** Where a line's number starts. */
const litCol = (s: Stmt) => spans(s).find((p) => p.kind === "lit")?.col ?? 0;

function spanColor(p: Span, colorOf: (name: string) => BandToken, lit: BandToken = "amber"): string {
  if (p.kind === "name") return bandColor(colorOf(p.text));
  if (p.kind === "lit") return bandColor(lit);
  if (p.kind === "word") return INK;
  return MUTE;
}

/**
 * A number in the code you can drag sideways to change (16 board units per step). It is the in-plane
 * handle for that control; the band slider under the board stays the keyboard path.
 */
function ScrubLiteral({
  x,
  y,
  width,
  height,
  color,
  active,
  onScrub,
  start,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  color: BandToken;
  active: boolean;
  onScrub: (delta: number, startValue: number) => void;
  start: () => number;
}) {
  const origin = useRef<{ x: number; v: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const pad = 6;
  const move = (e: PointerEvent<SVGGElement>) => {
    if (!origin.current) return;
    const pt = svgPoint(e.currentTarget, e.clientX, e.clientY);
    onScrub(Math.round((pt.x - origin.current.x) / 16), origin.current.v);
  };
  return (
    <g
      key={active ? "drag" : "still"}
      ref={active ? holdsTouch : undefined}
      aria-hidden
      className={active ? "gb-handle" : undefined}
      data-active={dragging || undefined}
      style={{ cursor: active ? "ew-resize" : "default" }}
      onPointerDown={(e) => {
        if (!active) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        origin.current = { x: svgPoint(e.currentTarget, e.clientX, e.clientY).x, v: start() };
        setDragging(true);
      }}
      onPointerMove={move}
      onPointerUp={() => {
        origin.current = null;
        setDragging(false);
      }}
      onPointerCancel={() => {
        origin.current = null;
        setDragging(false);
      }}
    >
      <rect x={x - pad} y={y - height / 2} width={width + pad * 2} height={height} fill="transparent" />
      {active && (
        <line
          x1={x - 2}
          x2={x + width + 2}
          y1={y + height / 2 - 2}
          y2={y + height / 2 - 2}
          stroke={bandColor(color)}
          strokeWidth={dragging ? 3 : 2}
          strokeDasharray={dragging ? undefined : "3 3"}
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

/** A value token: a rounded amber chip (number). Optionally flies in from another point. */
export function Token({
  x,
  y,
  value,
  band = "amber",
  from,
  departing = false,
  ghost = false,
}: {
  x: number;
  y: number;
  value: ReactNode;
  band?: BandToken;
  /** Where it flies in from (board coordinates); it then settles into place. */
  from?: { x: number; y: number };
  /** Overwritten: drops out through the box's floor and fades. */
  departing?: boolean;
  /** The learner's wrong model: dashed outline, no fill. */
  ghost?: boolean;
}) {
  const w = 38;
  const h = 28;
  const color = ghost ? MISS : bandColor(band);
  const style = from ? { ["--dx" as string]: from.x - x, ["--dy" as string]: from.y - y } : undefined;
  return (
    <g className={departing ? "gb-depart" : from ? "gb-arrive" : undefined} style={style}>
      <rect
        x={x - w / 2}
        y={y - h / 2}
        width={w}
        height={h}
        rx={7}
        fill={ghost ? "none" : `color-mix(in srgb, ${color} 22%, ${PANEL})`}
        stroke={color}
        strokeWidth={2.25}
        strokeDasharray={ghost ? "5 4" : undefined}
      />
      <text aria-hidden x={x} y={y + 5.5} textAnchor="middle" fontFamily={MONO} fontSize={15} fontWeight={700} fill={ghost ? color : INK}>
        {value}
      </text>
    </g>
  );
}

/** A named box: an open-topped tray with its name on a tag at the lip. */
export function NameBox({
  cx,
  top,
  name,
  band,
  w = 70,
  h = 50,
  pulse = 0,
  children,
}: {
  cx: number;
  top: number;
  name: string;
  band: BandToken;
  w?: number;
  h?: number;
  pulse?: number;
  children?: ReactNode;
}) {
  const color = bandColor(band);
  const l = cx - w / 2;
  const r = cx + w / 2;
  const b = top + h;
  return (
    <g>
      <rect x={l} y={top} width={w} height={h} rx={5} fill={bandFill(band, 8)} />
      <path
        key={pulse}
        className={pulse ? "gb-pulse" : undefined}
        d={`M ${l} ${top} V ${b - 5} Q ${l} ${b} ${l + 5} ${b} H ${r - 5} Q ${r} ${b} ${r} ${b - 5} V ${top}`}
        fill="none"
        stroke={color}
        strokeWidth={3}
        strokeLinecap="round"
      />
      {name && (
      <g>
        <rect x={l - 4} y={top - 11} width={name.length * 9 + 14} height={20} rx={4} fill={PANEL} stroke={color} strokeWidth={1.5} />
        <text aria-hidden x={l + 3} y={top + 4} fontFamily={MONO} fontSize={14} fontWeight={700} fill={color}>
          {name}
        </text>
      </g>
      )}
      {children}
    </g>
  );
}

/** The output tray under the code: what print shows, or a question mark before it runs. */
export function OutputTray({
  x,
  y,
  width,
  label,
  children,
}: {
  x: number;
  y: number;
  width: number;
  label: string;
  children?: ReactNode;
}) {
  return (
    <g>
      <rect x={x - 6} y={y} width={width + 12} height={42} rx={5} fill={PANEL} stroke={SEAM} strokeWidth={1} />
      <text aria-hidden x={x} y={y + 25} fontSize={13} fontWeight={600} fill={MUTE}>
        {label}
      </text>
      {children}
    </g>
  );
}

/** 0 → 1 over `ms` once `active` turns on (instant under reduced motion); restarts when `key` changes. */
export function useReveal(active: boolean, ms: number, key: unknown): number {
  const reduced = usePrefersReducedMotion();
  const [t, setT] = useState(active ? 0 : 1);
  useEffect(() => {
    if (!active) {
      setT(0);
      return;
    }
    if (reduced || ms <= 0) {
      setT(1);
      return;
    }
    setT(0);
    const start = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const next = Math.min(1, Math.max(0, (now - start) / ms));
      setT(next);
      if (next < 1) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active, ms, reduced, key]);
  return active ? t : 0;
}
