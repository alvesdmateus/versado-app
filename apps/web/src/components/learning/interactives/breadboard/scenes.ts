/**
 * The breadboard board's builds, one builder per lesson mode (`stage2Exploration.fixed.mode`).
 * Contract: the header of `apps/api/src/content/electronics.ts` (the source of truth).
 *
 * Each mode builds:
 * - its Stage-2 bench from the lesson's controls (`outWire`, `flip`, `column`/`row`, `closed`/`side`);
 * - its working build (Stage 1 anchoring, Stage 4);
 * - one board per MISS CODE for a pick-a-board gate (0 = the working build; 1 open, 2 oneWire,
 *   3 sameEnd, 4 reversed, 6 row, 7 gap, 8 bypass, …), shuffled by `target.seed`.
 *
 * Chapter 1 (modes 0–3) runs on a coin cell: `supply { volts: fixed.volts ?? 3, ohms: fixed.cellOhms ?? 50 }`.
 * Its internal resistance is what keeps a bare LED alive, so chapter 1 needs no resistor yet.
 * LED legs sit one hole apart (the workbench footprint): the content's anode hole is kept (a5, c5) and
 * the cathode takes the next column.
 *
 * Modes 4–16 (chapters 2–4) are not built yet: `modeDef` returns undefined and the board draws an
 * empty bench.
 */
import type { BoardLayout, Build, HoleId, Part } from "@/lib/circuit";
import type { PlaceableKind } from "./geometry";
import type { Values, Verdict } from "../types";

/** Tray kind codes (`KIND_CODES[i]`), kept for the open-workbench story. */
export const KIND_CODES: readonly PlaceableKind[] = ["led", "resistor", "switch", "button", "buzzer", "potentiometer"];

export type VerdictKind = NonNullable<Verdict["kind"]>;

/** Miss code → the content's `byKind` name (code 5 is reserved, 0 is the working build). */
export const MISS_KINDS: Readonly<Record<number, VerdictKind>> = {
  1: "open",
  2: "oneWire",
  3: "sameEnd",
  4: "reversed",
  6: "row",
  7: "gap",
  8: "bypass",
  9: "parallel",
  10: "bare",
  11: "outerLegs",
  12: "wiperOnly",
  13: "wrongPin",
  14: "noGround",
};

/** What a board is meant to show under the simulator. */
export type Expect = "lit" | "open" | "reversed" | "bypass" | "off";

export interface Scene {
  layout: BoardLayout;
  build: Build;
  /** Wires drawn lifted off the board and left out of the circuit (a loose end). */
  loose: string[];
  /** Wire that swings into place during Stage 1, closing the loop. */
  closing?: string;
  /** Holes whose strip glows (the free end the learner is moving). */
  glow: HoleId[];
  expect: Expect;
}

/** Scene context: the lesson's fixed parameters plus the target's context keys (side, closed, …). */
export interface Ctx {
  fixed: Record<string, number>;
  target: Values;
}

export interface ModeDef {
  /** The gate's kind for a target that names `answer` (or `build`). */
  gate: "board" | "outcome";
  /** Pick-a-board: miss codes in content order. Pick-an-outcome: the outcome values. */
  options: readonly number[];
  /** Outcome gates: the target key that holds the answer. */
  answerKey?: string;
  /** Outcome gates: `learn` i18n keys for the options, by value. */
  optionKeys?: Readonly<Record<number, string>>;
  /** Outcome gates: the misconception a wrong option names, by value. */
  outcomeKinds?: Readonly<Record<number, VerdictKind>>;
  /** Stage-2 bench from the lesson's control values. */
  bench(values: Values, ctx: Ctx): Scene;
  /** The working build (Stage 1, Stage 4). */
  working(ctx: Ctx): Scene;
  /** A gate board for a miss code; undefined for a code the mode does not offer. */
  board?(code: number, ctx: Ctx): Scene | undefined;
  /** Outcome gates: the build before (closed) and after the change the learner predicts. */
  outcome?(ctx: Ctx, after: boolean): Scene;
}

// ── Parts ───────────────────────────────────────────────────────────────

/** The coin cell (chapter 1): 3 V behind 50 Ω of internal resistance unless the lesson says otherwise. */
function cell(fixed: Record<string, number>): Part {
  return { id: "bat", kind: "supply", pins: { "+": "bat.+", "-": "bat.-" }, props: { volts: fixed.volts ?? 3, ohms: fixed.cellOhms ?? 50 } };
}
/** A jumper from a battery terminal (end a) to a hole (end b): Stage 1 and loose ends lift end b. */
const lead = (id: string, terminal: "bat.+" | "bat.-", hole: HoleId): Part => ({ id, kind: "wire", pins: { a: terminal, b: hole }, props: {} });
const led = (anode: HoleId, cathode: HoleId, color = 0): Part => ({ id: "led1", kind: "led", pins: { anode, cathode }, props: { color } });
const toggle = (a: HoleId, b: HoleId, closed: number): Part => ({ id: "sw1", kind: "switch", pins: { a, b }, props: { closed: closed ? 1 : 0 } });

