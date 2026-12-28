/**
 * Workbench geometry: hole pitches → board (world) units, hole hit-testing, part footprints and
 * snapping, strip outlines and the pan/zoom viewport. Pure functions, unit-tested in
 * `geometry.test.ts`; the React layers only read what these return.
 *
 * World units: one hole pitch is `P` units. The world holds a supply zone left of the board (off-board
 * battery terminals), then the board itself; `holePosition` from the circuit contract gives the
 * board part in pitches.
 */
import {
  allHoles,
  holeExists,
  holePosition,
  MAIN_ROWS,
  parseHole,
  stripKey,
  type BoardLayout,
  type Build,
  type HoleId,
  type Part,
  type PartKind,
} from "@/lib/circuit";

/** One hole pitch in world units. */
export const P = 20;
/** First column's x: the supply zone (battery and its terminals) sits left of the board. */
export const OX = 4.8 * P;
/** Margin past the last column. */
const RIGHT = 1.5 * P;
/** First row's y. */
const OY = 1.2 * P;
/** Plate margin around the outermost holes. */
const PLATE = 0.9 * P;

export interface Pt {
  x: number;
  y: number;
}

/** Board kinds a learner can push into holes (the tray's kinds); wires and supplies are separate. */
export type PlaceableKind = "led" | "resistor" | "switch" | "button" | "buzzer" | "potentiometer";
export const PLACEABLE: readonly PlaceableKind[] = ["led", "resistor", "switch", "button", "buzzer", "potentiometer"];

/** Pin offsets in pitches, pin order as in `PART_PINS`, for rotation 0 (legs along +x). */
export const FOOTPRINTS: Readonly<Record<PlaceableKind, readonly (readonly [string, number, number])[]>> = {
  led: [["anode", 0, 0], ["cathode", 1, 0]],
  resistor: [["a", 0, 0], ["b", 3, 0]],
  switch: [["a", 0, 0], ["b", 2, 0]],
  button: [["a", 0, 0], ["b", 2, 0]],
  buzzer: [["+", 0, 0], ["-", 2, 0]],
  potentiometer: [["a", 0, 0], ["wiper", 1, 0], ["b", 2, 0]],
};

export function isPlaceable(kind: PartKind): kind is PlaceableKind {
  return (PLACEABLE as readonly string[]).includes(kind);
}

/** Quarter turns clockwise (screen coordinates, y down). */
export type Rotation = 0 | 1 | 2 | 3;

export function rotateOffset(dx: number, dy: number, r: Rotation): Pt {
  let x = dx;
  let y = dy;
  for (let i = 0; i < r; i++) [x, y] = [-y, x];
  return { x: x + 0, y: y + 0 }; // + 0 turns -0 into 0
}

/** Pin offsets of a kind at a rotation, in world units relative to the first pin. */
export function footprint(kind: PlaceableKind, r: Rotation): { pin: string; dx: number; dy: number }[] {
  return FOOTPRINTS[kind].map(([pin, dx, dy]) => {
    const o = rotateOffset(dx, dy, r);
    return { pin, dx: o.x * P, dy: o.y * P };
  });
}

/** Rotation of a placed part read back from its pins (first pin → last pin direction). */
export function rotationOf(part: Part, at: (h: HoleId) => Pt | null): Rotation {
  if (!isPlaceable(part.kind)) return 0;
  const pins = FOOTPRINTS[part.kind];
  const a = at(part.pins[pins[0]![0]] ?? "");
  const b = at(part.pins[pins[pins.length - 1]![0]] ?? "");
  if (!a || !b) return 0;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 0 : 2;
  return dy >= 0 ? 1 : 3;
}

/** Main-area / rail rows by their vertical grid position, for hit-testing. */
function rowsByY(layout: BoardLayout): Map<number, string> {
  const m = new Map<number, string>();
  const probe = (prefix: string) => {
    const p = holePosition(`${prefix}1`, { ...layout, columns: Math.max(1, layout.columns) });
    if (p) m.set(p.y, prefix);
  };
  if (layout.rails) for (const l of ["+T", "-T", "+B", "-B"]) probe(l);
  for (const r of MAIN_ROWS) probe(r);
  return m;
}

