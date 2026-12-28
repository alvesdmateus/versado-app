import { describe, expect, it } from "bun:test";
import type { Build } from "@/lib/circuit";
import {
  autoPlace,
  clampView,
  fitScale,
  fitView,
  footprint,
  formatOhms,
  geometry,
  occupiedHoles,
  P,
  resistorBands,
  revealPoint,
  rotateOffset,
  rotationOf,
  snapPart,
  stepHole,
  suppliesOf,
  toWorld,
  wireRole,
  zoomAt,
  type ViewBounds,
} from "./geometry";

const RAILS = { columns: 12, rails: true };
const SMALL = { columns: 8, rails: false };
const bat: Build = { parts: [{ id: "bat", kind: "supply", pins: { "+": "bat.+", "-": "bat.-" }, props: { volts: 5 } }] };

describe("hole positions and hit-testing", () => {
  const geo = geometry(RAILS, bat);

  it("places holes one pitch apart, with the centre gap two pitches wide", () => {
    const a1 = geo.at("a1")!;
    expect(geo.at("a2")!.x - a1.x).toBe(P);
    expect(geo.at("b1")!.y - a1.y).toBe(P);
    expect(geo.at("f1")!.y - geo.at("e1")!.y).toBe(2 * P);
    expect(geo.at("-T1")!.y - geo.at("+T1")!.y).toBe(P);
    expect(geo.at("a13")).toBeNull();
    expect(geometry(SMALL).at("+T1")).toBeNull();
  });

  it("finds the nearest hole within the radius and nothing outside it", () => {
    const c5 = geo.at("c5")!;
    expect(geo.holeAt({ x: c5.x + 4, y: c5.y - 3 })).toBe("c5");
    expect(geo.holeAt({ x: c5.x + 0.45 * P, y: c5.y })).toBe("c5");
    expect(geo.holeAt({ x: c5.x + 0.6 * P, y: c5.y })).toBe("c6");
    // The middle of the centre channel is a pitch from both e and f: no hole within half a pitch.
    const mid = { x: c5.x, y: (geo.at("e5")!.y + geo.at("f5")!.y) / 2 };
    expect(geo.holeAt(mid)).toBeNull();
    expect(geo.holeAt({ x: -50, y: -50 })).toBeNull();
  });

  it("hit-tests off-board supply terminals", () => {
    const [s] = suppliesOf(bat);
    expect(geo.at("bat.+")).toEqual(s!.plus);
    expect(geo.holeAt({ x: s!.minus.x + 2, y: s!.minus.y + 2 })).toBe("bat.-");
  });

  it("outlines a whole strip: five holes of a column half, or a whole rail line", () => {
    const top = geo.stripRect("c4")!;
    const a4 = geo.at("a4")!;
    const e4 = geo.at("e4")!;
    expect(top.x).toBeLessThan(a4.x);
    expect(top.x + top.w).toBeGreaterThan(a4.x);
    expect(top.y).toBeLessThan(a4.y);
    expect(top.y + top.h).toBeGreaterThan(e4.y);
    expect(top.y + top.h).toBeLessThan(geo.at("f4")!.y);
    // Every hole of the strip glows the same outline.
    expect(geo.stripRect("a4")).toEqual(top);
    expect(geo.stripRect("h4")).not.toEqual(top);
    const rail = geo.stripRect("+T3")!;
    expect(rail.w).toBeGreaterThan(10 * P);
    expect(geo.stripRect("+T9")).toEqual(rail);
  });
});

describe("footprints and snapping", () => {
  const geo = geometry(RAILS, bat);

  it("rotates offsets a quarter turn clockwise on screen", () => {
    expect(rotateOffset(1, 0, 1)).toEqual({ x: 0, y: 1 });
    expect(rotateOffset(1, 0, 2)).toEqual({ x: -1, y: 0 });
    expect(rotateOffset(1, 0, 3)).toEqual({ x: 0, y: -1 });
    expect(footprint("resistor", 0).map((f) => f.dx)).toEqual([0, 3 * P]);
  });

  it("snaps legs to the nearest holes that fit", () => {
    const c3 = geo.at("c3")!;
    expect(snapPart("led", 0, { x: c3.x + 5, y: c3.y - 4 }, geo, new Set())).toEqual({ anode: "c3", cathode: "c4" });
    expect(snapPart("resistor", 0, c3, geo, new Set())).toEqual({ a: "c3", b: "c6" });
    expect(snapPart("led", 1, geo.at("a3")!, geo, new Set())).toEqual({ anode: "a3", cathode: "b3" });
  });

  it("moves to the next fitting hole when a leg would land on a taken hole or off the board", () => {
    const taken = new Set(["c4"]);
    const pins = snapPart("led", 0, geo.at("c3")!, geo, taken)!;
    expect(Object.values(pins)).not.toContain("c4");
    // At the right edge a resistor cannot reach four columns: it shifts left or fails.
    const edge = snapPart("resistor", 0, geo.at("c12")!, geo, new Set());
    expect(edge === null || Object.values(edge).every((h) => Number(h.slice(1)) <= 12)).toBe(true);
    // A vertical LED from e cannot reach across the centre gap (two pitches).
    const across = snapPart("led", 1, geo.at("e5")!, geo, new Set(["d5"]));
    expect(across === null || !Object.values(across).includes("f5")).toBe(true);
  });

  it("refuses a placement far from any hole", () => {
    expect(snapPart("led", 0, { x: -200, y: -200 }, geo, new Set())).toBeNull();
  });

  it("tracks occupied holes, ignoring the part being moved and the supply terminals", () => {
    const build: Build = {
      parts: [
        ...bat.parts,
        { id: "w1", kind: "wire", pins: { a: "bat.+", b: "a2" }, props: {} },
        { id: "led1", kind: "led", pins: { anode: "c5", cathode: "c6" }, props: {} },
      ],
    };
    expect([...occupiedHoles(build)].sort()).toEqual(["a2", "c5", "c6"]);
    expect([...occupiedHoles(build, ["led1"])]).toEqual(["a2"]);
  });

  it("reads a placed part's rotation back from its legs", () => {
    const led = { id: "l", kind: "led" as const, pins: { anode: "c5", cathode: "b5" }, props: {} };
    expect(rotationOf(led, geo.at)).toBe(3);
    expect(rotationOf({ ...led, pins: { anode: "c5", cathode: "c4" } }, geo.at)).toBe(2);
  });

  it("auto-places a tapped tray part on a free fit near a point", () => {
    const pins = autoPlace("resistor", geo.at("c6")!, geo, new Set(["c6"]))!;
    expect(pins).not.toBeNull();
    expect(Object.values(pins)).not.toContain("c6");
  });
});