function layoutOf(fixed: Record<string, number>, columns: number): BoardLayout {
  return { columns: fixed.columns ?? columns, rails: fixed.rails === 1 };
}

function scene(ctx: Ctx, columns: number, parts: Part[], expect: Expect, extra: Partial<Scene> = {}): Scene {
  return { layout: layoutOf(ctx.fixed, columns), build: { parts: [cell(ctx.fixed), ...parts] }, loose: [], glow: [], expect, ...extra };
}

// ── Mode 0 · loop / mode 1 · polarity ───────────────────────────────────
// LED a5 (anode) / a6; + lead to c5, return lead from e6 to −. Both modes share the board.

const LOOP_COLUMNS = 10;

function loopScene(ctx: Ctx, opts: { out?: boolean; back?: boolean; flip?: boolean; code?: number }): Scene {
  const { out = true, back = true, flip = false, code = 0 } = opts;
  const parts: Part[] = [code === 4 || flip ? led("a6", "a5") : led("a5", "a6"), lead("w+", "bat.+", "c5")];
  if (code === 1) parts.push(lead("w-", "bat.-", "e9")); // return end in a dead strip
  else if (code === 3) parts.push(lead("w-", "bat.+", "e6")); // both leads on +
  else if (code !== 2) parts.push(lead("w-", "bat.-", "e6")); // 2: no return lead
  const loose = [...(out ? [] : ["w+"]), ...(back || code === 2 ? [] : ["w-"])];
  const expect: Expect =
    loose.length > 0 || code === 1 || code === 2 || code === 3 ? "open" : code === 4 || flip ? "reversed" : "lit";
  return scene(ctx, LOOP_COLUMNS, parts, expect, { loose, closing: code === 0 && loose.length === 0 ? "w-" : undefined });
}

const loopMode: ModeDef = {
  gate: "board",
  options: [0, 2, 1, 3],
  bench: (v, ctx) => loopScene(ctx, { out: v.outWire !== 0, back: v.backWire === 1 }),
  working: (ctx) => loopScene(ctx, {}),
  board: (code, ctx) => ([0, 1, 2, 3].includes(code) ? loopScene(ctx, { code }) : undefined),
};

const polarityMode: ModeDef = {
  gate: "board",
  options: [0, 4, 3],
  bench: (v, ctx) => loopScene(ctx, { flip: v.flip === 1 }),
  working: (ctx) => loopScene(ctx, {}),
  board: (code, ctx) => ([0, 3, 4].includes(code) ? loopScene(ctx, { code }) : undefined),
};

// ── Mode 2 · strips ─────────────────────────────────────────────────────
// LED c5 (anode) / c6, return lead e6 → −; the + lead's free end sits at (column, row).
// target.side = 1 mirrors everything below the gap: LED h5/h6, return lead f6.

export const ROWS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"] as const;
/** Column of the LED's long leg in the strips lesson (practice targets name it). */
export const STRIP_COLUMN = 5;

function stripRows(side: number) {
  return side === 1 ? { led: "h", back: "f", top: "j", across: "c" } : { led: "c", back: "e", top: "a", across: "h" };
}

/** The strips board with the + lead's free end in `end`; `bypass` turns the LED into one strip. */
function stripScene(ctx: Ctx, end: HoleId, opts: { bypass?: boolean; glow?: boolean } = {}): Scene {
  const side = ctx.target.side === 1 ? 1 : 0;
  const r = stripRows(side);
  const c = STRIP_COLUMN;
  const parts: Part[] = opts.bypass
    ? // Both legs in column 5 (b5/c5 or i5/h5), the return lead in the same strip: current skips the LED.
      [led(`${side ? "i" : "b"}${c}`, `${r.led}${c}`), lead("w+", "bat.+", end), lead("w-", "bat.-", `${r.back}${c}`)]
    : [led(`${r.led}${c}`, `${r.led}${c + 1}`), lead("w+", "bat.+", end), lead("w-", "bat.-", `${r.back}${c + 1}`)];
  const lit = !opts.bypass && sameStrip(end, `${r.led}${c}`);
  return scene(ctx, LOOP_COLUMNS, parts, opts.bypass ? "bypass" : lit ? "lit" : "open", { glow: opts.glow ? [end] : [] });
}

/** Holes a–e of a column are one strip, f–j another. */
export function sameStrip(a: HoleId, b: HoleId): boolean {
  const pa = /^([a-j])(\d+)$/.exec(a);
  const pb = /^([a-j])(\d+)$/.exec(b);
  if (!pa || !pb) return false;
  return pa[2] === pb[2] && pa[1]! <= "e" === pb[1]! <= "e";
}