/** Where off-board pins sit: supply terminals in the zone left of the board, batteries stacked down. */
export interface Supply {
  id: string;
  /** Battery body box (world). */
  box: { x: number; y: number; w: number; h: number };
  plus: Pt;
  minus: Pt;
  /** Turned round (`props.turned`): + at the bottom. */
  turned: boolean;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The camera's close-up for lessons that only use the top strips: the battery, the first `columns`
 * columns and rows a–e down to the centre gap. The board runs on past the right and bottom edges.
 */
export function closeUp(columns: number, rows = 7.5): Rect {
  const x = 0.15 * P;
  return { x, y: -1.1 * P, w: OX + (columns - 1) * P + 0.85 * P - x, h: (rows + 1.1) * P };
}

/** The same close-up with the top rails in it (chapter 2): from the + rail's line down to row e. */
export function railsCloseUp(columns: number): Rect {
  const y = 0.25 * P;
  return { ...closeUp(columns), y, h: OY + 7 * P + 0.85 * P - y };
}

export function suppliesOf(build: Build): Supply[] {
  return build.parts
    .filter((p) => p.kind === "supply")
    .map((p, i) => {
      // Upright battery, + cap on top; terminals stand off its right side.
      const box = { x: 0.5 * P, y: OY + i * 4.6 * P, w: 1.8 * P, h: 3.6 * P };
      const turned = p.props.turned === 1;
      const top = { x: box.x + box.w + 0.9 * P, y: box.y + 0.6 * P };
      const bottom = { x: box.x + box.w + 0.9 * P, y: box.y + box.h - 0.6 * P };
      return { id: p.id, box, turned, plus: turned ? bottom : top, minus: turned ? top : bottom };
    });
}

export interface Geometry {
  layout: BoardLayout;
  /** World size (supply zone + board). */
  width: number;
  height: number;
  /** The breadboard plate rectangle. */
  plate: { x: number; y: number; w: number; h: number };
  /** Centre-gap channel between rows e and f. */
  channel: { x: number; y: number; w: number; h: number };
  holes: HoleId[];
  /** The battery terminals, "bat.+" and "bat.-". */
  pins: HoleId[];
  /** World position of a board hole or an off-board pin; null when it does not exist. */
  at(id: HoleId): Pt | null;
  /** Nearest hole (board or off-board pin) within `radius` world units of a point. */
  holeAt(pt: Pt, radius?: number): HoleId | null;
  /** Rounded outline of every hole joined to this one by the board's own metal (its strip). */
  stripRect(id: HoleId): { x: number; y: number; w: number; h: number } | null;
}

export function geometry(layout: BoardLayout, build: Build = { parts: [] }): Geometry {
  const rows = rowsByY(layout);
  const maxY = Math.max(...rows.keys());
  const supplies = suppliesOf(build);
  const pins = new Map<HoleId, Pt>();
  for (const s of supplies) {
    pins.set(`${s.id}.+`, s.plus);
    pins.set(`${s.id}.-`, s.minus);
  }
  const at = (id: HoleId): Pt | null => {
    const off = pins.get(id);
    if (off) return off;
    if (!holeExists(id, layout)) return null;
    const g = holePosition(id, layout);
    return g ? { x: OX + (g.x - 1) * P, y: OY + g.y * P } : null;
  };
  const right = OX + (layout.columns - 1) * P;
  const plate = { x: OX - PLATE, y: OY - PLATE, w: right - OX + 2 * PLATE, h: maxY * P + 2 * PLATE };
  const eY = at("e1")!.y;
  const fY = at("f1")!.y;
  const channel = { x: plate.x, y: eY + 0.55 * P, w: plate.w, h: fY - eY - 1.1 * P };

  const holeAt = (pt: Pt, radius = 0.5 * P): HoleId | null => {
    let best: HoleId | null = null;
    let bestD = radius;
    for (const [id, p] of pins) {
      const d = Math.hypot(p.x - pt.x, p.y - pt.y);
      if (d <= bestD) [best, bestD] = [id, d];
    }
    const col = Math.round((pt.x - OX) / P) + 1;
    const gy = Math.round((pt.y - OY) / P);
    const row = rows.get(gy);
    if (row && col >= 1 && col <= layout.columns) {
      const id = `${row}${col}`;
      const p = at(id)!;
      const d = Math.hypot(p.x - pt.x, p.y - pt.y);
      if (d <= bestD) best = id;
    }
    return best;
  };

  const stripRect = (id: HoleId) => {
    const h = parseHole(id);
    if (!h || h.area === "pin") {
      const p = at(id);
      return p ? { x: p.x - 0.5 * P, y: p.y - 0.5 * P, w: P, h: P } : null;
    }
    const key = stripKey(id);
    const members = allHoles(layout).filter((o) => stripKey(o) === key).map((o) => at(o)!);
    if (members.length === 0) return null;
    const xs = members.map((m) => m.x);
    const ys = members.map((m) => m.y);
    const pad = 0.42 * P;
    return {
      x: Math.min(...xs) - pad,
      y: Math.min(...ys) - pad,
      w: Math.max(...xs) - Math.min(...xs) + 2 * pad,
      h: Math.max(...ys) - Math.min(...ys) + 2 * pad,
    };
  };

  return {
    layout,
    width: right + RIGHT,
    height: Math.max(plate.y + plate.h, ...supplies.map((x) => x.box.y + x.box.h)) + 0.6 * P,
    plate,
    channel,
    holes: allHoles(layout),
    pins: [...pins.keys()],
    at,
    holeAt,
    stripRect,
  };
}

/** Holes taken by a leg or a wire end, except the excluded parts' own (a part being moved). */
export function occupiedHoles(build: Build, except: readonly string[] = []): Set<HoleId> {
  const taken = new Set<HoleId>();
  for (const part of build.parts) {
    if (except.includes(part.id) || part.kind === "supply") continue;
    for (const h of Object.values(part.pins)) {
      // Off-board terminals take any number of wires.
      if (h && parseHole(h)?.area !== "pin") taken.add(h);
    }
  }
  return taken;
}

/**
 * Snap a part's legs to holes. `anchor` is where the first pin would sit (world); the nearest
 * holes around it are tried in order of distance, and the first one where every leg lands on a
 * distinct, free board hole wins. Returns null when no placement fits (the part hangs and is not
 * dropped).
 */
export function snapPart(
  kind: PlaceableKind,
  r: Rotation,
  anchor: Pt,
  geo: Geometry,
  taken: ReadonlySet<HoleId>,
): Record<string, HoleId> | null {
  const fp = footprint(kind, r);
  const candidates: { id: HoleId; d: number }[] = [];
  for (const dx of [-1, 0, 1]) {
    for (const dy of [-1, 0, 1]) {
      const id = geo.holeAt({ x: anchor.x + dx * P, y: anchor.y + dy * P }, 0.71 * P);
      if (!id || parseHole(id)?.area === "pin") continue;
      const p = geo.at(id)!;
      const d = Math.hypot(p.x - anchor.x, p.y - anchor.y);
      if (d <= 1.25 * P && !candidates.some((c) => c.id === id)) candidates.push({ id, d });
    }
  }
  candidates.sort((a, b) => a.d - b.d);
  for (const c of candidates) {
    const base = geo.at(c.id)!;
    const pins: Record<string, HoleId> = {};
    let ok = true;
    for (const f of fp) {
      const h = geo.holeAt({ x: base.x + f.dx, y: base.y + f.dy }, 0.3 * P);
      if (!h || parseHole(h)?.area === "pin" || taken.has(h) || Object.values(pins).includes(h)) {
        ok = false;
        break;
      }
      pins[f.pin] = h;
    }
    if (ok) return pins;
  }
  return null;
}

/** Wire colour role: the supply's + side, its − side, or a signal between parts. */
export type WireRole = "plus" | "minus" | "signal";

export function wireRole(part: Part): WireRole {
  const ends = Object.values(part.pins).filter((h): h is HoleId => !!h);
  const side = (h: HoleId) => {
    const p = parseHole(h);
    if (!p) return null;
    if (p.area === "pin") return p.pin === "+" ? "plus" : p.pin === "-" ? "minus" : null;
    if (p.area === "rail") return p.line.startsWith("+") ? "plus" : "minus";
    return null;
  };
  for (const role of ["plus", "minus"] as const) if (ends.some((e) => side(e) === role)) return role;
  return "signal";
}

/** A jumper drawn as a shallow arc so it reads as lifted off the board. */
export function wirePath(a: Pt, b: Pt): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return `M${a.x} ${a.y}`;
  const bow = Math.min(len * 0.22, 1.1 * P);
  // Bow towards the upper side of the wire.
  const nx = dy / len;
  const ny = -dx / len;
  const s = ny > 0 || (ny === 0 && nx < 0) ? -1 : 1;
  const cx = (a.x + b.x) / 2 + nx * bow * s;
  const cy = (a.y + b.y) / 2 + ny * bow * s;
  return `M${a.x} ${a.y} Q${cx} ${cy} ${b.x} ${b.y}`;
}

