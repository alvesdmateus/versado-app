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
 * LED legs sit one hole apart (the workbench footprint). `target.turned = 1` turns the battery round
 * (+ at the bottom), the reviews' and the last practice item's variation.
 *
 * Chapter 2 (mode 4 on) runs on a stiff 5 V supply joined to the top rails, so a bare LED burns.
 *
 * Modes 9–16 are not built yet: `modeDef` returns undefined and the board draws an
 * empty bench.
 */
import { LED_COLORS, LED_RATED_AMPS, simulate, type BoardLayout, type Build, type HoleId, type Part } from "@/lib/circuit";
import { closeUp, OX, P, railsCloseUp, type PlaceableKind } from "./geometry";
import type { CurrentGoal, PushShare } from "./layers";
import type { Frame } from "./Workbench";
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
export type Expect = "lit" | "open" | "reversed" | "bypass" | "burnt" | "off";

export interface Scene {
  layout: BoardLayout;
  build: Build;
  /** Wires drawn lifted off the board and left out of the circuit (a loose end); any other part is pulled right out. */
  loose: string[];
  /** Holes whose strip glows (the free end the learner is moving). */
  glow: HoleId[];
  expect: Expect;
  /** Wires that show their current as a number. */
  meters?: string[];
  /** The current those wires should carry. */
  goal?: CurrentGoal;
  /** The current at both ends of the knob's turn (A), for boards that turn their own knob. */
  range?: [number, number];
  /** How the supply's push is shared between the LED and the resistor. */
  share?: PushShare;
}

/** Scene context: the lesson's fixed parameters plus the target's context keys (side, closed, …). */
export interface Ctx {
  fixed: Record<string, number>;
  target: Values;
}

/** A bench the learner wires themselves. At most two kinds of thing to place, the wire included. */
export interface FreeBench {
  layout: BoardLayout;
  /** What the task puts on the board; it cannot be moved. */
  build: Build;
  tray: readonly PlaceableKind[];
  wires: boolean;
  /** Props of the parts in the tray. */
  defaults?: Partial<Record<PlaceableKind, Record<string, number>>>;
  meters?: string[];
}

/** One frame of a demonstration (Stage 1, or a guided build): the scene and how far each wire is in. */
export interface Moment {
  scene: Scene;
  /**
   * Wires on their way in or out: 0 hanging, 1 seated. An LED turning round in place: 0 edge on, 1 seated;
   * with `drop`, coming down from above instead.
   */
  loose?: { wireId: string; t: number; drop?: boolean }[];
  /** How far the plastic has turned see-through, 0 → 1: the clips under the holes appear, left to right. */
  xray?: number;
  /** The instant before an overloaded LED burns out: dots racing, LED flaring. */
  surge?: boolean;
}

export interface ModeDef {
  /** What the camera frames on every stage of the lesson; absent: the whole board at full height. */
  frame?: Frame;
  /** Print the row letters and column numbers, and show the clips once a gate powers up. */
  grid?: boolean;
  /** Stage 1's silent film, 0 → 1: it has to show what the caption says. */
  anchor(t: number, ctx: Ctx): Moment;
  /** Guided build (practice), 0 → 1: the system does it, ending on the solved bench. */
  demo?(t: number, ctx: Ctx): Moment;
  /** The gate's kind for a target that names `answer` (or `build`). */
  gate: "board" | "outcome" | "value";
  /** Pick-a-board: miss codes in content order. Pick-an-outcome: the outcome values. */
  options: readonly number[];
  /** Outcome gates: the target key that holds the answer. */
  answerKey?: string;
  /** Outcome gates: `learn` i18n keys for the options, by value; the words depend on the change the target makes. */
  optionKeys?(target: Values): Readonly<Record<number, string>>;
  /** Outcome gates: the misconception a wrong option names, by value. */
  outcomeKinds?: Readonly<Record<number, VerdictKind>>;
  /** Dots of an open loop stand still in every wire (the lesson is that the whole ring stops). */
  frozen?: boolean;
  /** The resistors the lesson's box holds: its `ohms` control is a rail with one stop for each. */
  stops?: readonly number[];
  /** Outcome gates that keep both states in view: the build before the change, and after it. */
  compare?(ctx: Ctx): [Scene, Scene];
  /** Stage 4 shows two builds, one under the other, each beside the formula's word for it. */
  pair?(ctx: Ctx): [Scene, Scene];
  /** Value gates: the build with the learner's answer fitted (none picked yet: the place is empty). */
  fitted?(answer: number | undefined, ctx: Ctx): Scene;
  /** Stage-2 bench from the lesson's control values. */
  bench(values: Values, ctx: Ctx): Scene;
  /** The working build (Stage 1, Stage 4). */
  working(ctx: Ctx): Scene;
  /** A gate board for a miss code; undefined for a code the mode does not offer. */
  board?(code: number, ctx: Ctx): Scene | undefined;
  /** Outcome gates: the build before (closed) and after the change the learner predicts. */
  outcome?(ctx: Ctx, after: boolean): Scene;
  /** Tasks with `build: 2`: the board the learner starts wiring from. */
  free?(ctx: Ctx): FreeBench;
}