/** The free end's hole for the strips lesson's column (1..) and row (0..9 = a..j) values. */
export function endHole(column: number, row: number, columns = LOOP_COLUMNS): HoleId {
  const c = Math.min(columns, Math.max(1, Math.round(column)));
  const r = ROWS[Math.min(9, Math.max(0, Math.round(row)))]!;
  return `${r}${c}`;
}

/** The LED long leg's hole on the strips board (the strip a correct end must share). */
export function stripTarget(target: Values): HoleId {
  return `${stripRows(target.side === 1 ? 1 : 0).led}${STRIP_COLUMN}`;
}

const stripsMode: ModeDef = {
  gate: "board",
  options: [0, 6, 7, 8],
  bench: (v, ctx) => stripScene(ctx, endHole(v.column ?? 2, v.row ?? 0, ctx.fixed.columns), { glow: true }),
  working: (ctx) => stripScene(ctx, `${stripRows(ctx.target.side === 1 ? 1 : 0).top}${STRIP_COLUMN}`),
  board(code, ctx) {
    const r = stripRows(ctx.target.side === 1 ? 1 : 0);
    const c = STRIP_COLUMN;
    if (code === 0) return stripScene(ctx, `${r.top}${c}`);
    if (code === 6) return stripScene(ctx, `${r.led}${c - 2}`); // the LED leg's row, two columns off
    if (code === 7) return stripScene(ctx, `${r.across}${c}`); // the right column, across the gap
    if (code === 8) return stripScene(ctx, `${r.top}${c}`, { bypass: true });
    return undefined;
  },
};

// ── Mode 3 · switch ─────────────────────────────────────────────────────
// + lead to b3, return lead from e6. Side 0: switch a3–a5 then LED c5/c6. Side 1: LED c3/c4 then
// switch a4–a6. The LED and the switch trade places; the leads never move.

function switchScene(ctx: Ctx, side: number, closed: number): Scene {
  const parts: Part[] =
    side === 1
      ? [led("c3", "c4"), toggle("a4", "a6", closed)]
      : [toggle("a3", "a5", closed), led("c5", "c6")];
  parts.push(lead("w+", "bat.+", "b3"), lead("w-", "bat.-", "e6"));
  return scene(ctx, 12, parts, closed ? "lit" : "off", { closing: closed ? "w-" : undefined });
}

const switchMode: ModeDef = {
  gate: "outcome",
  options: [0, 1, 0.5],
  answerKey: "brightness",
  optionKeys: { 0: "lesson.choice.breadboard.out", 1: "lesson.choice.breadboard.lit", 0.5: "lesson.choice.breadboard.dim" },
  outcomeKinds: { 1: "plusOnly", 0.5: "usedUp" },
  bench: (v, ctx) => switchScene(ctx, v.side === 1 ? 1 : 0, v.closed === 0 ? 0 : 1),
  working: (ctx) => switchScene(ctx, 0, 1),
  outcome: (ctx, after) => switchScene(ctx, ctx.target.side === 1 ? 1 : 0, after ? (ctx.target.closed ?? 0) : 1),
};

const MODES: Readonly<Record<number, ModeDef>> = { 0: loopMode, 1: polarityMode, 2: stripsMode, 3: switchMode };

/** Modes the board builds today (chapters 2–4, modes 4–16, are still to do). */
export const BUILT_MODES = Object.keys(MODES).map(Number);

export function modeDef(mode: number | undefined): ModeDef | undefined {
  return MODES[mode ?? 0];
}

// ── Gates ───────────────────────────────────────────────────────────────

/** Deterministic shuffle (Fisher–Yates on a small LCG), so a seed always gives the same order. */
export function shuffle<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  let s = (Math.imul(Math.trunc(seed) + 1, 2654435761) >>> 0) || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** The miss codes of a pick-a-board gate in board order (A, B, …); empty when the mode has none. */
export function gateCodes(mode: number | undefined, target: Values): number[] {
  const def = modeDef(mode);
  if (!def || def.gate !== "board") return [];
  return shuffle(def.options, target.seed ?? 0);
}

/** What kind of Stage-3 item a target is, for a mode. */
export type GateKind = "board" | "outcome" | "strip" | "build" | "none";

export function gateKind(mode: number | undefined, target: Values): GateKind {
  const def = modeDef(mode);
  if (!def) return "none";
  if (target.build === 1) return "build";
  if (mode === 2 && target.column !== undefined) return "strip";
  if (def.gate === "outcome" && def.answerKey && target[def.answerKey] !== undefined) return "outcome";
  if (def.gate === "board") return "board";
  return "none";
}
