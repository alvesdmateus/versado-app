/**
 * What the board draws after Power: current paths (moving dots), lit parts, and fault marks placed
 * on the parts themselves. Pure: from a `SimResult`, the build and the geometry to positions.
 * Unit-tested with hand-made `SimResult` fixtures in `marks.test.ts`.
 */
import { LED_RATED_AMPS, stripKey, type Build, type HoleId, type Part, type SimResult } from "@/lib/circuit";
import { FOOTPRINTS, isPlaceable, P, wirePath, type Geometry, type Pt } from "./geometry";

export type FaultMark =
  /** An open loop: the break between two holes, pulsing. */
  | { type: "gap"; a: Pt; b: Pt; holes: [HoleId, HoleId] }
  /** An open loop with no known break: the parts that carry nothing, outlined. */
  | { type: "idle"; partId: string; box: { x: number; y: number; w: number; h: number } }
  /** The supply's + and − joined with nothing in between: the path, in red. */
  | { type: "short"; points: Pt[] }
  /** A polarised part backwards: its legs, highlighted. */
  | { type: "reversed"; partId: string; legs: { pin: string; at: Pt }[] }
  /** An LED over its burn current: a smoke puff over the body. */
  | { type: "burnt"; partId: string; at: Pt }
  /** An input pin tied to nothing: a ring on the pin. */
  | { type: "floating"; partId: string; at: Pt };

/** Points of a part's legs in pin order (first pin → last pin), skipping unplaced pins. */
export function pinPoints(part: Part, geo: Geometry): Pt[] {
  const order = isPlaceable(part.kind) ? FOOTPRINTS[part.kind].map(([pin]) => pin) : Object.keys(part.pins);
  return order.map((pin) => geo.at(part.pins[pin] ?? "")).filter((p): p is Pt => p !== null);
}