// ── Parts ───────────────────────────────────────────────────────────────

/** The coin cell (chapter 1): 3 V behind 50 Ω of internal resistance unless the lesson says otherwise. */
function cell({ fixed, target }: Ctx): Part {
  const props: Record<string, number> = { volts: fixed.volts ?? 3, ohms: fixed.cellOhms ?? 50 };
  if (target.turned === 1) props.turned = 1;
  return { id: "bat", kind: "supply", pins: { "+": "bat.+", "-": "bat.-" }, props };
}

/** Progress of one beat of a demonstration: 0 before `from`, 1 after `to`, eased between. */
const beat = (t: number, from: number, to: number) => {
  const k = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return k * k * (3 - 2 * k);
};
/** A jumper from a battery terminal (end a) to a hole (end b): Stage 1 and loose ends lift end b. */
const lead = (id: string, terminal: "bat.+" | "bat.-", hole: HoleId): Part => ({ id, kind: "wire", pins: { a: terminal, b: hole }, props: {} });
const led = (anode: HoleId, cathode: HoleId, id = "led1"): Part => ({ id, kind: "led", pins: { anode, cathode }, props: {} });
/** `tilt` (films only) poses the lever between down (0) and up (1). */
const toggle = (a: HoleId, b: HoleId, closed: number, tilt?: number): Part => ({ id: "sw1", kind: "switch", pins: { a, b }, props: { closed: closed ? 1 : 0, ...(tilt === undefined ? {} : { tilt }) } });

function layoutOf(fixed: Record<string, number>, columns: number): BoardLayout {
  return { columns: fixed.columns ?? columns, rails: fixed.rails === 1 };
}

function scene(ctx: Ctx, columns: number, parts: Part[], expect: Expect, extra: Partial<Scene> = {}): Scene {
  return { layout: layoutOf(ctx.fixed, columns), build: { parts: [cell(ctx), ...parts.map((p) => (p.kind === "led" ? { ...p, props: { color: ctx.fixed.color ?? 0 } } : p))] }, loose: [], glow: [], expect, ...extra };
}

/** A working scene with the parts the learner has to place taken out. */
function preset(s: Scene, missing: readonly string[], bench: Pick<FreeBench, "tray" | "wires" | "defaults">): FreeBench {
  return { layout: s.layout, build: { parts: s.build.parts.filter((p) => !missing.includes(p.id)) }, meters: s.meters, ...bench };
}

// ── Mode 0 · loop / mode 1 · polarity ───────────────────────────────────
// LED a3 / a4; the battery's top terminal goes to c3, its bottom one to e4. With the battery the usual
// way up the anode is a3; turned round (+ at the bottom) it is a4. Both modes share the board.

const LOOP_COLUMNS = 10;
/** Outer height of the close-up lessons: the camera frames the battery and the top strips only. */
const CLOSE_UP: Frame = { height: 256, focus: closeUp(7) };
/** The LED lesson looks at the legs: only the strips in use, and tighter still on the gate's small boards. */
const LED_CLOSE_UP: Frame = { height: 256, focus: closeUp(6.5, 5.7), gate: closeUp(4.6, 5.5) };

