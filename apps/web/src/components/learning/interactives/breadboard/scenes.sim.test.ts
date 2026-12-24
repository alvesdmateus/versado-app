import { describe, expect, it } from "bun:test";
import { simulate } from "@/lib/circuit";
import { circuitOf } from "./Breadboard";
import { BUILT_MODES, endHole, modeDef, ROWS, sameStrip, type Ctx, type Expect, type Scene } from "./scenes";

/** What the real simulator shows for a board, in the scenes' `expect` vocabulary. */
function outcome(s: Scene): Expect {
  const circuit = circuitOf(s);
  const sim = simulate(circuit, s.layout);
  const leds = circuit.parts.filter((p) => p.kind === "led").map((p) => sim.parts[p.id]!);
  if (leds.some((r) => r.state === "burnt")) return "burnt";
  if (leds.some((r) => r.state === "reversed")) return "reversed";
  if (leds.length > 0 && leds.every((r) => r.state === "ok")) return "lit";
  if (Math.abs(sim.parts.bat?.current ?? 0) > 1e-4) return "bypass";
  if (sim.faults.some((f) => f.kind === "open")) return "open";
  return "off";
}

/** Miss code → what its board must show on reveal. */
const SHOWS: Record<number, Expect> = { 0: "lit", 1: "open", 2: "open", 3: "open", 4: "reversed", 6: "open", 7: "open", 8: "bypass" };

/** Chapter 2 runs on a stiff 5 V supply: skipping the resistor burns the LED instead of leaving it dark. */
const shows = (mode: number, code: number): Expect | undefined =>
  mode === 4 && code !== 0 ? "burnt" : mode === 8 ? (code === 12 ? "open" : "lit") : SHOWS[code]; // a knob wired wrong still lights, it just does not dim

const ctx = (target: Record<string, number> = {}, mode = 0): Ctx => ({ fixed: mode < 4 ? { volts: 3, cellOhms: 50 } : { volts: 5 }, target });

describe("breadboard modes with the real simulator", () => {
  for (const mode of BUILT_MODES) {
    const def = modeDef(mode)!;
    for (const side of mode === 2 || mode === 4 || mode === 8 ? [0, 1] : [0]) {
      it(`mode ${mode}${side ? " (side 1)" : ""}: the working build lights`, () => {
        expect(outcome(def.working(ctx({ side }, mode)))).toBe("lit");
      });
      if (!def.board) continue;
      for (const code of def.options) {
        it(`mode ${mode}${side ? " (side 1)" : ""}: miss code ${code} shows ${shows(mode, code)}`, () => {
          const board = def.board!(code, ctx({ side }, mode))!;
          expect(board).toBeDefined();
          expect(board.expect).toBe(shows(mode, code)!);
          expect(outcome(board)).toBe(shows(mode, code)!);
        });
      }
    }
  }

  it("marks the dangling − terminal when both leads sit on +", () => {
    const board = modeDef(0)!.board!(3, ctx())!;
    const open = simulate(board.build, board.layout).faults.find((f) => f.kind === "open");
    expect(open?.kind === "open" && open.gap?.[0]).toBe("bat.-");
  });
});

describe("Stage-2 controls drive the build", () => {
  it("loop: lights only while both wires are plugged in, and a loose wire leaves the circuit", () => {
    const def = modeDef(0)!;
    for (const [outWire, backWire] of [[1, 1], [1, 0], [0, 1], [0, 0]] as const) {
      const s = def.bench({ outWire, backWire }, ctx());
      expect(outcome(s)).toBe(outWire && backWire ? "lit" : "open");
      expect(s.loose.sort()).toEqual([...(outWire ? [] : ["w+"]), ...(backWire ? [] : ["w-"])].sort());
    }
  });

  it("polarity: long leg toward + lights, toward − blocks", () => {
    const def = modeDef(1)!;
    expect(outcome(def.bench({ flip: 0 }, ctx()))).toBe("lit");
    expect(outcome(def.bench({ flip: 1 }, ctx()))).toBe("reversed");
  });

  it("strips: lights exactly when the free end shares the long leg's strip, and glows under it", () => {
    const def = modeDef(2)!;
    for (let column = 1; column <= 10; column++) {
      for (let row = 0; row <= 9; row++) {
        const s = def.bench({ column, row }, ctx());
        const end = endHole(column, row);
        expect(s.glow).toEqual([end]);
        const shown = outcome(s);
        if (sameStrip(end, "c5")) expect(shown).toBe("lit");
        else if (sameStrip(end, "c6")) expect(shown).toBe("bypass"); // + meets the return wire's strip
        else expect(shown).toBe("open");
      }
    }
    expect(endHole(5.4, 2.6)).toBe(`${ROWS[3]}5`);
  });

  it("switch: open stops the loop on either side, with no current anywhere", () => {
    const def = modeDef(3)!;
    for (const side of [0, 1]) {
      expect(outcome(def.bench({ closed: 1, side }, ctx()))).toBe("lit");
      const open = def.bench({ closed: 0, side }, ctx());
      const sim = simulate(open.build, open.layout);
      expect(Object.values(sim.parts).every((p) => p.current === 0)).toBe(true);
      expect(sim.faults).toEqual([]); // an open switch is a break on purpose, not a fault
    }
  });
});