// ── Viewport ────────────────────────────────────────────────────────────

/** Board-to-screen transform inside the viewport: screen = world × z + t. */
export interface View {
  z: number;
  tx: number;
  ty: number;
}

export interface ViewBounds {
  /** Viewport size (viewBox units). */
  vw: number;
  vh: number;
  /** World size. */
  ww: number;
  wh: number;
  /** Room above the world's top edge, for a part that rises over the board. */
  top?: number;
  /** Most zoomed-in scale. */
  maxZ: number;
}

/** Scale at which the whole world fits the viewport: the most zoomed-out view. */
export function fitScale(b: ViewBounds): number {
  return Math.min(b.vw / b.ww, b.vh / (b.wh + (b.top ?? 0)));
}

/**
 * Keep the view inside its bounds: scale between "whole board fits" and `maxZ`; along an axis
 * where the scaled board is smaller than the viewport it is centred, otherwise no empty space
 * opens beyond the board's edges.
 */
export function clampView(v: View, b: ViewBounds): View {
  const minZ = fitScale(b);
  const z = Math.min(Math.max(v.z, minZ), Math.max(minZ, b.maxZ));
  const axis = (t: number, view: number, world: number, before = 0) => {
    const size = (world + before) * z;
    if (size <= view) return (view - size) / 2 + before * z;
    return Math.min(before * z, Math.max(view - world * z, t));
  };
  return { z, tx: axis(v.tx, b.vw, b.ww), ty: axis(v.ty, b.vh, b.wh, b.top) };
}

