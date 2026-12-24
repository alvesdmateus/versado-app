import { describe, expect, it } from "bun:test";
import { ledKnee, LED_SERIES_OHMS, SOURCE_OHMS, simulate } from "./simulate";
import type { BoardLayout, Fault, Part, PartKind, PinMode } from "./types";

const layout: BoardLayout = { columns: 30, rails: true };
const part = (id: string, kind: PartKind, pins: Record<string, string | null>, props: Record<string, number> = {}): Part => ({ id, kind, pins, props });
const wire = (id: string, a: string, b: string) => part(id, "wire", { a, b });
const battery = (volts = 5) => part("bat", "supply", { "+": "bat.+", "-": "bat.-" }, { volts });
const resistor = (id: string, a: string, b: string, ohms: number) => part(id, "resistor", { a, b }, { ohms });
const led = (id: string, anode: string, cathode: string, color = 0) => part(id, "led", { anode, cathode }, { color });
const mcu = () => part("mcu", "mcu", { "3V3": "mcu.3V3", GND: "mcu.GND", D2: "mcu.D2", D4: "mcu.D4", D5: "mcu.D5", A0: "mcu.A0" });
const run = (parts: Part[], pinModes?: Record<string, PinMode>) => simulate({ parts }, layout, { pinModes });
const ofKind = <K extends Fault["kind"]>(faults: Fault[], kind: K) => faults.filter((f): f is Extract<Fault, { kind: K }> => f.kind === kind);

/** Red LED expected current: (V - knee) / (R + LED + source resistance). */
const ledAmps = (volts: number, ohms: number, vf = 2) => (volts - ledKnee(vf)) / (ohms + LED_SERIES_OHMS + SOURCE_OHMS);

/** bat+ → a1 | R b1–b5 | LED c5→c8 | a8 → bat- */
const basicLoop = (ohms = 220) => [battery(), wire("w1", "bat.+", "a1"), resistor("r1", "b1", "b5", ohms), led("led1", "c5", "c8"), wire("w2", "a8", "bat.-")];

describe("nets", () => {
  it("joins strips, rails and wires but not across the centre gap", () => {
    const { nets } = run([wire("w", "a3", "+T1")]);
    const netOf = (hole: string) => nets.find((n) => n.includes(hole))!;
    expect(netOf("a1")).toEqual(["a1", "b1", "c1", "d1", "e1"]);
    expect(netOf("f1")).not.toContain("e1");
    expect(netOf("+T30")).toContain("d3");
    expect(netOf("-T1")).not.toContain("+T1");
    expect(new Set(nets.flat()).size).toBe(nets.flat().length);
  });
});