/** Where a placed part's body sits: the midpoint of its outermost legs (LED dome sits off it). */
export function bodyPoint(part: Part, geo: Geometry): Pt | null {
  const pts = pinPoints(part, geo);
  if (pts.length === 0) return null;
  const a = pts[0]!;
  const b = pts[pts.length - 1]!;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function partBox(part: Part, geo: Geometry) {
  const pts = pinPoints(part, geo);
  if (pts.length === 0) return null;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const pad = 0.75 * P;
  return {
    x: Math.min(...xs) - pad,
    y: Math.min(...ys) - pad,
    w: Math.max(...xs) - Math.min(...xs) + 2 * pad,
    h: Math.max(...ys) - Math.min(...ys) + 2 * pad,
  };
}

/** Fault marks for a simulation, deduplicated, in drawing order (shorts under part marks). */
export function faultMarks(sim: SimResult, build: Build, geo: Geometry): FaultMark[] {
  const byId = new Map(build.parts.map((p) => [p.id, p]));
  const marks: FaultMark[] = [];
  const burnt = new Set<string>();
  const reversed = new Set<string>();
  for (const f of sim.faults) {
    if (f.kind === "short") {
      const points = f.path.map((h) => geo.at(h)).filter((p): p is Pt => p !== null);
      if (points.length >= 2) marks.push({ type: "short", points });
    } else if (f.kind === "open") {
      const a = f.gap ? geo.at(f.gap[0]) : null;
      const b = f.gap ? geo.at(f.gap[1]) : null;
      if (f.gap && a && b) marks.push({ type: "gap", a, b, holes: f.gap });
      else
        for (const id of f.partIds) {
          const part = byId.get(id);
          const box = part && partBox(part, geo);
          if (box) marks.push({ type: "idle", partId: id, box });
        }
    } else if (f.kind === "reversed") {
      reversed.add(f.partId);
    } else if (f.kind === "overcurrent") {
      burnt.add(f.partId);
    } else if (f.kind === "floating") {
      const part = byId.get(f.partId);
      const hole = part?.pins[f.pin];
      const at = hole ? geo.at(hole) : null;
      if (at) marks.push({ type: "floating", partId: f.partId, at });
    }
  }
  // Part states carry the same news when the solver reports them without a fault entry.
  for (const [id, r] of Object.entries(sim.parts)) {
    if (r.state === "reversed") reversed.add(id);
    if (r.state === "burnt") burnt.add(id);
  }
  for (const id of reversed) {
    const part = byId.get(id);
    if (!part) continue;
    const legs = Object.entries(part.pins)
      .map(([pin, h]) => ({ pin, at: h ? geo.at(h) : null }))
      .filter((l): l is { pin: string; at: Pt } => l.at !== null);
    if (legs.length) marks.push({ type: "reversed", partId: id, legs });
  }
  for (const id of burnt) {
    const part = byId.get(id);
    const at = part && ledDome(part, geo);
    if (at) marks.push({ type: "burnt", partId: id, at });
  }
  return marks;
}

/** Centre of an LED's dome: lifted off its legs, towards the top of the screen (or left when vertical). */
export function domeFrom(a: Pt, b: Pt, lift = 0.95 * P): Pt {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  let nx = (b.y - a.y) / len;
  let ny = -(b.x - a.x) / len;
  if (ny > 0 || (ny === 0 && nx > 0)) [nx, ny] = [-nx, -ny];
  return { x: mid.x + nx * lift, y: mid.y + ny * lift };
}

/**
 * Centre of an LED's dome from its legs (anode, cathode): over the short leg, so the long leg visibly
 * reaches sideways and the part's silhouette alone tells which way round it sits, even on a small board.
 */
export function ledBody(anode: Pt, cathode: Pt): Pt {
  const c = domeFrom(anode, cathode);
  return { x: c.x + (cathode.x - anode.x) * 0.45, y: c.y + (cathode.y - anode.y) * 0.45 };
}

export function ledDome(part: Part, geo: Geometry): Pt | null {
  const pts = pinPoints(part, geo);
  if (pts.length < 2) return bodyPoint(part, geo);
  return ledBody(pts[0]!, pts[pts.length - 1]!);
}

export interface Flow {
  partId: string;
  /** Path the dots travel, drawn first pin → last pin. */
  d: string;
  /** Dots travel last pin → first pin (negative current). */
  reverse: boolean;
  /** Seconds for a dot to travel one dot spacing: shorter is faster. */
  seconds: number;
  /** Path length in world units, for static direction marks. */
  length: number;
}

/** Spacing between current dots along a path, world units. */
export const DOT_GAP = 13;
/** Minimum current (A) drawn as flow. */
const FLOW_MIN = 1e-5;

/** Dot speed in world units per second for a current: rated LED current ≈ 1.6 pitches per second. */
export function flowSpeed(amps: number): number {
  const k = Math.min(3, Math.max(0.2, Math.abs(amps) / LED_RATED_AMPS));
  return 32 * k;
}

/** Current paths for every part that conducts, wires included. */
export function flows(sim: SimResult, build: Build, geo: Geometry): Flow[] {
  const out: Flow[] = [];
  for (const part of build.parts) {
    const r = sim.parts[part.id];
    if (!r || Math.abs(r.current) < FLOW_MIN || r.state === "unplaced" || part.kind === "supply") continue;
    const pts = pinPoints(part, geo);
    if (pts.length < 2) continue;
    out.push({ partId: part.id, ...pathOf(part, pts), reverse: r.current < 0, seconds: DOT_GAP / flowSpeed(r.current) });
  }
  return out;
}

/** Tops of a switch's two posts, where its lever hinges (a) and rests (b): off the legs, like an LED's dome. */
export function switchPosts(a: Pt, b: Pt): [Pt, Pt] {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const top = domeFrom(a, b, 0.7 * P);
  return [
    { x: a.x + top.x - mid.x, y: a.y + top.y - mid.y },
    { x: b.x + top.x - mid.x, y: b.y + top.y - mid.y },
  ];
}

function pathOf(part: Part, pts: Pt[]): { d: string; length: number } {
  const a = pts[0]!;
  const b = pts[pts.length - 1]!;
  const straight = Math.hypot(b.x - a.x, b.y - a.y);
  if (part.kind === "switch") {
    // Up one post, over the lever, down the other.
    const [p, q] = switchPosts(a, b);
    return { d: `M${a.x} ${a.y} L${p.x} ${p.y} L${q.x} ${q.y} L${b.x} ${b.y}`, length: straight + 1.4 * P };
  }
  return part.kind === "wire" ? { d: wirePath(a, b), length: straight * 1.08 } : { d: `M${a.x} ${a.y} L${b.x} ${b.y}`, length: straight };
}

/** Whether a part lets current on from its first pin to its last (`back`: the other way). */
function passes(part: Part, back: boolean): boolean {
  if (part.kind === "led" || part.kind === "buzzer") return !back;
  if (part.kind === "switch") return part.props.closed === 1;
  if (part.kind === "button") return part.props.pressed === 1;
  return part.kind === "wire" || part.kind === "resistor";
}

/**
 * Powered, but nothing moves: the dots stand still in every wire joined to +, up to where the loop
 * is broken (a loose end, a gap, an LED's shut door). Empty while any current runs.
 */
export function stalledFlows(sim: SimResult, build: Build, geo: Geometry, everywhere = false): Flow[] {
  const supply = build.parts.find((p) => p.kind === "supply");
  if (!supply || Object.values(sim.parts).some((r) => Math.abs(r.current) >= FLOW_MIN)) return [];
  if (everywhere) {
    return build.parts.flatMap((part) => {
      const pts = part.kind === "wire" ? pinPoints(part, geo) : [];
      return pts.length < 2 ? [] : [{ partId: part.id, ...pathOf(part, pts), reverse: false, seconds: 0 }];
    });
  }
  const out: Flow[] = [];
  const start = stripKey(supply.pins["+"] ?? "");
  const seen = new Set([start]);
  const queue = [start];
  const used = new Set<string>();
  for (let key = queue.shift(); key !== undefined; key = queue.shift()) {
    for (const part of build.parts) {
      if (part.kind === "supply" || part.kind === "mcu" || used.has(part.id)) continue;
      const pins = Object.values(part.pins);
      const ends = [pins[0], pins[pins.length - 1]];
      const from = ends.findIndex((h) => !!h && stripKey(h) === key);
      // A burnt LED is a break: the dots wait in front of it.
      if (from < 0 || !passes(part, from === 1) || sim.parts[part.id]?.state === "burnt") continue;
      used.add(part.id);
      const pts = pinPoints(part, geo);
      // A dark LED stays empty: the dots standing in it would read as light.
      if (part.kind !== "led" && pts.length >= 2) out.push({ partId: part.id, ...pathOf(part, pts), reverse: from === 1, seconds: 0 });
      const to = ends[1 - from];
      if (to && !seen.has(stripKey(to))) {
        seen.add(stripKey(to));
        queue.push(stripKey(to));
      }
    }
  }
  return out;
}

/** Holes whose strip carries current (the metal under a conducting leg), for a faint glow. */
export function liveHoles(sim: SimResult, build: Build): HoleId[] {
  const holes = new Set<HoleId>();
  for (const part of build.parts) {
    const r = sim.parts[part.id];
    if (!r || Math.abs(r.current) < FLOW_MIN) continue;
    for (const h of Object.values(part.pins)) if (h) holes.add(h);
  }
  return [...holes];
}

/** How many LEDs glow. */
export function litLeds(sim: SimResult, build: Build): number {
  return build.parts.filter((p) => p.kind === "led" && sim.parts[p.id]?.state === "ok").length;
}
