import { describe, expect, it } from "bun:test";
import type { BoardLayout, Build, Part, PartResult, SimResult } from "@/lib/circuit";
import { geometry, P } from "./geometry";
import { faultMarks, flows, flowSpeed, ledDome, liveHoles, stalledFlows } from "./marks";

/** Fixture loops on a small 5 V board (the marks layer is lesson-independent): + → resistor → LED → −. */
const battery: Part = { id: "bat", kind: "supply", pins: { "+": "bat.+", "-": "bat.-" }, props: { volts: 5 } };
const wire = (id: string, a: string, b: string): Part => ({ id, kind: "wire", pins: { a, b }, props: {} });
const led = (anode: string, cathode: string): Part => ({ id: "led1", kind: "led", pins: { anode, cathode }, props: { color: 0 } });
const resistor: Part = { id: "r1", kind: "resistor", pins: { a: "b2", b: "b5" }, props: { ohms: 330 } };
const SMALL: BoardLayout = { columns: 8, rails: false };

/** 1 working, 2 reversed LED, 3 LED off by a column (gap), 4 no resistor, 5 short across the loop. */
function scene(n: 1 | 2 | 3 | 4 | 5): { layout: BoardLayout; build: Build } {
  if (n === 4) return { layout: SMALL, build: { parts: [battery, wire("w1", "bat.+", "a5"), led("c5", "c6"), wire("w2", "e6", "bat.-")] } };
  const tail =
    n === 2 ? [led("d6", "d5"), wire("w2", "e6", "bat.-")]
    : n === 3 ? [led("d6", "d7"), wire("w2", "e7", "bat.-")]
    : n === 5 ? [led("d5", "d6"), wire("w2", "e6", "bat.-"), wire("w3", "c2", "c6")]
    : [led("d5", "d6"), wire("w2", "e6", "bat.-")];
  return { layout: SMALL, build: { parts: [battery, wire("w1", "bat.+", "a2"), resistor, ...tail] } };
}

const ok = (current: number, extra: Partial<PartResult> = {}): PartResult => ({ current, voltage: 0, state: "ok", ...extra });
const off: PartResult = { current: 0, voltage: 0, state: "off" };

function sim(parts: SimResult["parts"], faults: SimResult["faults"] = []): SimResult {
  return { nets: [], parts, faults, reads: {} };
}

describe("fault marks from fixture results", () => {
  it("draws an open loop's gap between its two holes", () => {
    const s = scene(3);
    const geo = geometry(s.layout, s.build);
    const marks = faultMarks(sim({ led1: off }, [{ kind: "open", partIds: ["r1", "led1"], gap: ["b5", "d6"] }]), s.build, geo);
    expect(marks).toEqual([{ type: "gap", a: geo.at("b5")!, b: geo.at("d6")!, holes: ["b5", "d6"] }]);
  });

  it("outlines the idle parts when the break is not located", () => {
    const s = scene(3);
    const geo = geometry(s.layout, s.build);
    const marks = faultMarks(sim({}, [{ kind: "open", partIds: ["led1"] }]), s.build, geo);
    expect(marks).toHaveLength(1);
    const m = marks[0]!;
    expect(m.type).toBe("idle");
    if (m.type !== "idle") return;
    const anode = geo.at("d6")!;
    expect(m.box.x).toBeLessThan(anode.x);
    expect(m.box.x + m.box.w).toBeGreaterThan(geo.at("d7")!.x);
  });

  it("follows a short's path through holes and supply terminals", () => {
    const s = scene(5);
    const geo = geometry(s.layout, s.build);
    const path = ["bat.+", "a2", "c2", "c6", "e6", "bat.-"];
    const marks = faultMarks(sim({}, [{ kind: "short", supplyId: "bat", path }]), s.build, geo);
    expect(marks).toEqual([{ type: "short", points: path.map((h) => geo.at(h)!) }]);
  });

  it("highlights both legs of a reversed LED, from the fault or from its state", () => {
    const s = scene(2);
    const geo = geometry(s.layout, s.build);
    for (const result of [sim({ led1: off }, [{ kind: "reversed", partId: "led1" }]), sim({ led1: { ...off, state: "reversed" } })]) {
      const marks = faultMarks(result, s.build, geo);
      expect(marks).toHaveLength(1);
      expect(marks[0]).toEqual({
        type: "reversed",
        partId: "led1",
        legs: [
          { pin: "anode", at: geo.at("d6")! },
          { pin: "cathode", at: geo.at("d5")! },
        ],
      });
    }
  });

  it("puts one smoke puff over a burnt LED's dome", () => {
    const s = scene(4);
    const geo = geometry(s.layout, s.build);
    const result = sim({ led1: { current: 0.2, voltage: 2, state: "burnt" } }, [{ kind: "overcurrent", partId: "led1", current: 0.2 }]);
    const marks = faultMarks(result, s.build, geo);
    expect(marks).toEqual([{ type: "burnt", partId: "led1", at: ledDome(s.build.parts.find((p) => p.id === "led1")!, geo)! }]);
    // The dome sits above its legs (row c), not on them.
    expect(marks[0]!.type === "burnt" && marks[0]!.at.y).toBeLessThan(geo.at("c5")!.y);
  });

  it("rings a floating input pin", () => {
    const s = scene(1);
    const build = { parts: [...s.build.parts, { id: "btn", kind: "button" as const, pins: { a: "h2", b: "h4" }, props: { pressed: 0 } }] };
    const geo = geometry(s.layout, build);
    expect(faultMarks(sim({}, [{ kind: "floating", partId: "btn", pin: "b" }]), build, geo)).toEqual([{ type: "floating", partId: "btn", at: geo.at("h4")! }]);
  });

  it("draws nothing for a circuit that works", () => {
    const s = scene(1);
    expect(faultMarks(sim({ led1: ok(0.012, { brightness: 0.6 }), r1: ok(0.012) }), s.build, geometry(s.layout, s.build))).toEqual([]);
  });
});