describe("simulate", () => {
  it("lights an LED in a resistor loop with the expected current", () => {
    const res = run(basicLoop());
    const expected = ledAmps(5, 220);
    expect(res.faults).toEqual([]);
    expect(res.parts.led1!.state).toBe("ok");
    expect(res.parts.led1!.current).toBeCloseTo(expected, 6);
    expect(res.parts.led1!.current).toBeCloseTo(0.014, 3);
    expect(res.parts.led1!.brightness).toBeCloseTo(expected / 0.02, 4);
    expect(res.parts.led1!.voltage).toBeCloseTo(ledKnee(2) + expected * LED_SERIES_OHMS, 6);
    expect(res.parts.r1!).toMatchObject({ state: "ok" });
    expect(res.parts.r1!.voltage).toBeCloseTo(expected * 220, 5);
    // Signed through the part: the battery drives current out of + (so + → - inside is negative).
    expect(res.parts.bat!.current).toBeCloseTo(-expected, 6);
    expect(res.parts.w1!.current).toBeCloseTo(expected, 6);
    expect(res.parts.w2!.current).toBeCloseTo(expected, 6);
  });

  it("burns an LED with no resistor and reports the overcurrent", () => {
    const res = run([battery(), wire("w1", "bat.+", "a1"), led("led1", "b1", "b4"), wire("w2", "a4", "bat.-")]);
    expect(res.parts.led1!).toMatchObject({ state: "burnt", current: 0, brightness: 0 });
    const fault = ofKind(res.faults, "overcurrent")[0]!;
    expect(fault.partId).toBe("led1");
    expect(fault.current).toBeCloseTo(ledAmps(5, 0), 4);
    expect(ofKind(res.faults, "open")).toEqual([]);
  });

  it("shows the surge that burns an LED when burning is off", () => {
    const parts = [battery(), wire("w1", "bat.+", "a1"), led("led1", "b1", "b4"), wire("w2", "a4", "bat.-")];
    const surge = simulate({ parts }, layout, { burn: false });
    expect(surge.parts.led1!).toMatchObject({ state: "ok", brightness: 1 });
    expect(surge.parts.w1!.current).toBeCloseTo(ledAmps(5, 0), 4);
    expect(surge.faults).toEqual([]);
  });

  it("agrees with I = (V - Vf) / R to the milliamp, for the resistors the lessons use", () => {
    for (const [color, vf] of [[0, 2], [2, 2.2], [3, 3]] as const)
      for (const ohms of [100, 150, 200, 220, 300, 330, 470, 680, 1000]) {
        const res = run([battery(), wire("w1", "bat.+", "a1"), resistor("r1", "b1", "b5", ohms), led("led1", "c5", "c8", color), wire("w2", "a8", "bat.-")]);
        expect(Math.abs(res.parts.led1!.current * 1000 - ((5 - vf) / ohms) * 1000)).toBeLessThan(1);
      }
    // At the rated current the match is exact: 150 Ω for red, 100 Ω for blue.
    expect(Math.round(run(basicLoop(150)).parts.led1!.current * 1000)).toBe(20);
  });

  it("flags a reversed LED in a loop that would otherwise conduct", () => {
    const res = run([battery(), wire("w1", "bat.+", "a1"), resistor("r1", "b1", "b5", 220), led("led1", "c8", "c5"), wire("w2", "a8", "bat.-")]);
    expect(res.parts.led1!.state).toBe("reversed");
    expect(res.parts.led1!.current).toBe(0);
    expect(res.parts.led1!.voltage).toBeCloseTo(-5, 3);
    expect(res.faults).toEqual([{ kind: "reversed", partId: "led1" }]);
  });

  it("reports an open loop with the gap between the loose ends", () => {
    const parts = basicLoop();
    parts[4] = wire("w2", "a9", "bat.-"); // return wire one column off
    const res = run(parts);
    expect(res.parts.led1!.state).toBe("off");
    expect(res.parts.r1!.state).toBe("off");
    const open = ofKind(res.faults, "open")[0]!;
    expect(open.partIds).toEqual(["bat", "r1", "led1"]);
    expect([...open.gap!].sort()).toEqual(["a9", "c8"]);
    expect(ofKind(res.faults, "reversed")).toEqual([]);
  });

  it("keeps an LED off when both legs sit on one strip", () => {
    const res = run([battery(), wire("w1", "bat.+", "a1"), resistor("r1", "b1", "b5", 220), led("led1", "c5", "d5"), wire("w2", "a5", "bat.-")]);
    expect(res.parts.led1!).toMatchObject({ state: "off", current: 0, voltage: 0 });
    expect(res.parts.r1!.current).toBeCloseTo(5 / (220 + SOURCE_OHMS), 6);
    expect(res.faults).toEqual([]);
  });

  it("does not connect across the centre gap", () => {
    const res = run([battery(), wire("w1", "bat.+", "a1"), resistor("r1", "b1", "b5", 220), led("led1", "f5", "f8"), wire("w2", "g8", "bat.-")]);
    expect(res.parts.led1!.state).toBe("off");
    const open = ofKind(res.faults, "open")[0]!;
    expect(open.partIds).toEqual(["bat", "r1", "led1"]);
    expect([...open.gap!].sort()).toEqual(["b5", "f5"]);
  });

  it("splits voltage in series and current in parallel", () => {
    const series = run([battery(), wire("w1", "bat.+", "a1"), resistor("r1", "b1", "b5", 100), led("l1", "c5", "c8"), led("l2", "d8", "d11"), wire("w2", "a11", "bat.-")]);
    const seriesAmps = (5 - 2 * ledKnee(2)) / (100 + 2 * LED_SERIES_OHMS + SOURCE_OHMS);
    expect(series.parts.l1!.current).toBeCloseTo(seriesAmps, 6);
    expect(series.parts.l2!.current).toBeCloseTo(seriesAmps, 6);

    const parallel = run([battery(), wire("w1", "bat.+", "a1"), resistor("r1", "b1", "b5", 220), led("l1", "c5", "c9"), led("l2", "d5", "d9"), wire("w2", "a9", "bat.-")]);
    const total = (5 - ledKnee(2)) / (220 + LED_SERIES_OHMS / 2 + SOURCE_OHMS);
    expect(parallel.parts.l1!.current).toBeCloseTo(total / 2, 6);
    expect(parallel.parts.l2!.current).toBeCloseTo(total / 2, 6);
    expect(parallel.parts.r1!.current).toBeCloseTo(total, 6);
    expect(parallel.faults).toEqual([]);

    // Two red LEDs need 4 V: on 3.3 V the loop is closed but nothing lights, and it is not "open".
    const weak = run([battery(3.3), wire("w1", "bat.+", "a1"), resistor("r1", "b1", "b5", 100), led("l1", "c5", "c8"), led("l2", "d8", "d11"), wire("w2", "a11", "bat.-")]);
    expect(weak.parts.l1!.state).toBe("off");
    expect(weak.parts.l2!.state).toBe("off");
    expect(weak.faults).toEqual([]);
  });

  it("follows a slide switch", () => {
    const build = (closed: number) => [
      battery(),
      wire("w1", "bat.+", "a1"),
      part("sw", "switch", { a: "b1", b: "b3" }, { closed }),
      resistor("r1", "c3", "c6", 220),
      led("led1", "d6", "d9"),
      wire("w2", "a9", "bat.-"),
    ];
    const open = run(build(0));
    expect(open.parts.led1!.state).toBe("off");
    expect(open.parts.sw!).toMatchObject({ state: "off", current: 0 });
    expect(open.parts.sw!.voltage).toBeCloseTo(5, 3);
    expect(open.faults).toEqual([]);

    const closed = run(build(1));
    expect(closed.parts.led1!.state).toBe("ok");
    expect(closed.parts.sw!.state).toBe("ok");
    expect(closed.parts.sw!.current).toBeCloseTo(ledAmps(5, 220), 6);
  });

  it("dims an LED as the potentiometer turns", () => {
    const build = (turn: number) => [
      battery(),
      wire("w1", "bat.+", "a1"),
      part("pot", "potentiometer", { a: "b1", wiper: "b3", b: "b5" }, { ohms: 10_000, turn }),
      resistor("r1", "c3", "c6", 220),
      led("led1", "d6", "d9"),
      wire("w2", "a9", "bat.-"),
    ];
    const levels = [0, 0.05, 0.3].map((turn) => run(build(turn)));
    const brightness = levels.map((r) => r.parts.led1!.brightness!);
    expect(brightness[0]!).toBeGreaterThan(brightness[1]!);
    expect(brightness[1]!).toBeGreaterThan(brightness[2]!);
    expect(levels[2]!.parts.led1!.current).toBeCloseTo(ledAmps(5, 3000 + 220), 6);
    for (const r of levels) expect(r.faults).toEqual([]); // the unused end is not an open loop
  });

  it("drives an LED from an mcu pin: high, low and PWM", () => {
    const parts = [mcu(), wire("w1", "mcu.D2", "a1"), resistor("r1", "b1", "b5", 220), led("led1", "c5", "c8"), wire("w2", "a8", "mcu.GND")];
    const high = run(parts, { "mcu.D2": { mode: "output", level: 1 } });
    expect(high.parts.led1!.state).toBe("ok");
    expect(high.parts.led1!.current).toBeCloseTo(ledAmps(3.3, 220), 6);
    expect(high.faults).toEqual([]);

    const low = run(parts, { "mcu.D2": { mode: "output", level: 0 } });
    expect(low.parts.led1!).toMatchObject({ state: "off", current: 0 });
    expect(low.faults).toEqual([]);

    const pwm = run(parts, { "mcu.D2": { mode: "pwm", duty: 0.25 } });
    expect(pwm.parts.led1!.state).toBe("ok");
    expect(pwm.parts.led1!.brightness!).toBeCloseTo(high.parts.led1!.brightness! * 0.25, 6);

    const unset = run(parts);
    expect(unset.parts.led1!.state).toBe("off");
  });

  it("reads a button with a pull-up as 1, then 0 when pressed", () => {
    const build = (pressed: number) => [mcu(), wire("w1", "mcu.D4", "a1"), part("btn", "button", { a: "b1", b: "b3" }, { pressed }), wire("w2", "a3", "mcu.GND")];
    const pull = { "mcu.D4": { mode: "input", pull: "up" } } as const;
    const released = run(build(0), pull);
    expect(released.reads["mcu.D4"]).toBe(1);
    expect(released.faults).toEqual([]);
    const pressed = run(build(1), pull);
    expect(pressed.reads["mcu.D4"]).toBe(0);
    expect(pressed.parts.btn!.state).toBe("ok"); // pull-up current flows through it
    expect(pressed.faults).toEqual([]);
  });

  it("flags a floating input until something sets its level", () => {
    const build = (pressed: number) => [mcu(), wire("w1", "mcu.D4", "a1"), part("btn", "button", { a: "b1", b: "b3" }, { pressed }), wire("w2", "a3", "mcu.GND")];
    const input = { "mcu.D4": { mode: "input" } } as const;
    const released = run(build(0), input);
    expect(released.faults).toEqual([{ kind: "floating", partId: "mcu", pin: "D4" }]);
    expect(released.reads["mcu.D4"]).toBe(0);
    const pressed = run(build(1), input);
    expect(pressed.faults).toEqual([]);
    expect(pressed.reads["mcu.D4"]).toBe(0);
  });

  it("reads a potentiometer divider on A0", () => {
    const build = (turn: number) => [
      mcu(),
      wire("w1", "mcu.3V3", "a1"),
      part("pot", "potentiometer", { a: "b1", wiper: "b2", b: "b3" }, { ohms: 10_000, turn }),
      wire("w2", "a3", "mcu.GND"),
      wire("w3", "a2", "mcu.A0"),
    ];
    const mode = { "mcu.A0": { mode: "input" } } as const;
    expect(run(build(0), mode).reads["mcu.A0"]).toBe(1023);
    expect(Math.abs(run(build(0.5), mode).reads["mcu.A0"]! - 511.5)).toBeLessThanOrEqual(1);
    expect(run(build(1), mode).reads["mcu.A0"]).toBe(0);
    expect(run(build(0.5), mode).faults).toEqual([]);
  });

  it("reports a wire across the supply as a short with its path", () => {
    const res = run([battery(), wire("s1", "bat.+", "+T1"), wire("s2", "bat.-", "+T5"), ...basicLoop().slice(1)]);
    const short = ofKind(res.faults, "short")[0]!;
    expect(short).toEqual({ kind: "short", supplyId: "bat", path: ["bat.+", "+T1", "+T5", "bat.-"] });
    expect(res.parts.bat!.current).toBeLessThan(-1);
    expect(res.parts.led1!.state).toBe("off"); // the short drags the supply down
  });

  it("sounds a buzzer only from + to -", () => {
    const forward = run([battery(), wire("w1", "bat.+", "a1"), part("bz", "buzzer", { "+": "b1", "-": "b4" }), wire("w2", "a4", "bat.-")]);
    expect(forward.parts.bz!.state).toBe("ok");
    const backward = run([battery(), wire("w1", "bat.+", "a1"), part("bz", "buzzer", { "+": "b4", "-": "b1" }), wire("w2", "a4", "bat.-")]);
    expect(backward.parts.bz!.state).toBe("reversed");
    expect(backward.faults).toEqual([{ kind: "reversed", partId: "bz" }]);
  });

  it("never throws on odd builds", () => {
    expect(run([]).faults).toEqual([]);
    const odd = run([
      part("held", "led", { anode: "a1", cathode: null }),
      part("nowhere", "resistor", { a: "z99", b: "a1" }, { ohms: 100 }),
      part("noprops", "supply", { "+": "a1", "-": "a1" }),
      part("rail", "wire", { a: "+T1", b: "a2" }),
      { id: "broken", kind: "resistor", pins: {}, props: { ohms: Number.NaN } } as Part,
    ]);
    expect(odd.parts.held!).toMatchObject({ state: "unplaced", brightness: 0 });
    expect(odd.parts.nowhere!.state).toBe("unplaced");
    expect(odd.parts.noprops!.state).toBe("off");
    expect(odd.parts.broken!.state).toBe("unplaced");
    const hiddenRails = simulate({ parts: [part("rail", "wire", { a: "+T1", b: "a2" })] }, { columns: 10, rails: false });
    expect(hiddenRails.parts.rail!.state).toBe("unplaced");
    expect(() => simulate(undefined as never, layout)).not.toThrow();
  });

  it("solves a 20-part build in under 2 ms", () => {
    // Battery (- straight into the bottom rail) + feed wire + 6 branches (wire, resistor, LED of each colour).
    const parts: Part[] = [part("bat", "supply", { "+": "bat.+", "-": "-B30" }, { volts: 9 }), wire("feed", "bat.+", "+T30")];
    for (let i = 0; i < 6; i++) {
      const col = 1 + i * 4;
      parts.push(wire(`w${i}`, "+T" + col, `a${col}`), resistor(`r${i}`, `b${col}`, `b${col + 2}`, 330 + i * 100), led(`l${i}`, `c${col + 2}`, `-B${col}`, i % 4));
    }
    expect(parts).toHaveLength(20);
    const first = run(parts);
    expect(Object.values(first.parts).filter((p) => p.state === "ok").length).toBe(20);
    for (let i = 0; i < 20; i++) run(parts); // warm up the JIT
    // The fastest round is the solver's own cost; an average also measures a busy machine.
    let best = Infinity;
    for (let i = 0; i < 50; i++) {
      const start = performance.now();
      run(parts);
      best = Math.min(best, performance.now() - start);
    }
    expect(best).toBeLessThan(2);
  });
});

