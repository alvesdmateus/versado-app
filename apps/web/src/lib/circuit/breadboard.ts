/**
 * Breadboard geometry and built-in connectivity, shared by the simulator and the workbench board.
 * Grid coordinates are in hole pitches (one hole = 1 unit); the board scales them to pixels.
 */
import type { BoardLayout, HoleId } from "./types";

export const MAIN_ROWS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"] as const;
export type MainRow = (typeof MAIN_ROWS)[number];
export const RAIL_LINES = ["+T", "-T", "+B", "-B"] as const;
export type RailLine = (typeof RAIL_LINES)[number];

export type ParsedHole =
  | { area: "main"; row: MainRow; column: number }
  | { area: "rail"; line: RailLine; column: number }
  | { area: "pin"; partId: string; pin: string };

export function parseHole(id: HoleId): ParsedHole | null {
  const rail = /^([+-][TB])(\d+)$/.exec(id);
  if (rail) return { area: "rail", line: rail[1] as RailLine, column: Number(rail[2]) };
  const main = /^([a-j])(\d+)$/.exec(id);
  if (main) return { area: "main", row: main[1] as MainRow, column: Number(main[2]) };
  const dot = id.indexOf(".");
  if (dot > 0) return { area: "pin", partId: id.slice(0, dot), pin: id.slice(dot + 1) };
  return null;
}

/** Whether the hole exists on this layout (off-board pins always exist). */
export function holeExists(id: HoleId, layout: BoardLayout): boolean {
  const h = parseHole(id);
  if (!h) return false;
  if (h.area === "pin") return true;
  if (h.column < 1 || h.column > layout.columns) return false;
  return h.area === "main" || layout.rails;
}

/**
 * Key of the strip a hole belongs to before any part or wire is added: holes with the same key are
 * joined by the board's metal clips. a–e of a column share one strip, f–j another, each rail line one.
 */
export function stripKey(id: HoleId): string {
  const h = parseHole(id);
  if (!h) return id;
  if (h.area === "rail") return `rail:${h.line}`;
  if (h.area === "main") return `col:${h.column}:${MAIN_ROWS.indexOf(h.row) < 5 ? "top" : "bottom"}`;
  return id;
}

/** Every hole of the layout, rails first (top), main area, rails (bottom). */
export function allHoles(layout: BoardLayout): HoleId[] {
  const holes: HoleId[] = [];
  const cols = Array.from({ length: layout.columns }, (_, i) => i + 1);
  if (layout.rails) for (const line of ["+T", "-T"] as const) for (const c of cols) holes.push(`${line}${c}`);
  for (const row of MAIN_ROWS) for (const c of cols) holes.push(`${row}${c}`);
  if (layout.rails) for (const line of ["+B", "-B"] as const) for (const c of cols) holes.push(`${line}${c}`);
  return holes;
}

/**
 * Grid position of a board hole in hole pitches: x = column, y grows downward. Rails sit above and
 * below the main area with a one-pitch margin; the centre gap between e and f is two pitches.
 * Returns null for off-board pins (the board places those itself).
 */
export function holePosition(id: HoleId, layout: BoardLayout): { x: number; y: number } | null {
  const h = parseHole(id);
  if (!h || h.area === "pin") return null;
  const top = layout.rails ? 3 : 0; // two rail lines + one pitch margin
  if (h.area === "main") {
    const r = MAIN_ROWS.indexOf(h.row);
    return { x: h.column, y: top + r + (r >= 5 ? 1 : 0) };
  }
  const lineY: Record<RailLine, number> = { "+T": 0, "-T": 1, "+B": top + 12, "-B": top + 13 };
  return { x: h.column, y: lineY[h.line] };
}