/** Zoom by `factor` keeping the world point under `focal` (viewport coordinates) in place. */
export function zoomAt(v: View, factor: number, focal: Pt, b: ViewBounds): View {
  const z = v.z * factor;
  const wx = (focal.x - v.tx) / v.z;
  const wy = (focal.y - v.ty) / v.z;
  return clampView({ z, tx: focal.x - wx * z, ty: focal.y - wy * z }, b);
}

export function fitView(b: ViewBounds): View {
  return clampView({ z: fitScale(b), tx: 0, ty: 0 }, b);
}

/** Viewport point → world point. */
export function toWorld(v: View, p: Pt): Pt {
  return { x: (p.x - v.tx) / v.z, y: (p.y - v.ty) / v.z };
}

/** Pan the view the least amount that brings a world point inside the viewport with a margin. */
export function revealPoint(v: View, p: Pt, b: ViewBounds, margin = 1.5 * P): View {
  const sx = p.x * v.z + v.tx;
  const sy = p.y * v.z + v.ty;
  const m = margin * v.z;
  let { tx, ty } = v;
  if (sx < m) tx += m - sx;
  if (sx > b.vw - m) tx -= sx - (b.vw - m);
  if (sy < m) ty += m - sy;
  if (sy > b.vh - m) ty -= sy - (b.vh - m);
  return clampView({ ...v, tx, ty }, b);
}

// ── Resistor colour code ────────────────────────────────────────────────

/** A resistance as printed on the board: "330 Ω", "4.7 kΩ", "1 MΩ". */
export function formatOhms(ohms: number): string {
  const [v, unit] = ohms >= 1e6 ? [ohms / 1e6, "MΩ"] : ohms >= 1e3 ? [ohms / 1e3, "kΩ"] : [ohms, "Ω"];
  return `${Number(v.toFixed(v < 1 ? 2 : v < 10 ? 1 : 0))} ${unit}`;
}

/** Colour-code digit names (0–9), then gold for tolerance. */
export const CODE_NAMES = ["black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white"] as const;
export type CodeName = (typeof CODE_NAMES)[number] | "gold";

/** Four bands for a resistance: two digits, multiplier, gold tolerance (e.g. 330 Ω → orange orange brown gold). */
export function resistorBands(ohms: number): [CodeName, CodeName, CodeName, CodeName] {
  if (!(ohms > 0)) return ["black", "black", "black", "gold"];
  let exp = Math.floor(Math.log10(ohms)) - 1;
  let digits = Math.round(ohms / 10 ** exp);
  if (digits >= 100) {
    digits = Math.round(digits / 10);
    exp += 1;
  }
  if (exp < 0) {
    // Below 10 Ω the multiplier would be gold (×0.1); show the two digits over black.
    digits = Math.round(ohms);
    exp = 0;
  }
  const d1 = Math.floor(digits / 10) % 10;
  const d2 = digits % 10;
  return [CODE_NAMES[d1]!, CODE_NAMES[d2]!, CODE_NAMES[Math.min(9, exp)]!, "gold"];
}

// ── Keyboard cursor ─────────────────────────────────────────────────────