function loopScene(ctx: Ctx, opts: { out?: boolean; back?: boolean; flip?: boolean; code?: number }): Scene {
  const { out = true, back = true, flip = false, code = 0 } = opts;
  const turned = ctx.target.turned === 1;
  const anodeLeft = turned === (code === 4 || flip);
  const [plus, minus, dead] = turned ? ["e4", "c3", "c6"] : ["c3", "e4", "e6"];
  const parts: Part[] = [anodeLeft ? led("a3", "a4") : led("a4", "a3"), lead("w+", "bat.+", plus!)];
  if (code === 1) parts.push(lead("w-", "bat.-", dead!)); // return end in a dead strip
  else if (code === 3) parts.push(lead("w-", "bat.+", minus!)); // both leads on +
  else if (code !== 2) parts.push(lead("w-", "bat.-", minus!)); // 2: no return lead
  const loose = [...(out ? [] : ["w+"]), ...(back || code === 2 ? [] : ["w-"])];
  const expect: Expect =
    loose.length > 0 || code === 1 || code === 2 || code === 3 ? "open" : code === 4 || flip ? "reversed" : "lit";
  return scene(ctx, LOOP_COLUMNS, parts, expect, { loose });
}

const loopMode: ModeDef = {
  frame: CLOSE_UP,
  // The loop runs, the return wire lifts out (dots stop, LED dark), then it goes back in.
  anchor: (t, ctx) => ({ scene: loopScene(ctx, {}), loose: [{ wireId: "w-", t: t < 0.6 ? 1 - beat(t, 0.3, 0.42) : beat(t, 0.68, 0.8) }] }),
  // One wire, then the other.
  demo: (t, ctx) => ({ scene: loopScene(ctx, {}), loose: [{ wireId: "w+", t: beat(t, 0.08, 0.35) }, { wireId: "w-", t: beat(t, 0.45, 0.75) }] }),
  gate: "board",
  options: [0, 2, 1, 3],
  bench: (v, ctx) => loopScene(ctx, { out: v.outWire !== 0, back: v.backWire === 1 }),
  working: (ctx) => loopScene(ctx, {}),
  board: (code, ctx) => ([0, 1, 2, 3].includes(code) ? loopScene(ctx, { code }) : undefined),
  // The battery and the LED are there; both wires are the learner's.
  free: (ctx) => preset(loopScene(ctx, {}), ["w+", "w-"], { tray: [], wires: true }),
};

/** The LED sits the wrong way round (dots wait at its shut door), turns round in place and lights. */
function turnRound(ctx: Ctx, t: number): Moment {
  const k = beat(t, 0.35, 0.6);
  return { scene: loopScene(ctx, { flip: k < 0.5 }), loose: [{ wireId: "led1", t: Math.abs(Math.cos(Math.PI * k)) }] };
}