describe("viewport", () => {
  const b: ViewBounds = { vw: 360, vh: 316, ww: 280, wh: 430, maxZ: 2.4 };

  it("never zooms out past the whole board or in past maxZ", () => {
    const fit = fitScale(b);
    expect(clampView({ z: 0.1, tx: 0, ty: 0 }, b).z).toBeCloseTo(fit);
    expect(clampView({ z: 9, tx: 0, ty: 0 }, b).z).toBe(2.4);
  });

  it("centres a board smaller than the viewport and opens no empty space when larger", () => {
    const fit = fitView(b);
    expect(fit.tx).toBeCloseTo((b.vw - b.ww * fit.z) / 2);
    const zoomed = clampView({ z: 2, tx: 500, ty: -5000 }, b);
    expect(zoomed.tx).toBe(0);
    expect(zoomed.ty).toBeCloseTo(b.vh - b.wh * 2);
  });

  it("keeps room above the board for a part that rises over it", () => {
    const tall = { ...b, top: 30 };
    // Pulled down as far as it goes, the board's top edge stops just under that room; without it, at the edge.
    expect(clampView({ z: 2, tx: 0, ty: 500 }, tall).ty).toBe(60);
    expect(clampView({ z: 2, tx: 0, ty: 500 }, b).ty).toBe(0);
    const whole = fitView(tall);
    expect(whole.z).toBeCloseTo(316 / 460);
    expect(whole.ty).toBeCloseTo(30 * whole.z);
  });

  it("zooms about a focal point, keeping the world point under it", () => {
    const v = clampView({ z: 1.2, tx: -40, ty: -60 }, b);
    const focal = { x: 180, y: 150 };
    const before = toWorld(v, focal);
    const after = toWorld(zoomAt(v, 1.4, focal, b), focal);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("pans just enough to reveal the keyboard cursor", () => {
    const v = clampView({ z: 2, tx: 0, ty: 0 }, b);
    const far = { x: 270, y: 420 };
    const r = revealPoint(v, far, b);
    expect(far.x * r.z + r.tx).toBeLessThanOrEqual(b.vw);
    expect(far.y * r.z + r.ty).toBeLessThanOrEqual(b.vh);
  });
});

describe("keyboard cursor, wires, resistor bands", () => {
  it("steps between holes and rails with the arrow keys, stopping at the edges", () => {
    expect(stepHole("c5", "ArrowRight", RAILS)).toBe("c6");
    expect(stepHole("e5", "ArrowDown", RAILS)).toBe("f5");
    expect(stepHole("a5", "ArrowUp", RAILS)).toBe("-T5");
    expect(stepHole("+T5", "ArrowUp", RAILS)).toBe("+T5");
    expect(stepHole("a1", "ArrowLeft", SMALL)).toBe("a1");
    expect(stepHole("a1", "ArrowUp", SMALL)).toBe("a1");
    expect(stepHole("c3", "End", SMALL)).toBe("c8");
  });

  it("colours wires by role: + side, − side, signal", () => {
    expect(wireRole({ id: "w", kind: "wire", pins: { a: "bat.+", b: "a1" }, props: {} })).toBe("plus");
    expect(wireRole({ id: "w", kind: "wire", pins: { a: "c1", b: "-B4" }, props: {} })).toBe("minus");
    expect(wireRole({ id: "w", kind: "wire", pins: { a: "c1", b: "c9" }, props: {} })).toBe("signal");
  });

  it("codes resistances as two digits, a multiplier and gold", () => {
    expect(resistorBands(330)).toEqual(["orange", "orange", "brown", "gold"]);
    expect(resistorBands(220)).toEqual(["red", "red", "brown", "gold"]);
    expect(resistorBands(10000)).toEqual(["brown", "black", "orange", "gold"]);
    expect(resistorBands(47)).toEqual(["yellow", "violet", "black", "gold"]);
  });

  it("prints resistances with their unit", () => {
    expect(formatOhms(330)).toBe("330 Ω");
    expect(formatOhms(4700)).toBe("4.7 kΩ");
    expect(formatOhms(10000)).toBe("10 kΩ");
    expect(formatOhms(1e6)).toBe("1 MΩ");
  });
});
