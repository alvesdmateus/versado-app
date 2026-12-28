/**
 * What went wrong in a circuit the learner wired, and where: one mistake at a time, the one to fix first.
 * Pure, on top of `simulate`: the simulator says what the current does, this says why it does not do
 * what the task asked for.
 */
import { holePosition, parseHole, stripKey } from "./breadboard";
import { buildNetlist, isWireLike } from "./netlist";
import { holePath, simulate } from "./simulate";
import type { BoardLayout, Build, HoleId, Part, SimResult } from "./types";

export type BuildFaultKind =
  /** + and − are joined with nothing in between. */
  | "short"
  /** An LED took too much current. */
  | "burnt"
  /** An LED sits the wrong way round for its wires. */
  | "reversed"
  /** An end sits in the right lettered row, but in another column: rows are not joined. */
  | "row"
  /** An end sits in the right column, but across the centre gap. */
  | "gap"
  /** The loop is not closed. */
  | "open"
  /** The current has a way round the LED, so the LED stays dark. */
  | "bypass";

export interface BuildFault {
  kind: BuildFaultKind;
  /**
   * Where to look. short: the path from + to −; row and gap: the misplaced end, then the leg it missed;
   * open: the two sides of the break, or none when it has no single place; the rest: the LED's legs.
   */
  holes: HoleId[];
  /** The part the fault is about, when it is about one. */
  partId?: string;
}

export interface BuildVerdict {
  lit: number;
  sim: SimResult;
  /** Null when the build does what was asked. */
  fault: BuildFault | null;
}

/**
 * Powers the build and names its first mistake. `lit` is how many LEDs have to light. Spare parts that
 * change nothing are no mistake. `preset` parts came with the task, so a near miss always has at least
 * one end the learner placed.
 */
export function judgeBuild(build: Build, layout: BoardLayout, { lit: goal = 1, preset = [] }: { lit?: number; preset?: readonly string[] } = {}): BuildVerdict {
  const sim = simulate(build, layout);
  const leds = build.parts.filter((p) => p.kind === "led");
  const lit = leds.filter((p) => sim.parts[p.id]?.state === "ok").length;
  return { lit, sim, fault: findFault(build, layout, sim, leds, lit >= goal, goal, preset) };
}

function findFault(build: Build, layout: BoardLayout, sim: SimResult, leds: Part[], enough: boolean, goal: number, preset: readonly string[]): BuildFault | null {
  const short = shortPath(build, layout, sim);
  if (short) return { kind: "short", holes: short };
  const ledIn = (state: "burnt" | "reversed") => leds.find((p) => sim.parts[p.id]?.state === state);
  const burnt = ledIn("burnt");
  if (burnt) return { kind: "burnt", partId: burnt.id, holes: holesOf(burnt) };
  if (enough) return null;
  const reversed = ledIn("reversed");
  if (reversed) return { kind: "reversed", partId: reversed.id, holes: holesOf(reversed) };

  const { rootOf } = buildNetlist(build, layout);
  const dark = leds.filter((p) => sim.parts[p.id]?.state === "off");
  const skipped = dark.find((p) => rootOf(p.pins.anode!) === rootOf(p.pins.cathode!));
  if (skipped) return { kind: "bypass", partId: skipped.id, holes: holesOf(skipped) };

  const near = nearMiss(build, layout, goal, preset);
  if (near) return near;
  const open = sim.faults.find((f) => f.kind === "open");
  if (open) return { kind: "open", holes: open.gap ? [...open.gap] : [], ...(open.gap ? {} : { partId: open.partIds.find((id) => leds.some((l) => l.id === id)) }) };
  // The loop is closed and nothing is broken, yet too little current goes through the LED.
  return dark[0] ? { kind: "bypass", partId: dark[0].id, holes: holesOf(dark[0]) } : { kind: "open", holes: [] };
}

const holesOf = (part: Part) => Object.values(part.pins).filter((h): h is HoleId => h !== null);

/** The bare way from + to −, also on a cell too weak for the simulator to call it a short. */
function shortPath(build: Build, layout: BoardLayout, sim: SimResult): HoleId[] | null {
  const strong = sim.faults.find((f) => f.kind === "short");
  if (strong) return strong.path;
  const { rootOf, placed } = buildNetlist(build, layout);
  for (const supply of build.parts) {
    if (supply.kind !== "supply") continue;
    const [plus, minus] = [supply.pins["+"], supply.pins["-"]];
    if (!plus || !minus || rootOf(plus) !== rootOf(minus)) continue;
    const links = build.parts.flatMap((p): [HoleId, HoleId][] => (placed.has(p.id) && isWireLike(p) ? [[p.pins.a!, p.pins.b!]] : []));
    return holePath(plus, minus, links);
  }
  return null;
}

/**
 * Two ends that hang loose and missed each other by a rule of the board: the same lettered row in another
 * column, or the same column across the gap. A pair that would light the LED once joined comes first,
 * then the nearest one.
 */
function nearMiss(build: Build, layout: BoardLayout, goal: number, preset: readonly string[]): BuildFault | null {
  const inStrip = new Map<string, number>();
  for (const part of build.parts) for (const hole of holesOf(part)) inStrip.set(stripKey(hole), (inStrip.get(stripKey(hole)) ?? 0) + 1);
  const loose = build.parts.flatMap((part) =>
    holesOf(part).flatMap((hole) => {
      const at = parseHole(hole);
      return at?.area === "main" && inStrip.get(stripKey(hole)) === 1 ? [{ part, hole, at }] : [];
    }),
  );
  const found: { fault: BuildFault; lights: boolean; distance: number }[] = [];
  for (const end of loose) {
    if (preset.includes(end.part.id)) continue;
    for (const leg of loose) {
      // Two wires that miss each other are told from the wire's side only once.
      if (leg.part.id === end.part.id || (leg.part.kind === "wire" && end.part.kind !== "wire")) continue;
      const kind = leg.at.column === end.at.column ? "gap" : leg.at.row === end.at.row ? "row" : null;
      if (!kind) continue;
      const [a, b] = [holePosition(end.hole, layout)!, holePosition(leg.hole, layout)!];
      const joined = { parts: [...build.parts, { id: "joined", kind: "wire" as const, pins: { a: end.hole, b: leg.hole }, props: {} }] };
      const after = simulate(joined, layout);
      const lights = build.parts.filter((p) => p.kind === "led" && after.parts[p.id]?.state === "ok").length >= goal;
      found.push({ fault: { kind, holes: [end.hole, leg.hole], partId: end.part.id }, lights, distance: Math.hypot(a.x - b.x, a.y - b.y) });
    }
  }
  found.sort((a, b) => Number(b.lights) - Number(a.lights) || a.distance - b.distance);
  return found[0]?.fault ?? null;
}