const polarityMode: ModeDef = {
  frame: LED_CLOSE_UP,
  anchor: (t, ctx) => turnRound(ctx, t),
  demo: (t, ctx) => turnRound(ctx, t),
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

/** The lesson's first try when the column is given: across the gap, so the row is still to find. */
export function stripStart(target: Values): number {
  return ROWS.indexOf(stripRows(target.side === 1 ? 1 : 0).across as (typeof ROWS)[number]);
}

/** The LED long leg's hole on the strips board (the strip a correct end must share). */
export function stripTarget(target: Values): HoleId {
  return `${stripRows(target.side === 1 ? 1 : 0).led}${STRIP_COLUMN}`;
}

const stripsMode: ModeDef = {
  // The whole board and its rails, low enough for the gate's answers to fit a small phone.
  frame: { height: 344 },
  grid: true,
  // The plastic turns see-through, the LED's legs grip two clips, then the wires grip the same ones.
  anchor(t, ctx) {
    const s = stripScene(ctx, `a${STRIP_COLUMN}`);
    const seated = beat(t, 0.4, 0.52);
    return {
      scene: { ...s, glow: seated === 1 ? [`c${STRIP_COLUMN}`, `c${STRIP_COLUMN + 1}`] : [] },
      xray: beat(t, 0.05, 0.35),
      loose: [{ wireId: "led1", t: seated, drop: true }, { wireId: "w+", t: beat(t, 0.6, 0.72) }, { wireId: "w-", t: beat(t, 0.76, 0.88) }],
    };
  },
  gate: "board",
  options: [0, 6, 7, 8],
  bench: (v, ctx) => stripScene(ctx, endHole(v.column ?? 2, v.row ?? 0, ctx.fixed.columns), { glow: true }),
  working: (ctx) => stripScene(ctx, `${stripRows(ctx.target.side === 1 ? 1 : 0).top}${STRIP_COLUMN}`),
  board(code, ctx) {
    const r = stripRows(ctx.target.side === 1 ? 1 : 0);
    const c = STRIP_COLUMN;
    const glow = true; // the clip under the wire's end shows after the check
    if (code === 0) return stripScene(ctx, `${r.top}${c}`, { glow });
    if (code === 6) return stripScene(ctx, `${r.led}${c - 2}`, { glow }); // the LED leg's row, two columns off
    if (code === 7) return stripScene(ctx, `${r.across}${c}`, { glow }); // the right column, across the gap
    if (code === 8) return stripScene(ctx, `${r.top}${c}`, { bypass: true, glow });
    return undefined;
  },
};

// ── Mode 3 · switch ─────────────────────────────────────────────────────
// + lead to b3, return lead from e6. Side 0: switch a3–a5 then LED c5/c6. Side 1: LED c3/c4 then
// switch a4–a6. The LED and the switch trade places; the leads never move.

function switchScene(ctx: Ctx, side: number, closed: number, tilt?: number): Scene {
  const parts: Part[] =
    side === 1
      ? [led("c3", "c4"), toggle("a4", "a6", closed, tilt)]
      : [toggle("a3", "a5", closed, tilt), led("c5", "c6")];
  parts.push(lead("w+", "bat.+", "b3"), lead("w-", "bat.-", "e6"));
  return scene(ctx, 12, parts, closed ? "lit" : "off");
}

const switchMode: ModeDef = {
  frame: CLOSE_UP,
  frozen: true,
  // The bridge lifts and the whole ring stops, then it comes down and everything runs again.
  anchor(t, ctx) {
    const tilt = t < 0.55 ? beat(t, 0.28, 0.4) : 1 - beat(t, 0.7, 0.82);
    return { scene: switchScene(ctx, 0, tilt === 0 ? 1 : 0, tilt) };
  },
  gate: "outcome",
  options: [1, 0, 0.5],
  answerKey: "brightness",
  optionKeys: (target): Record<number, string> =>
    target.closed === 1
      ? { 1: "lesson.choice.breadboard.lights", 0: "lesson.choice.breadboard.staysDark", 0.5: "lesson.choice.breadboard.dimly" }
      : { 1: "lesson.choice.breadboard.lit", 0: "lesson.choice.breadboard.out", 0.5: "lesson.choice.breadboard.dim" },
  // 1 when it opens, 0 when it closes: either way the switch was taken to matter on one side only.
  outcomeKinds: { 1: "plusOnly", 0: "plusOnly", 0.5: "usedUp" },
  bench: (v, ctx) => switchScene(ctx, v.side === 1 ? 1 : 0, v.closed === 0 ? 0 : 1),
  working: (ctx) => switchScene(ctx, 0, 1),
  outcome(ctx, after) {
    const to = ctx.target.closed === 1 ? 1 : 0;
    return switchScene(ctx, ctx.target.side === 1 ? 1 : 0, after ? to : 1 - to);
  },
};

// ── Chapter 2: 5 V on the top rails ─────────────────────────────────────
// The supply's leads go to the rails' first holes; every loop climbs back to the − rail, and that last
// wire ("back") carries the current's number.

const jumper = (id: string, a: HoleId, b: HoleId): Part => ({ id, kind: "wire", pins: { a, b }, props: {} });
const resistor = (id: string, a: HoleId, b: HoleId, ohms: number): Part => ({ id, kind: "resistor", pins: { a, b }, props: { ohms } });

/** A chapter-2 build: the stiff supply on the rails, plus the lesson's parts. */
function railScene(ctx: Ctx, parts: Part[], expect: Expect, extra: Partial<Scene> = {}): Scene {
  const supply: Part = { id: "bat", kind: "supply", pins: { "+": "bat.+", "-": "bat.-" }, props: { volts: ctx.fixed.volts ?? 5 } };
  const lit = parts.map((p) => (p.kind === "led" ? { ...p, props: { color: ctx.fixed.color ?? 2 } } : p));
  return {
    layout: { columns: ctx.fixed.columns ?? 16, rails: true },
    build: { parts: [supply, ...lit, lead("w+", "bat.+", "+T1"), lead("w-", "bat.-", "-T1")] },
    loose: [],
    glow: [],
    expect,
    meters: ["back"],
    ...extra,
  };
}

// ── Mode 4 · protect ────────────────────────────────────────────────────
// + rail → strip 2 → resistor → strip 5 → LED → strip 6 → − rail. Left out, a plain wire takes the
// resistor's place, so the loop still closes and the LED burns.

/** Outer height of chapter 2's close-ups. */
const RAILS_CLOSE_UP: Frame = { height: 256, focus: railsCloseUp(8) };
/** The same, with a rail under the board. */
const RAILS_AND_RAIL: Frame = { height: 304, focus: railsCloseUp(8), gutter: 48 };
const PROTECT_OHMS = 220;

/** `code`: 0 before the LED, 2 after it, or a miss code (8 both legs in one strip, 9 beside the LED, 10 left out). */
function protectScene(ctx: Ctx, code: number): Scene {
  const ohms = ctx.fixed.ohms ?? PROTECT_OHMS;
  const feed = jumper("feed", "+T2", "a2");
  if (code === 2) return railScene(ctx, [led("c2", "c3"), resistor("r1", "d3", "d6", ohms), feed, jumper("back", "a6", "-T6")], "lit");
  const loop = [led("d5", "d6"), feed];
  // Beside the LED: the return wire moves over so the resistor's far leg can share the short leg's side.
  if (code === 9) return railScene(ctx, [...loop, resistor("r1", "e5", "e8", ohms), jumper("link", "c2", "c5"), jumper("side", "b6", "b8"), jumper("back", "a8", "-T8")], "burnt");
  const back = jumper("back", "a6", "-T6");
  if (code === 8) return railScene(ctx, [...loop, resistor("r1", "b2", "d2", ohms), jumper("link", "e2", "e5"), back], "burnt");
  if (code === 10) return railScene(ctx, [...loop, jumper("link", "c2", "c5"), back], "burnt");
  return railScene(ctx, [...loop, resistor("r1", "c2", "c5", ohms), back], "lit");
}

/** The LED flares and burns with nothing in the way; both parts lift out; a resistor and a new LED come down. */
function rescue(ctx: Ctx, t: number): Moment {
  const out = 1 - beat(t, 0.5, 0.58);
  if (out > 0) {
    const lift = ["link", "led1"].map((wireId) => ({ wireId, t: out, drop: true }));
    return { scene: protectScene(ctx, 10), surge: t < 0.28, loose: out < 1 ? lift : undefined };
  }
  const down = beat(t, 0.6, 0.72);
  return { scene: protectScene(ctx, 0), loose: ["r1", "led1"].map((wireId) => ({ wireId, t: down, drop: true })) };
}

const protectMode: ModeDef = {
  frame: RAILS_CLOSE_UP,
  anchor: (t, ctx) => rescue(ctx, t),
  demo: (t, ctx) => rescue(ctx, t),
  gate: "board",
  options: [0, 10, 9, 8],
  // Exploring: 0 left out, 1 in the loop. Practice places it: 2 after the LED, or by miss code.
  bench: (v, ctx) => protectScene(ctx, v.resistor === 1 ? 0 : v.resistor || 10),
  working: (ctx) => protectScene(ctx, ctx.target.side === 1 ? 2 : 0),
  board: (code, ctx) => (code === 0 ? protectMode.working(ctx) : [8, 9, 10].includes(code) ? protectScene(ctx, code) : undefined),
  // The loop has one gap left. A wire closes it and burns the LED; a resistor closes it and saves it.
  free: (ctx) => preset(protectScene(ctx, 0), ["r1"], { tray: ["resistor"], wires: true, defaults: { resistor: { ohms: ctx.fixed.ohms ?? PROTECT_OHMS } } }),
};

// ── Mode 5 · dim / mode 6 · calc ────────────────────────────────────────
// The protected loop with the resistor as the variable; mode 6 adds the LED's colour and the shares of the push.

/** The E6 values a beginner's box holds between 100 Ω and 1 kΩ. */
export const STOPS = [100, 150, 220, 330, 470, 680, 1000] as const;

/** Where a resistance sits among the stops, as an index with a fraction (a demonstration glides between them). */
export function stopIndex(ohms: number): number {
  const last = STOPS.length - 1;
  if (ohms <= STOPS[0]) return 0;
  for (let i = 1; i <= last; i++) if (ohms <= STOPS[i]!) return i - 1 + (ohms - STOPS[i - 1]!) / (STOPS[i]! - STOPS[i - 1]!);
  return last;
}
export const nearestStop = (ohms: number): number => STOPS[Math.round(stopIndex(ohms))]!;

/** The current round a loop just after Power, before anything can burn (A). */
export function loopAmps(s: Scene, wire = "back"): number {
  const off = new Set(s.loose);
  return Math.abs(simulate({ parts: s.build.parts.filter((p) => !off.has(p.id)) }, s.layout, { burn: false }).parts[wire]?.current ?? 0);
}

/** What an LED of a colour takes of the supply's push (V). */
export const biteOf = (color: number | undefined) => (LED_COLORS[Math.round(color ?? 0)] ?? LED_COLORS[0]).forwardVolts;

const ohmsScene = (ctx: Ctx, ohms: number, color?: number): Scene =>
  protectScene({ ...ctx, fixed: { ...ctx.fixed, ohms, ...(color === undefined ? {} : { color: Math.round(color) }) } }, 0);

const shareOf = (ctx: Ctx, color: number | undefined, words: Pick<PushShare, "left" | "taken"> = { left: "volts", taken: "volts" }): PushShare => ({ volts: ctx.fixed.volts ?? 5, bite: biteOf(color), ...words });

/** Resistors swapped one for the next: each lifts out, a narrower one comes down, and the stream thins. */
function narrower(ctx: Ctx, t: number): Moment {
  const beats = [[100, 0, 0.26], [330, 0.38, 0.62], [1000, 0.74, 1]] as const;
  const i = t < 0.32 ? 0 : t < 0.68 ? 1 : 2;
  const [ohms, from, to] = beats[i]!;
  const seated = Math.min(i === 0 ? 1 : beat(t, from - 0.06, from + 0.04), i === 2 ? 1 : 1 - beat(t, to, to + 0.06));
  return { scene: ohmsScene(ctx, ohms), loose: seated < 1 ? [{ wireId: "r1", t: seated, drop: true }] : undefined };
}

const dimMode: ModeDef = {
  frame: RAILS_AND_RAIL,
  stops: STOPS,
  anchor: (t, ctx) => narrower(ctx, t),
  gate: "outcome",
  options: [-1, 0, 1],
  answerKey: "answer",
  optionKeys: () => ({ [-1]: "lesson.choice.breadboard.dimmer", 0: "lesson.choice.breadboard.same", 1: "lesson.choice.breadboard.brighter" }),
  outcomeKinds: { [-1]: "bigger", 0: "same", 1: "bigger" },
  bench: (v, ctx) => ohmsScene(ctx, nearestStop(v.ohms ?? 220)),
  working: (ctx) => ({ ...ohmsScene(ctx, ctx.target.toOhms ?? 1000), share: shareOf(ctx, ctx.fixed.color ?? 2) }),
  compare: (ctx) => [ohmsScene(ctx, ctx.target.fromOhms ?? 220), ohmsScene(ctx, ctx.target.toOhms ?? 1000)],
};

/** Tidy up a quotient (0.15, not 0.15000000000000002). */
const tidy = (v: number) => Number(v.toFixed(6));

/** The calc lesson's four answers, smallest first, each with the misconception it comes from. */
export function calcOptions(target: Values, volts = 5): { ohms: number; kind?: VerdictKind }[] {
  const bite = biteOf(target.color);
  const amps = (target.milliamps ?? 20) / 1000;
  const all: { ohms: number; kind?: VerdictKind }[] = [
    { ohms: tidy((volts - bite) / amps) },
    { ohms: tidy(volts / amps), kind: "ignoreVf" },
    { ohms: tidy(bite / amps), kind: "vfOnly" },
    { ohms: tidy((volts - bite) / (target.milliamps ?? 20)), kind: "milli" },
  ];
  return all.sort((a, b) => a.ohms - b.ohms);
}

/** The LED comes in and takes its bite, a resistor takes the rest; a blue LED then bites deeper. */
function bites(ctx: Ctx, t: number): Moment {
  const blue = t >= 0.66;
  const bite = blue ? beat(t, 0.68, 0.78) : beat(t, 0.1, 0.2) * (1 - beat(t, 0.56, 0.64));
  const fitted = beat(t, 0.3, 0.4);
  const s = ohmsScene(ctx, 150, blue ? 3 : 0);
  return {
    scene: { ...s, share: { volts: ctx.fixed.volts ?? 5, bite: bite * biteOf(blue ? 3 : 0) } },
    loose: [{ wireId: "led1", t: bite, drop: true }, { wireId: "r1", t: fitted, drop: true }].filter((l) => l.t < 1),
  };
}

const calcMode: ModeDef = {
  frame: RAILS_AND_RAIL,
  stops: STOPS,
  anchor: (t, ctx) => bites(ctx, t),
  gate: "value",
  options: [],
  bench: (v, ctx) => ({ ...ohmsScene(ctx, nearestStop(v.ohms ?? 330), v.color ?? 0), share: shareOf(ctx, v.color ?? 0), goal: { amps: (ctx.target.milliamps ?? LED_RATED_AMPS * 1000) / 1000, shown: ctx.target.milliamps !== undefined } }),
  working: (ctx) => ({ ...ohmsScene(ctx, ctx.target.ohms ?? 150, ctx.target.color ?? 0), share: shareOf(ctx, ctx.target.color ?? 0), goal: { amps: (ctx.target.milliamps ?? 20) / 1000 } }),
  fitted(answer, ctx) {
    const { color = 0, milliamps = 20, bar } = ctx.target;
    const s = ohmsScene(ctx, answer ?? 150, color);
    if (answer === undefined) s.build = { parts: s.build.parts.filter((p) => p.id !== "r1") };
    // What is left over is the learner's to work out, unless the item helps (`bar`).
    return { ...s, share: shareOf(ctx, color, { taken: "volts", left: bar === 1 ? "volts" : "ask" }), goal: { amps: milliamps / 1000, shown: true } };
  },
};

// ── Mode 7 · pair ───────────────────────────────────────────────────────
// First LED at columns 5/6, second at 10/11. Chain: a wire carries on from the first to the second. Branches:
// the first goes straight back to −, and the second gets a feed and a resistor of its own.

const PAIR_CLOSE_UP: Frame = { height: 256, focus: railsCloseUp(11.5) };
const PAIR_OHMS = 150;

function pairScene(ctx: Ctx, branches: boolean, pulled = false): Scene {
  const ohms = ctx.fixed.ohms ?? PAIR_OHMS;
  const shared = [jumper("feed", "+T2", "a2"), resistor("r1", "c2", "c5", ohms), led("d5", "d6"), led("d10", "d11", "led2"), jumper("back", "a11", "-T11")];
  const own = branches
    ? [jumper("backA", "a6", "-T6"), jumper("feedB", "+T7", "a7"), resistor("r2", "c7", "c10", ohms)]
    : [jumper("link", "b6", "b10")];
  return railScene(ctx, [...shared, ...own], pulled && !branches ? "open" : "lit", { loose: pulled ? ["led1"] : [], meters: branches ? ["backA", "back"] : ["back"] });
}

/** The chain loses an LED and goes dark; rebuilt as branches, it loses the same LED and the other one stays lit. */
function pullOne(ctx: Ctx, t: number): Moment {
  const branches = t >= 0.5;
  const seated = branches ? 1 - beat(t, 0.76, 0.84) * 0.65 : 1 - beat(t, 0.16, 0.24) * (1 - beat(t, 0.4, 0.48)) * 0.65;
  const rebuilt = branches ? beat(t, 0.5, 0.6) : 1;
  const loose = [{ wireId: "led1", t: seated, drop: true }, ...["backA", "feedB", "r2"].map((wireId) => ({ wireId, t: rebuilt, drop: true }))];
  return { scene: pairScene(ctx, branches), loose: loose.filter((l) => l.t < 1) };
}

const pairMode: ModeDef = {
  frame: PAIR_CLOSE_UP,
  anchor: (t, ctx) => pullOne(ctx, t),
  gate: "outcome",
  options: [0, 1, 2],
  answerKey: "answer",
  optionKeys: () => ({ 0: "lesson.choice.breadboard.out", 1: "lesson.choice.breadboard.same", 2: "lesson.choice.breadboard.brighter" }),
  // "Goes out" can only be wrong in branches, "the same" only in a chain.
  outcomeKinds: { 0: "chainAll", 1: "ownPath", 2: "shareMore" },
  bench: (v, ctx) => pairScene(ctx, v.layout === 1, v.removed === 1),
  working: (ctx) => pairScene(ctx, ctx.target.layout === 1),
  pair: (ctx) => [pairScene(ctx, false), pairScene(ctx, true)],
  outcome: (ctx, after) => pairScene(ctx, ctx.target.layout === 1, after),
};

// ── Mode 8 · pot ────────────────────────────────────────────────────────
// A 150 Ω resistor keeps the LED safe at every turn; the knob's legs a, middle, b sit at e5, e6, e7 and a wire
// carries on to the LED at columns 10/11. `target.side = 1` uses the middle leg and the other end instead.

const POT_OHMS = 1000;
const SAFE_OHMS = 150;
/** The gate leaves the battery out (it is the same on every board), so its boards draw as large as they can. */
const KNOB_CLOSE_UP: Frame = { height: 256, focus: railsCloseUp(11.5), gate: { x: OX - 2 * P, y: 0.25 * P, w: 12.6 * P, h: 8.8 * P } };

/** `code`: 0 middle leg and one end, 11 both ends, 12 middle leg only, 8 all legs in one strip; undefined: not wired on yet. */
function knobScene(ctx: Ctx, code: number | undefined, turn = ctx.target.turn ?? 0.5): Scene {
  const other = code === 0 && ctx.target.side === 1;
  const shift = other || code === 12 ? -1 : 0;
  const [a, wiper, b]: [HoleId, HoleId, HoleId] = code === 8 ? ["c5", "d5", "e5"] : [`e${5 + shift}`, `e${6 + shift}`, `e${7 + shift}`];
  const knob: Part = { id: "pot", kind: "potentiometer", pins: { a, wiper, b }, props: { ohms: ctx.fixed.potOhms ?? POT_OHMS, turn } };
  const from: Record<number, HoleId> = { 0: "b6", 8: "a5", 11: "b7", 12: "b8" };
  const link = code === undefined ? [] : [jumper("link", from[code]!, code === 8 ? "a10" : "b10")];
  const parts = [resistor("r1", "b2", "b5", ctx.fixed.safetyOhms ?? SAFE_OHMS), knob, led("d10", "d11"), jumper("feed", "+T2", "a2"), ...link, jumper("back", "a11", "-T11")];
  return railScene(ctx, parts, code === 12 || code === undefined ? "open" : "lit");
}

/** The current at both ends of the knob's turn. */
export const knobRange = (ctx: Ctx, code: number | undefined): [number, number] => [loopAmps(knobScene(ctx, code, 0)), loopAmps(knobScene(ctx, code, 1))];
const swept = (ctx: Ctx, code: number | undefined): Scene => ({ ...knobScene(ctx, code), range: knobRange(ctx, code) });

const potMode: ModeDef = {
  frame: KNOB_CLOSE_UP,
  // The knob turns all the way up, and back: more track in the way, a thinner stream.
  anchor: (t, ctx) => ({ scene: knobScene(ctx, 0, beat(t, 0.12, 0.5) * (1 - 0.8 * beat(t, 0.62, 0.92))) }),
  gate: "board",
  options: [0, 11, 12, 8],
  // Practice with `legs` wires the knob on; otherwise the control is its turn.
  bench: (v, ctx) => (ctx.target.legs === undefined ? knobScene(ctx, 0, v.turn ?? 0.5) : swept(ctx, v.legs)),
  working: (ctx) => knobScene(ctx, 0),
  board: (code, ctx) => ([0, 8, 11, 12].includes(code) ? swept(ctx, code) : undefined),
};

const MODES: Readonly<Record<number, ModeDef>> = { 0: loopMode, 1: polarityMode, 2: stripsMode, 3: switchMode, 4: protectMode, 5: dimMode, 6: calcMode, 7: pairMode, 8: potMode };

/** Modes the board builds today (modes 9–16 are still to do). */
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
export type GateKind = "board" | "outcome" | "value" | "strip" | "build" | "free" | "none";

export function gateKind(mode: number | undefined, target: Values): GateKind {
  const def = modeDef(mode);
  if (!def) return "none";
  if (target.build === 1) return "build";
  if (target.build === 2 && def.free) return "free";
  if (mode === 2 && target.column !== undefined) return "strip";
  if (def.gate === "outcome" && def.answerKey && target[def.answerKey] !== undefined) return "outcome";
  if (def.gate === "value" && target.ohms !== undefined) return "value";
  if (def.gate === "board") return "board";
  return "none";
}
