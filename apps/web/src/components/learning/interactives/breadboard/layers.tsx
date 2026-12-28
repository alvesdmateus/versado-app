/**
 * SVG layers of the workbench, all in world units: the breadboard plate, part glyphs, and what
 * Power draws (current dots, LED glow, fault marks on the parts). No interaction lives here; the
 * workbench and the gate's mini boards both compose these.
 */
import { memo } from "react";
import { LED_COLORS, MAIN_ROWS, parseHole, stripKey, type Build, type Part, type PartResult, type SimResult } from "@/lib/circuit";
import { bandColor, bandFill, GROUND, INK, MUTE, PANEL, PEG, SEAM } from "../../bands";
import { formatOhms, P, resistorBands, suppliesOf, wirePath, wireRole, type CodeName, type Geometry, type Pt } from "./geometry";
import { dialAngle, dialCentre, DIAL_LIFT, domeFrom, DOT_GAP, ledBody, pinPoints, potPoint, switchPosts, trackArc, trackUse, type FaultMark, type Flow } from "./marks";

const RED = bandColor("red");
const AMBER = bandColor("amber");
/** Moving current. */
const CURRENT = bandColor("violet");
/**
 * Yellow of a physical part (a yellow LED, the colour-code yellow band): a material colour, not a UI
 * state, so it sits outside the band palette on purpose. Pulled towards amber so it belongs to the board.
 */
const PART_YELLOW = `color-mix(in srgb, ${AMBER} 45%, #f2d64b)`;
/** + side is rose (a breadboard's red line, kept apart from the error red); − side is graphite. */
export const PLUS = bandColor("rose");
export const MINUS = INK;
const SIGNAL = bandColor("blue");
export const GLOW = bandColor("blue");

/** The still version of those styles, for elements under `on`. Flat rules: the oldest supported browsers cannot nest them. */
const still = (on: string) =>
  `${on}:is(.bb-flow, .bb-gap, .bb-buzz, .bb-smoke circle) { animation: none; }
${on}:is(.bb-glow, .bb-lever, .bb-btn .bb-btn-face) { transition: none; }`;

/** Workbench motion and focus styles, scoped by the `bb-` prefix. */
export function BenchStyles() {
  return (
    <style>{`
.bb-flow { stroke-dasharray: 0.01 ${DOT_GAP}; stroke-linecap: round; animation: bb-flow var(--bb-s, 1s) linear infinite; }
.bb-flow[data-reverse] { animation-direction: reverse; }
@keyframes bb-flow { to { stroke-dashoffset: -${DOT_GAP}; } }
.bb-gap { animation: bb-blink 1100ms ease-in-out infinite; }
@keyframes bb-blink { 50% { opacity: 0.3; } }
.bb-buzz { animation: bb-buzz 140ms linear infinite; transform-box: fill-box; transform-origin: center; }
@keyframes bb-buzz { 25% { transform: rotate(-5deg); } 75% { transform: rotate(5deg); } }
.bb-smoke circle { animation: bb-smoke 2400ms cubic-bezier(0.16, 1, 0.3, 1) infinite; transform-box: fill-box; transform-origin: center; }
.bb-smoke circle:nth-child(2) { animation-delay: 800ms; }
.bb-smoke circle:nth-child(3) { animation-delay: 1600ms; }
@keyframes bb-smoke { 0% { transform: translateY(0) scale(0.6); opacity: 0.7; } 100% { transform: translateY(-${1.4 * P}px) scale(1.5); opacity: 0; } }
.bb-glow { transition: opacity 200ms ease-out; }
.bb-lever { transition: transform 240ms cubic-bezier(0.16, 1, 0.3, 1); }
.bb-btn { cursor: pointer; outline: none; }
.bb-btn .bb-btn-face { transition: stroke 150ms ease-out; }
.bb-btn:hover .bb-btn-face { stroke: var(--color-gb-mute); }
.bb-btn:focus-visible .bb-btn-face { stroke: var(--color-band-blue); stroke-width: 2.5; }
.bb-btn[aria-disabled="true"] { cursor: default; opacity: 0.35; }
.bb-board { outline: none; }
.bb-board:focus-visible .bb-frame { stroke: var(--color-band-blue); stroke-width: 2; }
.bb-part { cursor: grab; }
.bb-part[data-locked] { cursor: default; }
@media (prefers-reduced-motion: reduce) {
${still("")}
}
${still('[data-motion="still"] ')}
`}</style>
  );
}

// ── Plate ───────────────────────────────────────────────────────────────