describe("supply internal resistance", () => {
  const coinCell = (ohms?: number) => part("bat", "supply", { "+": "bat.+", "-": "bat.-" }, ohms === undefined ? { volts: 3 } : { volts: 3, ohms });

  it("limits a bare LED on a 3 V / 50 Ω coin cell to a safe glow", () => {
    const res = run([coinCell(50), wire("w1", "bat.+", "a5"), led("led1", "c5", "c7"), wire("w2", "e7", "bat.-")]);
    const amps = (3 - ledKnee(2)) / (50 + LED_SERIES_OHMS);
    expect(res.parts.led1!.state).toBe("ok");
    expect(res.parts.led1!.current).toBeCloseTo(amps, 6);
    expect(res.parts.led1!.brightness).toBeCloseTo(amps / 0.02, 4);
    expect(res.faults).toEqual([]);
  });

  it("defaults to SOURCE_OHMS, so the same bare LED burns on a stiff 3 V supply", () => {
    const res = run([coinCell(), wire("w1", "bat.+", "a5"), led("led1", "c5", "c7"), wire("w2", "e7", "bat.-")]);
    expect(res.parts.led1!.state).toBe("burnt");
    expect(ofKind(res.faults, "overcurrent")).toHaveLength(1);
  });

  it("sags the terminal voltage under load and caps a wire across the cell at volts / ohms", () => {
    const res = run([coinCell(50), wire("w1", "bat.+", "a3"), wire("w2", "e3", "bat.-")]);
    expect(res.parts.bat!.current).toBeCloseTo(-3 / 50, 6);
    expect(Math.abs(res.parts.bat!.voltage)).toBeLessThan(0.01);
    // 60 mA is far below SHORT_AMPS: a coin cell cannot be shorted the way a USB supply can.
    expect(ofKind(res.faults, "short")).toHaveLength(0);
  });

  it("reports an open loop at the dangling terminal when both leads sit on +", () => {
    const res = run([coinCell(50), wire("w1", "bat.+", "c5"), led("led1", "a5", "a6"), wire("w2", "bat.+", "e6")]);
    expect(res.parts.led1!.state).toBe("off");
    const [open] = ofKind(res.faults, "open");
    expect(open?.partIds).toEqual(["bat", "led1"]);
    expect(open?.gap?.[0]).toBe("bat.-");
  });

  it("keeps a battery wired to empty rails fault-free", () => {
    expect(run([coinCell(50), wire("w1", "bat.+", "+T1"), wire("w2", "bat.-", "-T2")]).faults).toEqual([]);
  });
});
