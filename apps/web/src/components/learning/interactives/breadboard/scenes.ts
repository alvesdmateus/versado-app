/**
 * Preset builds the lesson spec refers to by number (specs only carry numbers): the stage-2
 * starting bench, the boards of a "which board lights?" gate, the Stage-1 anchoring loop.
 *
 * Every scene records what it is meant to show (`expect`), so a gate can name the learner's miss
 * even before the solver runs; the board still draws whatever `simulate` reports.
 *
 * Contract for content (`apps/api/src/content/electronics.ts`):
 * - `stage2Exploration.fixed`: `scene` (bench preset, default 0), `columns`, `rails` (0 | 1),
 *   `trayA` / `trayB` (tray kinds, `KIND_CODES` index; at most two), `wires` (1 = wire tool),
 *   `volts`, `ohms`, `ledColor` (defaults for new parts).
 * - `stage1Anchoring` plays `fixed.anchorScene` (default 1): its last wire slides in and the loop runs.
 * - `stage3Prediction.target` (and `retentionHooks.reviewTarget`): `sceneA`…`sceneC` (gate boards)
 *   and `answer` (index of the board that lights).
 */
import type { BoardLayout, Build, Part } from "@/lib/circuit";
import type { PlaceableKind } from "./geometry";

/** Tray kind codes for `fixed.trayA` / `fixed.trayB`. */
export const KIND_CODES: readonly PlaceableKind[] = ["led", "resistor", "switch", "button", "buzzer", "potentiometer"];

export type Expect = "ok" | "open" | "reversed" | "burnt" | "short" | "off";

export interface Scene {
  layout: BoardLayout;
  build: Build;
  /** Parts the learner cannot move (supply and its leads). */
  locked: string[];
  expect: Expect;
  /** Wire that slides into place during Stage 1, closing the loop. */
  closing?: string;
}

const battery = (volts = 5): Part => ({ id: "bat", kind: "supply", pins: { "+": "bat.+", "-": "bat.-" }, props: { volts } });
const wire = (id: string, a: string, b: string): Part => ({ id, kind: "wire", pins: { a, b }, props: {} });
const led = (id: string, anode: string, cathode: string, color = 0): Part => ({ id, kind: "led", pins: { anode, cathode }, props: { color } });
const resistor = (id: string, a: string, b: string, ohms = 330): Part => ({ id, kind: "resistor", pins: { a, b }, props: { ohms } });
const toggle = (id: string, a: string, b: string, closed: 0 | 1): Part => ({ id, kind: "switch", pins: { a, b }, props: { closed } });

const SMALL: BoardLayout = { columns: 8, rails: false };

/** The basic loop on a small board: + → resistor → LED → −. Variants break one thing each. */
function loop(variant: "ok" | "reversed" | "gap" | "noResistor" | "switchOpen" | "short"): Scene {
  const parts: Part[] = [battery(5)];
  if (variant === "noResistor") {
    parts.push(wire("w1", "bat.+", "a5"), led("led1", "c5", "c6"), wire("w2", "e6", "bat.-"));
    return { layout: SMALL, build: { parts }, locked: ["bat"], expect: "burnt" };
  }
  if (variant === "switchOpen") {
    parts.push(
      wire("w1", "bat.+", "a1"),
      toggle("sw1", "b1", "b3", 0),
      resistor("r1", "c3", "c6"),
      led("led1", "d6", "d7"),
      wire("w2", "e7", "bat.-"),
    );
    return { layout: SMALL, build: { parts }, locked: ["bat"], expect: "off" };
  }
  parts.push(wire("w1", "bat.+", "a2"), resistor("r1", "b2", "b5"));
  // The return wire leaves from row e, under the parts, so it never crosses them.
  if (variant === "ok") parts.push(led("led1", "d5", "d6"), wire("w2", "e6", "bat.-"));
  if (variant === "reversed") parts.push(led("led1", "d6", "d5"), wire("w2", "e6", "bat.-"));
  if (variant === "gap") parts.push(led("led1", "d6", "d7"), wire("w2", "e7", "bat.-"));
  if (variant === "short") parts.push(led("led1", "d5", "d6"), wire("w2", "e6", "bat.-"), wire("w3", "c2", "c6"));
  const expect: Expect = variant === "ok" ? "ok" : variant === "gap" ? "open" : variant === "short" ? "short" : "reversed";
  return { layout: SMALL, build: { parts }, locked: ["bat"], expect, closing: variant === "ok" ? "w2" : undefined };
}

const SCENES: Record<number, () => Scene> = {
  /** Bench: a battery wired to the top rails, the rest empty. */
  0: () => ({
    layout: { columns: 14, rails: true },
    build: { parts: [battery(5), wire("bus+", "bat.+", "+T1"), wire("bus-", "bat.-", "-T2")] },
    locked: ["bat", "bus+", "bus-"],
    expect: "off",
  }),
  1: () => loop("ok"),
  2: () => loop("reversed"),
  3: () => loop("gap"),
  4: () => loop("noResistor"),
  5: () => loop("short"),
  6: () => loop("switchOpen"),
  /** Bench: battery wired straight to two strips of a small board (no rails). */
  7: () => ({
    layout: SMALL,
    build: { parts: [battery(5), wire("bus+", "bat.+", "a1"), wire("bus-", "bat.-", "a8")] },
    locked: ["bat", "bus+", "bus-"],
    expect: "off",
  }),
};

export const SCENE_IDS = Object.keys(SCENES).map(Number);

/** A fresh copy of a preset (callers may mutate it). Unknown ids fall back to the empty bench. */
export function scene(id: number | undefined): Scene {
  const make = SCENES[id ?? 0] ?? SCENES[0]!;
  return make();
}

/** Gate board keys, in order: two or three boards (more would be too small to read a leg on a phone). */
export const GATE_KEYS = ["sceneA", "sceneB", "sceneC"] as const;

/** The scene ids of a gate target, in board order (A, B, …). */
export function gateScenes(target: Record<string, number>): number[] {
  const ids: number[] = [];
  for (const k of GATE_KEYS) {
    const v = target[k];
    if (v === undefined) break;
    ids.push(v);
  }
  return ids;
}