/** The breadboard: plate, centre channel, strip slots, rail lines and holes. Static per layout. */
export const Plate = memo(function Plate({ geo }: { geo: Geometry }) {
  const { plate, channel, layout } = geo;
  // One slot per strip: the holes the board's metal already joins, drawn as a pill behind them.
  const strips = new Map<string, Pt[]>();
  for (const h of geo.holes) {
    const key = stripKey(h);
    const list = strips.get(key) ?? [];
    list.push(geo.at(h)!);
    strips.set(key, list);
  }
  const railLine = (line: "+T" | "-T" | "+B" | "-B") => {
    const a = geo.at(`${line}1`);
    const b = geo.at(`${line}${layout.columns}`);
    if (!a || !b) return null;
    const plus = line.startsWith("+");
    // Each pair reads + above −: the + line runs above its row, the − line below its row.
    const dy = (plus ? -1 : 1) * 0.62 * P;
    return (
      <g key={line}>
        <line x1={a.x - 0.3 * P} x2={b.x + 0.3 * P} y1={a.y + dy} y2={b.y + dy} stroke={plus ? PLUS : MINUS} strokeWidth={1.5} strokeLinecap="round" opacity={plus ? 0.9 : 0.55} />
        {/* Between two holes, clear of the supply's wires, which come in at the rail's left end. */}
        <text x={geo.at(`${line}${Math.min(4, layout.columns)}`)!.x + 0.5 * P} y={a.y + 5.5} fontSize={18} fontWeight={700} textAnchor="middle" fill={plus ? PLUS : MUTE}>
          {plus ? "+" : "−"}
        </text>
      </g>
    );
  };
  return (
    <g aria-hidden>
      <rect className="bb-frame" x={plate.x} y={plate.y} width={plate.w} height={plate.h} rx={6} fill={PANEL} stroke={SEAM} strokeWidth={1} />
      <rect x={channel.x + 1} y={channel.y} width={channel.w - 2} height={channel.h} fill={GROUND} stroke={SEAM} strokeWidth={1} />
      {[...strips.values()].map((pts, i) => {
        const a = pts[0]!;
        const b = pts[pts.length - 1]!;
        return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={SEAM} strokeWidth={0.62 * P} strokeLinecap="round" opacity={0.75} />;
      })}
      {layout.rails && (["+T", "-T", "+B", "-B"] as const).map(railLine)}
      {geo.holes.map((h) => {
        const p = geo.at(h)!;
        const s = 0.32 * P;
        return <rect key={h} x={p.x - s / 2} y={p.y - s / 2} width={s} height={s} rx={1.4} fill={PEG} />;
      })}
    </g>
  );
});

/**
 * Row letters and column numbers printed in the plate's margin, as on a real breadboard. `inGap` prints the
 * numbers in the centre gap instead, where no part of a wired board covers them.
 */
export const GridNames = memo(function GridNames({ geo, inGap = false }: { geo: Geometry; inGap?: boolean }) {
  const numbersY = inGap ? (geo.at("e1")!.y + geo.at("f1")!.y) / 2 : geo.at("a1")!.y - 0.69 * P;
  const right = geo.plate.x + geo.plate.w - 0.36 * P;
  const name = (key: string, x: number, y: number) => (
    <text key={key} x={x} y={y + 3.5} fontSize={10} fontWeight={600} textAnchor="middle" fill={MUTE}>
      {key}
    </text>
  );
  return (
    <g aria-hidden pointerEvents="none" data-grid-names>
      {MAIN_ROWS.map((r) => name(r, right, geo.at(`${r}1`)!.y))}
      {Array.from({ length: geo.layout.columns }, (_, i) => name(`${i + 1}`, geo.at(`a${i + 1}`)!.x, numbersY))}
    </g>
  );
});

/**
 * The metal under the plastic: one blue clip per strip, five grips long, broken by the centre gap.
 * `t` (0 → 1) turns the plastic see-through column by column.
 */
export function Clips({ geo, t = 1 }: { geo: Geometry; t?: number }) {
  const seen = new Set<string>();
  return (
    <g aria-hidden pointerEvents="none" data-clips>
      {geo.holes.map((h) => {
        const key = stripKey(h);
        const hole = parseHole(h);
        if (seen.has(key) || hole?.area !== "main") return null;
        seen.add(key);
        const r = geo.stripRect(h)!;
        const late = (0.5 * (geo.at(h)!.x - geo.at("a1")!.x)) / (geo.at(`a${geo.layout.columns}`)!.x - geo.at("a1")!.x || 1);
        const opacity = Math.min(1, Math.max(0, (t - late) / 0.5));
        return opacity > 0 && <rect key={key} x={r.x + 2} y={r.y + 2} width={r.w - 4} height={r.h - 4} rx={3} fill={bandFill("blue", 10)} stroke={GLOW} strokeWidth={1.2} opacity={opacity * 0.75} />;
      })}
    </g>
  );
}

/** Blue outline of the strips a dragged leg or wire end would join. */
export function StripGlow({ geo, holes }: { geo: Geometry; holes: readonly string[] }) {
  const seen = new Set<string>();
  return (
    <g aria-hidden pointerEvents="none">
      {holes.map((h) => {
        const key = stripKey(h);
        if (seen.has(key)) return null;
        seen.add(key);
        const r = geo.stripRect(h);
        if (!r) return null;
        return <rect key={key} x={r.x} y={r.y} width={r.w} height={r.h} rx={0.42 * P} fill={bandFill("blue", 18)} stroke={GLOW} strokeWidth={1.5} />;
      })}
    </g>
  );
}

// ── Parts ───────────────────────────────────────────────────────────────

const CODE_COLOR: Record<CodeName, string> = {
  black: INK,
  brown: `color-mix(in srgb, ${AMBER} 55%, ${INK})`,
  red: RED,
  orange: AMBER,
  yellow: PART_YELLOW,
  green: bandColor("emerald"),
  blue: bandColor("blue"),
  violet: bandColor("violet"),
  grey: PEG,
  white: PANEL,
  gold: `color-mix(in srgb, ${AMBER} 60%, ${PANEL})`,
};

/** Band token of an LED colour index (red, yellow, green, blue). */
export function ledBand(color: number | undefined): string {
  const name = LED_COLORS[color ?? 0]?.name ?? "red";
  return name === "red" ? RED : name === "yellow" ? PART_YELLOW : name === "green" ? bandColor("emerald") : bandColor("blue");
}

