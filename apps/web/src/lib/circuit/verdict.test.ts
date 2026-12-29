import { describe, expect, it } from "bun:test";
import type { BoardLayout, Part, PartKind } from "./types";
import { judgeBuild } from "./verdict";

const layout: BoardLayout = { columns: 10, rails: false };
const part = (id: string, kind: PartKind, pins: Record<string, string>, props: Record<string, number> = {}): Part => ({ id, kind, pins, props });
const wire = (id: string, a: string, b: string) => part(id, "wire", { a, b });
/** The first lessons' coin cell: too weak for a bare wire across it to count as a short to the simulator. */
const cell = part("bat", "supply", { "+": "bat.+", "-": "bat.-" }, { volts: 3, ohms: 50 });
const stiff = part("bat", "supply", { "+": "bat.+", "-": "bat.-" }, { volts: 5 });
const led = (anode = "a3", cathode = "a4") => part("led1", "led", { anode, cathode }, { color: 2 });
const preset = ["bat", "led1"];
const loop = (...wires: Part[]) => judgeBuild({ parts: [cell, led(), ...wires] }, layout, { preset }).fault;

describe("judgeBuild", () => {
  it("finds nothing wrong with a loop that lights", () => {
    expect(loop(wire("w1", "bat.+", "c3"), wire("w2", "e4", "bat.-"))).toBeNull();
  });

  it("does not mind a spare wire that changes nothing", () => {
    expect(loop(wire("w1", "bat.+", "c3"), wire("w2", "e4", "bat.-"), wire("w3", "g7", "h9"))).toBeNull();
  });

  it("open: an empty board, one wire, and an end in a column nothing uses", () => {
    expect(loop()?.kind).toBe("open");
    // The two sides of a break come in no order.
    const half = loop(wire("w1", "bat.+", "c3"))!;
    expect(half.kind).toBe("open");
    expect(new Set(half.holes)).toEqual(new Set(["a4", "bat.-"]));
    // Not the LED's lettered row, so not a mix-up of rows and columns.
    const dead = loop(wire("w1", "bat.+", "c3"), wire("w2", "e6", "bat.-"))!;
    expect(dead.kind).toBe("open");
    expect(new Set(dead.holes)).toEqual(new Set(["a4", "e6"]));
  });

  it("row: the end sits in the leg's row, one column off, and the pair is named", () => {
    expect(loop(wire("w1", "bat.+", "c3"), wire("w2", "bat.-", "a5"))).toEqual({ kind: "row", partId: "w2", holes: ["a5", "a4"] });
  });

  it("gap: the end sits in the leg's column, across the centre gap", () => {
    expect(loop(wire("w1", "bat.+", "g3"), wire("w2", "bat.-", "b4"))).toEqual({ kind: "gap", partId: "w1", holes: ["g3", "a3"] });
  });

  it("of two near misses, names the one that would light the LED", () => {
    // f4 is across from the short leg; a5 stands in the same row as both legs. Only joining w2 closes the loop.
    const fault = loop(wire("w1", "bat.+", "c3"), wire("w2", "bat.-", "f4"), wire("w3", "a5", "g9"))!;
    expect(fault).toEqual({ kind: "gap", partId: "w2", holes: ["f4", "a4"] });
  });

  it("reversed: the wires reach the wrong legs", () => {
    expect(loop(wire("w1", "bat.+", "c4"), wire("w2", "bat.-", "c3"))).toEqual({ kind: "reversed", partId: "led1", holes: ["a3", "a4"] });
  });

  it("short: + meets − directly, through a strip, on a weak cell and on a strong supply", () => {
    expect(loop(wire("w1", "bat.+", "bat.-"))).toEqual({ kind: "short", holes: ["bat.+", "bat.-"] });
    expect(loop(wire("w1", "bat.+", "c3"), wire("w2", "bat.-", "d3"))).toEqual({ kind: "short", holes: ["bat.+", "c3", "d3", "bat.-"] });
    const strong = judgeBuild({ parts: [stiff, led(), wire("w1", "bat.+", "c3"), wire("w2", "bat.-", "d3")] }, layout, { preset }).fault!;
    expect(strong.kind).toBe("short");
    expect([strong.holes[0], strong.holes.at(-1)]).toEqual(["bat.+", "bat.-"]);
  });

  it("burnt: a bare LED on a strong supply", () => {
    const { fault, lit } = judgeBuild({ parts: [stiff, led(), wire("w1", "bat.+", "c3"), wire("w2", "bat.-", "c4")] }, layout, { preset });
    expect(fault).toEqual({ kind: "burnt", partId: "led1", holes: ["a3", "a4"] });
    expect(lit).toBe(0);
  });

  it("bypass: a wire across the LED, behind a resistor", () => {
    const parts = [stiff, led(), part("r1", "resistor", { a: "b6", b: "b9" }, { ohms: 220 }), wire("w1", "bat.+", "c6"), wire("w2", "c9", "c3"), wire("w3", "c4", "bat.-"), wire("w4", "d3", "d4")];
    expect(judgeBuild({ parts }, layout, { preset }).fault).toEqual({ kind: "bypass", partId: "led1", holes: ["a3", "a4"] });
  });

  it("never blames two parts that came with the task for missing each other", () => {
    const parts = [stiff, led("a5", "a6"), wire("feed", "bat.+", "a2"), wire("back", "a7", "bat.-")];
    const all = parts.map((p) => p.id);
    expect(judgeBuild({ parts }, layout, { preset: all }).fault?.kind).toBe("open");
  });
});