describe("current flow", () => {
  const s = scene(1);
  const geo = geometry(s.layout, s.build);
  const result = sim({ bat: ok(-0.012), w1: ok(0.012), r1: ok(0.012), led1: ok(0.012, { brightness: 0.6 }), w2: ok(-0.012) });

  it("runs dots along every conducting part except the battery, with direction from the current's sign", () => {
    const f = flows(result, s.build, geo);
    expect(f.map((x) => x.partId).sort()).toEqual(["led1", "r1", "w1", "w2"]);
    expect(f.find((x) => x.partId === "w2")!.reverse).toBe(true);
    expect(f.find((x) => x.partId === "r1")!.reverse).toBe(false);
    expect(f.find((x) => x.partId === "w1")!.d.startsWith("M")).toBe(true);
  });

  it("moves dots faster for more current, within bounds", () => {
    expect(flowSpeed(0.04)).toBeGreaterThan(flowSpeed(0.01));
    expect(flowSpeed(5)).toBe(flowSpeed(1));
    expect(flowSpeed(1e-4)).toBe(flowSpeed(0));
  });

  it("skips parts with no current and lights the strips under conducting legs", () => {
    expect(flows(sim({ led1: off }), s.build, geo)).toEqual([]);
    expect(liveHoles(result, s.build).sort()).toEqual(["a2", "b2", "b5", "bat.+", "bat.-", "d5", "d6", "e6"]);
  });

  it("keeps the dome a pitch off its legs, over the short one", () => {
    const dome = ledDome(s.build.parts.find((p) => p.id === "led1")!, geo)!;
    expect(Math.round(geo.at("d5")!.y - dome.y)).toBe(Math.round(0.95 * P));
    expect(Math.abs(dome.x - geo.at("d6")!.x)).toBeLessThan(0.1 * P);
    // Turned round, the dome moves to the other side: the silhouette tells the direction.
    const back = scene(2);
    expect(Math.abs(ledDome(back.build.parts.find((p) => p.id === "led1")!, geo)!.x - geo.at("d5")!.x)).toBeLessThan(0.1 * P);
  });

  it("leaves dots standing from + up to the break, and none while current runs", () => {
    const dead = (n: 1 | 2 | 3) => {
      const b = scene(n);
      return stalledFlows(sim(Object.fromEntries(b.build.parts.map((p) => [p.id, off]))), b.build, geometry(b.layout, b.build)).map((f) => f.partId);
    };
    expect(dead(2)).toEqual(["w1", "r1"]); // shut at the LED's door
    expect(dead(3)).toEqual(["w1", "r1"]); // the LED sits a column away
    expect(stalledFlows(result, s.build, geo)).toEqual([]);
    expect(stalledFlows(result, s.build, geo, true)).toEqual([]);
  });
});