function unit(a: Pt, b: Pt) {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { ux: (b.x - a.x) / len, uy: (b.y - a.y) / len, len };
}

function Leg({ from, to, color = MUTE, width = 1.8 }: { from: Pt; to: Pt; color?: string; width?: number }) {
  return <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={color} strokeWidth={width} strokeLinecap="round" />;
}

function LegFoot({ at, color = INK }: { at: Pt; color?: string }) {
  return <circle cx={at.x} cy={at.y} r={2.4} fill={color} />;
}

export interface LegTags {
  anode: string;
  cathode: string;
}

/**
 * One part drawn from its pin positions (world). `result` lights it after Power; `reduced` swaps
 * motion for static marks.
 */
export function PartGlyph({
  part,
  pts,
  result,
  reduced = false,
  tag = false,
  legTags,
}: {
  part: Part;
  pts: Pt[];
  result?: PartResult;
  reduced?: boolean;
  /** Print the part's value beside it (a resistor's ohms). */
  tag?: boolean;
  /** LEDs: what to call the long leg and the flat side; names them on the part and colours them. */
  legTags?: LegTags;
}) {
  if (pts.length < 2) return null;
  const a = pts[0]!;
  const b = pts[pts.length - 1]!;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const { ux, uy } = unit(a, b);
  const angle = (Math.atan2(uy, ux) * 180) / Math.PI;
  const on = result?.state === "ok";

  if (part.kind === "wire") {
    const role = wireRole(part);
    const color = role === "plus" ? PLUS : role === "minus" ? MINUS : SIGNAL;
    const d = wirePath(a, b);
    return (
      <g data-wire-role={role}>
        <path d={d} fill="none" stroke={GROUND} strokeWidth={7} strokeLinecap="round" />
        <path d={d} fill="none" stroke={color} strokeWidth={4.2} strokeLinecap="round" />
        <LegFoot at={a} />
        <LegFoot at={b} />
      </g>
    );
  }

  if (part.kind === "led") {
    const band = ledBand(part.props.color);
    const dome = ledBody(a, b);
    const burnt = result?.state === "burnt";
    const brightness = on ? Math.max(0.15, result?.brightness ?? 1) : 0;
    const r = 0.58 * P;
    // The dome stands over the short leg; the long one (anode) leaves the far side of the rim, bends
    // out and drops to its hole. `v` points from the legs to the dome.
    const top = domeFrom(a, b, 1);
    const v = { x: top.x - mid.x, y: top.y - mid.y };
    const at = (along: number, up: number) => ({ x: dome.x + (ux * along + v.x * up) * r, y: dome.y + (uy * along + v.y * up) * r });
    const footA = at(-0.8, -0.55);
    const footK = at(0.15, -0.95);
    const knee = { x: a.x + v.x * 0.62 * P, y: a.y + v.y * 0.62 * P };
    // The rim is cut flat on the cathode side.
    const cut = 0.72;
    const rim = Math.sqrt(1 - cut * cut);
    const [c1, c2] = [at(cut, rim), at(cut, -rim)];
    const sweep = ux * v.y - uy * v.x < 0 ? 0 : 1;
    const shape = `M${c1.x} ${c1.y} A${r} ${r} 0 1 ${sweep} ${c2.x} ${c2.y} Z`;
    return (
      <g data-part-kind="led">
        <polyline points={`${a.x},${a.y} ${knee.x},${knee.y} ${footA.x},${footA.y}`} fill="none" stroke={legTags ? PLUS : INK} strokeWidth={legTags ? 3 : 2.2} strokeLinejoin="round" strokeLinecap="round" data-leg="anode" />
        <Leg from={b} to={footK} color={INK} width={2.2} />
        <LegFoot at={a} color={legTags ? PLUS : INK} />
        <LegFoot at={b} />
        <circle className="bb-glow" cx={dome.x} cy={dome.y} r={r * 2.6} fill={`url(#bb-glow-${part.props.color ?? 0})`} opacity={brightness} data-glow={brightness > 0 || undefined} />
        <path d={shape} strokeLinejoin="round" fill={burnt ? `color-mix(in srgb, ${band} 30%, ${INK})` : `color-mix(in srgb, ${band} ${on ? Math.round(30 + 70 * Math.sqrt(brightness)) : 30}%, ${PANEL})`} stroke={burnt ? INK : band} strokeWidth={2} data-brightness={on ? brightness.toFixed(2) : undefined} />
        {/* Flat edge of the rim on the cathode side. */}
        <line x1={c1.x} y1={c1.y} x2={c2.x} y2={c2.y} stroke={burnt || legTags ? INK : band} strokeWidth={4} strokeLinecap="round" data-rim="cathode" />
        {legTags &&
          ([["anode", knee, -1, PLUS], ["cathode", { x: (c1.x + c2.x) / 2, y: (c1.y + c2.y) / 2 }, 1, MINUS]] as const).map(([leg, p, way, color]) => {
            // Outwards from the part, level with what it names.
            const out = ux * way;
            return (
              <text key={leg} x={p.x + out * 6} y={p.y + 4} fontSize={legTags[leg].length > 1 ? 11 : 15} fontWeight={700} textAnchor={out < 0 ? "end" : "start"} fill={color} paintOrder="stroke" stroke={GROUND} strokeWidth={3} strokeLinejoin="round" data-leg-tag={leg}>
                {legTags[leg]}
              </text>
            );
          })}
        {on && <circle cx={dome.x - r * 0.3} cy={dome.y - r * 0.3} r={r * 0.25} fill={PANEL} opacity={0.75} />}
      </g>
    );
  }

  if (part.kind === "resistor") {
    const bands = resistorBands(part.props.ohms ?? 330);
    // Bent to a shorter reach (both legs in one strip), the body still leaves its two feet in sight.
    const L = Math.min(1.9 * P, Math.hypot(b.x - a.x, b.y - a.y) - 0.6 * P);
    const T = 0.86 * P;
    // Drawn as what it does: the more ohms, the narrower the waist the current has to pass (100 Ω → 1 kΩ).
    const neck = 0.34 * T * Math.min(1, Math.max(0, Math.log10((part.props.ohms ?? 330) / 100)));
    const half = (x: number) => T / 2 - neck * (1 - (2 * x / L) ** 2);
    const body = `M${-L / 2} ${-T / 2} Q0 ${-T / 2 + 2 * neck} ${L / 2} ${-T / 2} V${T / 2} Q0 ${T / 2 - 2 * neck} ${-L / 2} ${T / 2} Z`;
    return (
      <g data-part-kind="resistor">
        <Leg from={a} to={b} />
        <LegFoot at={a} />
        <LegFoot at={b} />
        <g transform={`translate(${mid.x} ${mid.y}) rotate(${angle})`}>
          <path d={body} fill={`color-mix(in srgb, ${AMBER} 16%, ${PANEL})`} stroke={MUTE} strokeWidth={1.4} strokeLinejoin="round" data-neck={neck.toFixed(1)} />
          {bands.map((c, i) => {
            const x = -L / 2 + L * (i < 3 ? 0.2 + i * 0.16 : 0.76);
            const h = half(x) - 0.7;
            return <rect key={i} x={x - 1.6} y={-h} width={3.2} height={2 * h} fill={CODE_COLOR[c]} data-band={c} />;
          })}
        </g>
        {tag && (() => {
          const at = domeFrom(a, b, 0.9 * P);
          // An upright resistor carries its value beside the body, not across it.
          const upright = Math.abs(uy) > Math.abs(ux);
          return (
            <text x={upright ? mid.x - 0.5 * P : at.x} y={at.y + 4} fontSize={11} fontWeight={700} textAnchor={upright ? "end" : "middle"} fill={AMBER} paintOrder="stroke" stroke={PANEL} strokeWidth={3} strokeLinejoin="round" data-tag="ohms">
              {formatOhms(part.props.ohms ?? 330)}
            </text>
          );
        })()}
      </g>
    );
  }

  if (part.kind === "switch") {
    // A drawbridge between two posts: down, it carries the dots across; up, it leaves a gap you can see.
    const closed = part.props.closed === 1;
    const tilt = part.props.tilt ?? (closed ? 0 : 1);
    const [hinge, rest] = switchPosts(a, b);
    const span = Math.hypot(rest.x - hinge.x, rest.y - hinge.y);
    // Positive turns lift the free end away from the legs.
    const way = ux * (hinge.y - a.y) - uy * (hinge.x - a.x) < 0 ? -1 : 1;
    return (
      <g data-part-kind="switch">
        <Leg from={a} to={hinge} color={INK} width={2.2} />
        <Leg from={b} to={rest} color={INK} width={2.2} />
        <LegFoot at={a} />
        <LegFoot at={b} />
        <g transform={`translate(${hinge.x} ${hinge.y}) rotate(${angle})`}>
          {/* A film drives the tilt frame by frame; a tap lets the lever swing there itself. */}
          <g className={part.props.tilt === undefined ? "bb-lever" : undefined} style={{ transform: `rotate(${way * tilt * 40}deg)` }} data-closed={closed || undefined}>
            <line x1={0} y1={0} x2={span} y2={0} stroke={GROUND} strokeWidth={9} strokeLinecap="round" />
            <line x1={0} y1={0} x2={span} y2={0} stroke={SIGNAL} strokeWidth={6} strokeLinecap="round" />
          </g>
        </g>
        <circle cx={hinge.x} cy={hinge.y} r={4} fill={PANEL} stroke={SIGNAL} strokeWidth={2.2} />
        {!closed && <circle cx={rest.x} cy={rest.y} r={4} fill={PANEL} stroke={SIGNAL} strokeWidth={2.2} data-open-contact />}
      </g>
    );
  }

  if (part.kind === "button") {
    const closed = part.props.pressed === 1;
    const L = 1.7 * P;
    const T = 1.5 * P;
    // The body stands off its legs (like the LED's dome) so both feet stay visible in their holes.
    const body = domeFrom(a, b, 1.05 * P);
    const off = { x: body.x - mid.x, y: body.y - mid.y };
    const shoulder = (p: Pt) => ({ x: p.x + off.x * 0.55, y: p.y + off.y * 0.55 });
    return (
      <g data-part-kind={part.kind}>
        <Leg from={a} to={shoulder(a)} />
        <Leg from={b} to={shoulder(b)} />
        <LegFoot at={a} />
        <LegFoot at={b} />
        <g transform={`translate(${body.x} ${body.y}) rotate(${angle})`}>
          <rect x={-L / 2} y={-T / 2} width={L} height={T} rx={3} fill={PANEL} stroke={INK} strokeWidth={1.5} />
          <circle r={0.5 * P} fill={closed ? INK : PANEL} stroke={INK} strokeWidth={1.5} data-closed={closed || undefined} />
        </g>
      </g>
    );
  }

  if (part.kind === "buzzer") {
    const plus = pts[0]!;
    return (
      <g data-part-kind="buzzer">
        <Leg from={a} to={b} />
        <LegFoot at={a} />
        <LegFoot at={b} />
        <g className={on && !reduced ? "bb-buzz" : undefined}>
          <circle cx={mid.x} cy={mid.y} r={0.78 * P} fill={INK} />
          <circle cx={mid.x} cy={mid.y} r={0.3 * P} fill="none" stroke={MUTE} strokeWidth={1.5} />
        </g>
        <text x={plus.x - uy * 0.9 * P} y={plus.y + ux * 0.9 * P + 4} fontSize={11} fontWeight={700} textAnchor="middle" fill={PLUS}>+</text>
        {on && (
          <g fill="none" stroke={AMBER} strokeWidth={1.8} strokeLinecap="round" data-sound>
            {[1.3, 1.7].map((k) => (
              <path key={k} d={`M${mid.x + k * P * 0.7} ${mid.y - k * P * 0.6} q${0.35 * k * P} ${0.6 * k * P} 0 ${1.2 * k * P}`} />
            ))}
          </g>
        )}
      </g>
    );
  }

  if (part.kind === "potentiometer") {
    const turn = part.props.turn ?? 0.5;
    const knob = dialAngle(turn);
    const whole = trackArc(pts, -135, 135);
    const use = trackUse(result);
    const used = use && trackArc(pts, use === "last" ? knob : -135, use === "first" ? knob : 135);
    const ohms = (part.props.ohms ?? 10000) * (use === "first" ? turn : use === "last" ? 1 - turn : 1);
    const centre = dialCentre(pts);
    const tip = trackArc(pts, knob, knob).start;
    const beside = potPoint(pts, 1.35 * P, -DIAL_LIFT);
    return (
      <g data-part-kind="potentiometer">
        {pts.map((p, i) => <LegFoot key={i} at={p} />)}
        <g transform={`translate(${mid.x} ${mid.y}) rotate(${angle})`}>
          {[-P, 0, P].map((x) => <line key={x} x1={x} x2={x} y1={0} y2={-0.4 * P} stroke={INK} strokeWidth={2.2} strokeLinecap="round" />)}
          <rect x={-1.15 * P} y={-DIAL_LIFT - 1.1 * P} width={2.3 * P} height={2.2 * P} rx={4} fill={PANEL} stroke={INK} strokeWidth={1.5} />
        </g>
        {/* The whole track, and on it the stretch the current has to pass. */}
        <path d={`M${whole.start.x} ${whole.start.y} ${whole.d}`} fill="none" stroke={`color-mix(in srgb, ${AMBER} 28%, ${PANEL})`} strokeWidth={8} />
        {used && used.length > 0.5 && <path d={`M${used.start.x} ${used.start.y} ${used.d}`} fill="none" stroke={AMBER} strokeWidth={8} data-track-used={Math.round((100 * used.length) / whole.length)} />}
        <line x1={centre.x} y1={centre.y} x2={tip.x} y2={tip.y} stroke={PANEL} strokeWidth={7} strokeLinecap="round" />
        <line x1={centre.x} y1={centre.y} x2={tip.x} y2={tip.y} stroke={SIGNAL} strokeWidth={4} strokeLinecap="round" data-pointer />
        <circle cx={centre.x} cy={centre.y} r={0.24 * P} fill={SIGNAL} />
        {tag && use && Math.abs(ux) > 0.5 && (
          <text x={beside.x} y={beside.y + 4} fontSize={11} fontWeight={700} fill={AMBER} paintOrder="stroke" stroke={PANEL} strokeWidth={3} strokeLinejoin="round" data-tag="track">
            {formatOhms(Math.round(ohms))}
          </text>
        )}
      </g>
    );
  }
  return null;
}