/** Rows from top to bottom (rails included when the layout has them). */
export function rowOrder(layout: BoardLayout): string[] {
  return layout.rails ? ["+T", "-T", ...MAIN_ROWS, "+B", "-B"] : [...MAIN_ROWS];
}

/** The hole an arrow key moves the keyboard cursor to (stays put at the board's edge). */
export function stepHole(id: HoleId, key: string, layout: BoardLayout): HoleId {
  const h = parseHole(id);
  if (!h || h.area === "pin") return id;
  const rows = rowOrder(layout);
  const row = h.area === "rail" ? h.line : h.row;
  let r = rows.indexOf(row);
  let c = h.column;
  if (key === "ArrowLeft") c = Math.max(1, c - 1);
  else if (key === "ArrowRight") c = Math.min(layout.columns, c + 1);
  else if (key === "ArrowUp") r = Math.max(0, r - 1);
  else if (key === "ArrowDown") r = Math.min(rows.length - 1, r + 1);
  else if (key === "Home") c = 1;
  else if (key === "End") c = layout.columns;
  return `${rows[r]}${c}`;
}

/** The same with the battery in reach: left of column 1 are its terminals, one above the other. */
export function stepCursor(id: HoleId, key: string, geo: Geometry, build: Build): HoleId {
  const pins = suppliesOf(build)
    .flatMap((s) => [
      { id: `${s.id}.+`, y: s.plus.y },
      { id: `${s.id}.-`, y: s.minus.y },
    ])
    .sort((a, b) => a.y - b.y);
  const nearest = <T extends { y: number }>(items: readonly T[], y: number) => items.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a));
  const here = parseHole(id);
  if (here?.area !== "pin") {
    if (key !== "ArrowLeft" || here?.column !== 1 || pins.length === 0) return stepHole(id, key, geo.layout);
    return nearest(pins, geo.at(id)!.y).id;
  }
  const i = pins.findIndex((p) => p.id === id);
  if (i < 0) return id;
  if (key === "ArrowUp") return pins[Math.max(0, i - 1)]!.id;
  if (key === "ArrowDown") return pins[Math.min(pins.length - 1, i + 1)]!.id;
  if (key !== "ArrowRight") return id;
  return nearest(rowOrder(geo.layout).map((row) => ({ id: `${row}1`, y: geo.at(`${row}1`)!.y })), pins[i]!.y).id;
}

/**
 * The hole a finger means: the nearest one within `radius`, or, when something sits in it, the nearest
 * free hole of the same strip (the board joins them, so it is the same place). Terminals are always free.
 */
export function freeHole(pt: Pt, geo: Geometry, taken: ReadonlySet<HoleId>, radius: number): HoleId | null {
  const hole = nearestHole(pt, geo, radius);
  if (!hole || !taken.has(hole)) return hole;
  const free = geo.holes.filter((h) => stripKey(h) === stripKey(hole) && !taken.has(h)).map((id) => ({ id, d: apart(geo.at(id)!, pt) }));
  free.sort((a, b) => a.d - b.d);
  return free[0] && free[0].d <= radius ? free[0].id : null;
}

const apart = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** The hole or terminal nearest a point. Unlike `holeAt` it also answers from the gaps between the rows. */
export function nearestHole(pt: Pt, geo: Geometry, radius: number): HoleId | null {
  let best: { id: HoleId; d: number } | null = null;
  for (const id of [...geo.pins, ...geo.holes]) {
    const d = apart(geo.at(id)!, pt);
    if (d <= radius && (!best || d < best.d)) best = { id, d };
  }
  return best?.id ?? null;
}

/** Where a tapped tray part lands: the free fit nearest a world point (the viewport's centre). */
export function autoPlace(kind: PlaceableKind, near: Pt, geo: Geometry, taken: ReadonlySet<HoleId>): Record<string, HoleId> | null {
  const holes = geo.holes
    .filter((h) => parseHole(h)?.area === "main")
    .map((h) => ({ h, p: geo.at(h)! }))
    .sort((a, b) => Math.hypot(a.p.x - near.x, a.p.y - near.y) - Math.hypot(b.p.x - near.x, b.p.y - near.y));
  for (const r of [0, 1] as const) {
    for (const { p } of holes) {
      const pins = snapPart(kind, r, p, geo, taken);
      if (pins && geo.at(Object.values(pins)[0]!)!.x === p.x && geo.at(Object.values(pins)[0]!)!.y === p.y) return pins;
    }
  }
  return null;
}
