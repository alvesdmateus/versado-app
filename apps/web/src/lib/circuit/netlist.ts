/**
 * Netlist: which holes are electrically joined before any component is solved. Holes on one strip
 * (a–e or f–j of a column, a whole rail line) share a clip; ideal wires, closed switches and pressed
 * buttons join the strips at their two pins. Everything else is left to the solver.
 */
import { allHoles, holeExists, parseHole, stripKey } from "./breadboard";
import { PART_PINS, type BoardLayout, type Build, type HoleId, type Part } from "./types";

/** Union-find keyed by strings (strip keys and off-board pin ids). */
export class StringUnionFind {
  private parent = new Map<string, string>();

  find(x: string): string {
    let root = x;
    for (;;) {
      const p = this.parent.get(root);
      if (p === undefined) {
        this.parent.set(root, root);
        break;
      }
      if (p === root) break;
      root = p;
    }
    let cur = x;
    while (cur !== root) {
      const next = this.parent.get(cur)!;
      this.parent.set(cur, root);
      cur = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

/** Parts that act as a 0 Ω link between their two pins in the current state. */
export function isWireLike(part: Part): boolean {
  const props = part.props ?? {};
  if (part.kind === "wire") return true;
  if (part.kind === "switch") return (props.closed ?? 0) >= 0.5;
  if (part.kind === "button") return (props.pressed ?? 0) >= 0.5;
  return false;
}

/** Every pin of the part placed in a hole that exists on this layout, or null if any is missing. */
export function placedPins(part: Part, layout: BoardLayout): Record<string, HoleId> | null {
  const names = PART_PINS[part.kind];
  if (!names) return null;
  const out: Record<string, HoleId> = {};
  for (const name of names) {
    const hole = part.pins?.[name];
    if (typeof hole !== "string" || !holeExists(hole, layout)) return null;
    out[name] = hole;
  }
  return out;
}

export interface Netlist {
  /** Holes joined by strips, rails and wire-like parts, each net once (layout holes, then off-board pins). */
  nets: HoleId[][];
  /** Fully placed parts by id → pin → hole. Parts missing from here are "unplaced". */
  placed: Map<string, Record<string, HoleId>>;
  /** Net id of a hole (stable within one simulation). */
  rootOf(hole: HoleId): string;
}

export function buildNetlist(build: Build, layout: BoardLayout): Netlist {
  const uf = new StringUnionFind();
  const placed = new Map<string, Record<string, HoleId>>();
  const parts = Array.isArray(build?.parts) ? build.parts : [];
  const extraHoles: HoleId[] = [];

  for (const part of parts) {
    if (!part || typeof part.id !== "string") continue;
    for (const hole of Object.values(part.pins ?? {})) {
      if (typeof hole === "string" && parseHole(hole)?.area === "pin") extraHoles.push(hole);
    }
    const pins = placedPins(part, layout);
    if (!pins) continue;
    placed.set(part.id, pins);
    if (isWireLike(part)) {
      // Wire-like parts (wire, switch, button) all use pins "a" and "b".
      uf.union(stripKey(pins.a!), stripKey(pins.b!));
    }
  }

  const rootOf = (hole: HoleId) => uf.find(stripKey(hole));
  const byRoot = new Map<string, HoleId[]>();
  const seen = new Set<HoleId>();
  for (const hole of [...allHoles(layout), ...extraHoles]) {
    if (seen.has(hole)) continue;
    seen.add(hole);
    const root = rootOf(hole);
    const list = byRoot.get(root);
    if (list) list.push(hole);
    else byRoot.set(root, [hole]);
  }
  return { nets: [...byRoot.values()], placed, rootOf };
}