/** Radial glow fills for the four LED colours (referenced as `url(#bb-glow-N)`). */
export function GlowDefs() {
  return (
    <defs>
      {LED_COLORS.map((_, i) => (
        <radialGradient key={i} id={`bb-glow-${i}`}>
          <stop offset="0%" style={{ stopColor: ledBand(i), stopOpacity: 0.65 }} />
          <stop offset="55%" style={{ stopColor: ledBand(i), stopOpacity: 0.22 }} />
          <stop offset="100%" style={{ stopColor: ledBand(i), stopOpacity: 0 }} />
        </radialGradient>
      ))}
    </defs>
  );
}

/** Batteries in the zone above the board: terminals are the off-board pins wires start from. */
export function Supplies({ build, labels }: { build: Build; labels: boolean }) {
  const supplies = suppliesOf(build);
  return (
    <g aria-hidden>
      {supplies.map((s) => {
        const part = build.parts.find((p) => p.id === s.id);
        const volts = part?.props.volts ?? 5;
        return (
          <g key={s.id} data-supply={s.id}>
            <rect x={s.box.x + s.box.w * 0.3} y={s.turned ? s.box.y + s.box.h : s.box.y - 0.3 * P} width={s.box.w * 0.4} height={0.3 * P} rx={1.5} fill={INK} />
            <rect x={s.box.x} y={s.box.y} width={s.box.w} height={s.box.h} rx={5} fill={INK} />
            {labels && (
              <text x={s.box.x + s.box.w / 2} y={s.box.y + s.box.h / 2 + 6} fontSize={`${volts}`.length > 1 ? 13 : 17} fontWeight={700} textAnchor="middle" fill={GROUND}>
                {`${volts} V`}
              </text>
            )}
            <line x1={s.box.x + s.box.w} y1={s.plus.y} x2={s.plus.x} y2={s.plus.y} stroke={PLUS} strokeWidth={2} />
            <line x1={s.box.x + s.box.w} y1={s.minus.y} x2={s.minus.x} y2={s.minus.y} stroke={MINUS} strokeWidth={2} />
            <circle cx={s.plus.x} cy={s.plus.y} r={0.3 * P} fill={PANEL} stroke={PLUS} strokeWidth={2.5} />
            <circle cx={s.minus.x} cy={s.minus.y} r={0.3 * P} fill={PANEL} stroke={MINUS} strokeWidth={2.5} />
            {labels && (
              <>
                <text x={s.box.x + s.box.w / 2} y={s.turned ? s.box.y + s.box.h - 0.45 * P + 4 : s.box.y + 0.55 * P + 5} fontSize={17} fontWeight={700} textAnchor="middle" fill={GROUND}>+</text>
                <text x={s.box.x + s.box.w / 2} y={s.turned ? s.box.y + 0.55 * P + 4 : s.box.y + s.box.h - 0.45 * P + 5} fontSize={17} fontWeight={700} textAnchor="middle" fill={GROUND}>−</text>
              </>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** Every placed part, wires on top of components so their ends stay visible. */
export function Parts({
  build,
  geo,
  sim,
  hidden = [],
  locked = [],
  reduced = false,
  interactive = false,
  tags = false,
  legTags,
  reach = 0.5 * P,
}: {
  build: Build;
  geo: Geometry;
  sim?: SimResult | null;
  hidden?: readonly string[];
  locked?: readonly string[];
  reduced?: boolean;
  interactive?: boolean;
  /** Print part values (resistor ohms) beside the parts. */
  tags?: boolean;
  legTags?: LegTags;
  /** Half a finger, in board units at the current zoom: how far off a part a touch may land. */
  reach?: number;
}) {
  const ordered = [...build.parts.filter((p) => p.kind !== "wire"), ...build.parts.filter((p) => p.kind === "wire")];
  return (
    <g>
      {ordered.map((part) => {
        if (part.kind === "supply") return null;
        const pts = pinPoints(part, geo);
        if (pts.length < Object.keys(part.pins).length) return null;
        const isLocked = locked.includes(part.id);
        return (
          <g
            key={part.id}
            className={interactive ? "bb-part" : undefined}
            data-bb-part={interactive && !isLocked && part.kind !== "wire" ? part.id : undefined}
            data-locked={isLocked || undefined}
            opacity={hidden.includes(part.id) ? 0.22 : 1}
          >
            {interactive && !isLocked && part.kind !== "wire" && <GrabArea pts={pts} kind={part.kind} width={Math.max(1.3 * P, 2 * reach)} />}
            <PartGlyph part={part} pts={pts} result={sim?.parts[part.id]} reduced={reduced} tag={tags} legTags={legTags} />
            {interactive && !isLocked && part.kind === "wire" && (
              <>
                {(["a", "b"] as const).map((end, i) => (
                  <circle key={end} cx={pts[i]!.x} cy={pts[i]!.y} r={0.5 * P} fill="transparent" data-bb-wire-end={`${part.id}:${end}`} style={{ cursor: "grab" }} />
                ))}
              </>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** A finger-sized invisible hull over a part's legs and body, so thin legs are easy to grab. */
function GrabArea({ pts, kind, width }: { pts: Pt[]; kind: Part["kind"]; width: number }) {
  const a = pts[0]!;
  const b = pts[pts.length - 1]!;
  const lifted = kind === "led" || kind === "switch" || kind === "button" || kind === "potentiometer";
  const body = lifted ? domeFrom(a, b, kind === "potentiometer" ? 1.2 * P : 0.9 * P) : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  return <path d={`M${a.x} ${a.y} L${body.x} ${body.y} L${b.x} ${b.y}`} fill="none" stroke="transparent" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;
}

// ── Power ───────────────────────────────────────────────────────────────

/**
 * Current dots along conducting parts: violet beads with a light casing, so they read on a rose, a
 * graphite or a bare leg alike. Under reduced motion they stand still and a chevron gives the direction.
 * `stalled`: the loop is broken and the dots wait where they are, with no chevron.
 */
export function FlowDots({ flows, reduced, stalled = false }: { flows: Flow[]; reduced: boolean; stalled?: boolean }) {
  const still = reduced || stalled;
  return (
    <g aria-hidden pointerEvents="none">
      {flows.map((f) => (
        <g key={f.partId} data-flow={stalled ? undefined : f.partId} data-stalled={stalled ? f.partId : undefined}>
          {([[PANEL, 8], [CURRENT, 5]] as const).map(([stroke, width]) => (
            <path
              key={width}
              d={f.d}
              fill="none"
              stroke={stroke}
              strokeWidth={width}
              className={still ? undefined : "bb-flow"}
              data-reverse={f.reverse || undefined}
              style={still ? { strokeDasharray: `0.01 ${DOT_GAP}`, strokeLinecap: "round" } : ({ ["--bb-s" as string]: `${f.seconds}s` } as React.CSSProperties)}
            />
          ))}
          {reduced && !stalled && <Chevron d={f.d} reverse={f.reverse} />}
        </g>
      ))}
    </g>
  );
}

/** A small arrowhead at a path's middle pointing the way current flows. */
function Chevron({ d, reverse }: { d: string; reverse: boolean }) {
  const nums = d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  if (nums.length < 4) return null;
  const a = { x: nums[0]!, y: nums[1]! };
  const b = { x: nums[nums.length - 2]!, y: nums[nums.length - 1]! };
  // A switch's path climbs two posts: its middle is the lever's, between the second and third points.
  const mid = nums.length === 8 ? { x: (nums[2]! + nums[4]!) / 2, y: (nums[3]! + nums[5]!) / 2 } : nums.length === 6 ? { x: 0.25 * a.x + 0.5 * nums[2]! + 0.25 * b.x, y: 0.25 * a.y + 0.5 * nums[3]! + 0.25 * b.y } : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const [from, to] = reverse ? [b, a] : [a, b];
  const ang = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  return <path d="M-4 -5 L3 0 L-4 5" transform={`translate(${mid.x} ${mid.y}) rotate(${ang})`} fill={PANEL} stroke={CURRENT} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />;
}

/** Fault marks drawn on the parts themselves; red is the board's error band. */
export function Faults({ marks, reduced }: { marks: FaultMark[]; reduced: boolean }) {
  const march = reduced ? undefined : "gb-march";
  return (
    <g aria-hidden pointerEvents="none">
      {marks.map((m, i) => {
        switch (m.type) {
          case "short":
            return (
              <g key={i} data-fault="short">
                <polyline points={m.points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke={RED} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" opacity={0.25} />
                <polyline points={m.points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke={RED} strokeWidth={3} strokeDasharray="6 4" strokeLinecap="round" strokeLinejoin="round" className={march} />
              </g>
            );
          case "gap":
            return (
              <g key={i} data-fault="gap" className={reduced ? undefined : "bb-gap"}>
                <line x1={m.a.x} y1={m.a.y} x2={m.b.x} y2={m.b.y} stroke={RED} strokeWidth={3} strokeDasharray="5 4" strokeLinecap="round" />
                <circle cx={m.a.x} cy={m.a.y} r={0.48 * P} fill="none" stroke={RED} strokeWidth={2.5} />
                <circle cx={m.b.x} cy={m.b.y} r={0.48 * P} fill="none" stroke={RED} strokeWidth={2.5} />
              </g>
            );
          case "apart":
            return (
              <g key={i} data-fault={m.kind}>
                {m.strips.map((r, j) => (
                  <rect key={j} x={r.x} y={r.y} width={r.w} height={r.h} rx={0.42 * P} fill={bandFill("red", 14)} stroke={RED} strokeWidth={2} />
                ))}
                <g className={reduced ? undefined : "bb-gap"}>
                  <line x1={m.a.x} y1={m.a.y} x2={m.b.x} y2={m.b.y} stroke={RED} strokeWidth={3} strokeDasharray="5 4" strokeLinecap="round" />
                  <circle cx={m.a.x} cy={m.a.y} r={0.48 * P} fill="none" stroke={RED} strokeWidth={2.5} />
                  <circle cx={m.b.x} cy={m.b.y} r={0.48 * P} fill="none" stroke={RED} strokeWidth={2.5} />
                </g>
              </g>
            );
          case "idle":
            return <rect key={i} data-fault="idle" x={m.box.x} y={m.box.y} width={m.box.w} height={m.box.h} rx={0.4 * P} fill="none" stroke={RED} strokeWidth={2} strokeDasharray="6 4" className={march} />;
          case "reversed":
            return (
              <g key={i} data-fault="reversed">
                {m.legs.map((l) => (
                  <circle key={l.pin} cx={l.at.x} cy={l.at.y} r={0.45 * P} fill={bandFill("red", 18)} stroke={RED} strokeWidth={2.5} data-leg={l.pin} />
                ))}
              </g>
            );
          case "burnt":
            return (
              <g key={i} data-fault="burnt" className={reduced ? undefined : "bb-smoke"} fill={MUTE}>
                <circle cx={m.at.x - 3} cy={m.at.y - 0.9 * P} r={4} opacity={reduced ? 0.55 : undefined} />
                <circle cx={m.at.x + 3} cy={m.at.y - 1.3 * P} r={5} opacity={reduced ? 0.4 : undefined} />
                <circle cx={m.at.x - 1} cy={m.at.y - 1.8 * P} r={6} opacity={reduced ? 0.25 : undefined} />
              </g>
            );
          case "floating":
            return <circle key={i} data-fault="floating" cx={m.at.x} cy={m.at.y} r={0.55 * P} fill="none" stroke={RED} strokeWidth={2} strokeDasharray="3 3" />;
        }
        return null;
      })}
    </g>
  );
}

/** A current as written on the board, in whole milliamps. */
export const formatAmps = (amps: number) => `${Math.round(Math.abs(amps) * 1000)} mA`;

/** What a knob does to a current from one end of its turn to the other: "19 → 3 mA", or the one value it stays at. */
export function formatRange([from, to]: [number, number]): string {
  const [a, b] = [formatAmps(from), formatAmps(to)];
  return a === b ? a : `${a.replace(" mA", "")} → ${b}`;
}

/**
 * Live readouts beside what they measure: the current in the blank band next to a wire that climbs to a
 * rail, and, beside the long leg of an LED that burnt, the current that did it. A current that meets the
 * goal turns emerald; `range` writes what a turning knob does to it; a goal to aim at stands on the wire's other side, behind a target ring.
 */
export function Meters({ build, geo, sim, wires, goal, range, size = 14 }: { build: Build; geo: Geometry; sim: SimResult | null; wires: readonly string[]; goal?: CurrentGoal; range?: [number, number]; size?: number }) {
  const text = (key: string, at: Pt, value: string, color: string) => (
    <text key={key} x={at.x} y={at.y} fontSize={size} fontWeight={700} textAnchor="end" fill={color} paintOrder="stroke" stroke={PANEL} strokeWidth={4} strokeLinejoin="round" data-meter={key}>
      {value}
    </text>
  );
  const band = (geo.at("-T1")?.y ?? 0) + 1.36 * P;
  return (
    <g aria-hidden pointerEvents="none">
      {wires.map((id) => {
        const part = build.parts.find((p) => p.id === id);
        const pts = part ? pinPoints(part, geo) : [];
        if (pts.length < 2) return null;
        const amps = Math.abs(sim?.parts[id]?.current ?? 0);
        const met = goal !== undefined && Math.abs(amps - goal.amps) <= 1e-3;
        const right = Math.max(pts[0]!.x, pts[1]!.x) + 0.55 * P;
        return (
          <g key={id}>
            {sim && text(id, { x: Math.min(pts[0]!.x, pts[1]!.x) - 0.45 * P, y: band }, range ? formatRange(range) : formatAmps(amps), met ? bandColor("emerald") : CURRENT)}
            {goal?.shown && (
              <g data-goal={formatAmps(goal.amps)}>
                <circle cx={right} cy={band - 5} r={5} fill={PANEL} stroke={CURRENT} strokeWidth={1.6} />
                <circle cx={right} cy={band - 5} r={1.8} fill={CURRENT} />
                <text x={right + 7.5} y={band - 1} fontSize={11} fontWeight={700} fill={CURRENT} paintOrder="stroke" stroke={PANEL} strokeWidth={3} strokeLinejoin="round">
                  {formatAmps(goal.amps)}
                </text>
              </g>
            )}
          </g>
        );
      })}
      {wires.length > 0 &&
        sim?.faults.map((f) => {
          const part = f.kind === "overcurrent" && build.parts.find((p) => p.id === f.partId);
          const pts = part ? pinPoints(part, geo) : [];
          if (f.kind !== "overcurrent" || pts.length < 2) return null;
          return text(f.partId, { x: pts[0]!.x - 0.5 * P, y: pts[0]!.y + 5 }, formatAmps(f.current), RED);
        })}
    </g>
  );
}

/** The current a loop is meant to carry: `shown` prints it beside the wire. */
export interface CurrentGoal {
  amps: number;
  shown?: boolean;
}

/** How the supply's push is shared along the loop: the LED's bite, and the rest left over for the resistor. */
export interface PushShare {
  volts: number;
  bite: number;
  /** What each stretch says: its volts, "?" (still to work out), or nothing at all (Stage 1). */
  left?: "volts" | "ask";
  taken?: "volts";
}

const formatVolts = (v: number) => `${Number(v.toFixed(1))} V`;

/**
 * The supply's whole push as one bar under the parts that share it: the LED's bite (emerald) at the LED's
 * end, what is left over (rose, the supply's colour) at the resistor's. Its length never changes.
 */
export function PushBar({ geo, share }: { geo: Geometry; share: PushShare }) {
  const from = geo.at("e2");
  if (!from) return null;
  const [x0, y, w, h] = [from.x - 0.5 * P, from.y - 0.42 * P, 6 * P, 0.84 * P];
  const cut = x0 + w * (1 - share.bite / share.volts);
  const name = (key: string, x: number, value: string) => (
    <text x={x} y={y + h / 2 + 4.5} fontSize={12.5} fontWeight={700} textAnchor="middle" fill={PANEL} data-share={key}>
      {value}
    </text>
  );
  return (
    <g aria-hidden pointerEvents="none" data-push-bar>
      <rect x={x0 - 3} y={y - 3} width={w + 6} height={h + 6} rx={6} fill={PANEL} />
      <rect x={x0} y={y} width={cut - x0 - (share.bite > 0 ? 1 : 0)} height={h} rx={3} fill={PLUS} />
      {share.bite > 0 && <rect x={cut + 1} y={y} width={Math.max(0, x0 + w - cut - 1)} height={h} rx={3} fill={bandColor("emerald")} />}
      {share.left && name("left", (x0 + cut) / 2, share.left === "ask" ? "?" : formatVolts(share.volts - share.bite))}
      {share.taken && share.bite > 0 && name("bite", (cut + x0 + w) / 2, formatVolts(share.bite))}
    </g>
  );
}

/** Faint violet under the strips that carry current, so the metal reads as part of the loop. */
export function LiveStrips({ geo, holes }: { geo: Geometry; holes: readonly string[] }) {
  const seen = new Set<string>();
  return (
    <g aria-hidden pointerEvents="none">
      {holes.map((h) => {
        if (parseHole(h)?.area === "pin") return null;
        const key = stripKey(h);
        if (seen.has(key)) return null;
        seen.add(key);
        const r = geo.stripRect(h);
        return r ? <rect key={key} x={r.x} y={r.y} width={r.w} height={r.h} rx={0.42 * P} fill={bandFill("violet", 20)} /> : null;
      })}
    </g>
  );
}
