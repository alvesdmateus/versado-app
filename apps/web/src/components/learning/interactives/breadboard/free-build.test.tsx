import { afterEach, beforeAll, describe, expect, it } from "bun:test";
import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { LearningModule, ModuleSpec } from "@versado/core";
import i18n from "@/i18n";
import type { Build, Part } from "@/lib/circuit";
import { getInteractive } from "../index";
import type { Values } from "../types";
import { breadboard } from "./Breadboard";
import { freeHole, geometry, nearestHole, occupiedHoles, P, stepCursor } from "./geometry";
import { gateKind } from "./scenes";
import { Workbench } from "./Workbench";

// A variable keeps the API's sources out of the web type check.
const contentPath = "../../../../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => { modules: LearningModule[] }[] };
const modules = loadLearningContent().flatMap((c) => c.modules);
const specOf = (mode: number) => modules.find((m) => m.interactive === "breadboard" && m.spec.stage2Exploration.fixed?.mode === mode)!.spec;
const LOOP = specOf(0);
const PROTECT = specOf(4);

beforeAll(() => i18n.changeLanguage("en"));
afterEach(cleanup);

const gate = breadboard.build!;
const FREE = { build: 2, lit: 1 };
const wire = (id: string, a: string, b: string): Part => ({ id, kind: "wire", pins: { a, b }, props: {} });
const resistor = (a: string, b: string): Part => ({ id: "resistor1", kind: "resistor", pins: { a, b }, props: { ohms: 220 } });
const wired = (spec: ModuleSpec, target: Values, ...parts: Part[]): Build => ({ parts: [...gate.start(spec, target).parts, ...parts] });

/** One build for each way to go wrong, and one that works, on both benches. */
const BUILDS: { name: string; spec: ModuleSpec; target: Values; parts: Part[]; kind: string | undefined; mark: string | null }[] = [
  { name: "both wires in the LED's columns", spec: LOOP, target: FREE, parts: [wire("wire1", "bat.+", "b3"), wire("wire2", "bat.-", "d4")], kind: undefined, mark: null },
  { name: "the same with the battery turned round", spec: LOOP, target: { ...FREE, turned: 1 }, parts: [wire("wire1", "bat.+", "b4"), wire("wire2", "bat.-", "d3")], kind: undefined, mark: null },
  { name: "one wire only", spec: LOOP, target: FREE, parts: [wire("wire1", "bat.+", "b3")], kind: "open", mark: "gap" },
  { name: "wires crossed", spec: LOOP, target: FREE, parts: [wire("wire1", "bat.+", "b4"), wire("wire2", "bat.-", "d3")], kind: "reversed", mark: "reversed" },
  { name: "both wires in one column", spec: LOOP, target: FREE, parts: [wire("wire1", "bat.+", "b3"), wire("wire2", "bat.-", "d3")], kind: "short", mark: "short" },
  { name: "an end along the row", spec: LOOP, target: FREE, parts: [wire("wire1", "bat.+", "b3"), wire("wire2", "bat.-", "a6")], kind: "row", mark: "row" },
  { name: "an end across the gap", spec: LOOP, target: FREE, parts: [wire("wire1", "bat.+", "b3"), wire("wire2", "bat.-", "g4")], kind: "gap", mark: "gap" },
  { name: "a plain wire where the resistor goes", spec: PROTECT, target: FREE, parts: [wire("wire1", "c2", "c5")], kind: "burnt", mark: "burnt" },
  { name: "the resistor in its place", spec: PROTECT, target: FREE, parts: [resistor("c2", "c5")], kind: undefined, mark: null },
];

describe("the learner's own wiring as an answer", () => {
  for (const { name, spec, target, parts, kind, mark } of BUILDS) {
    it(`${name}: ${kind ?? "lights"}, ${mark ? "marked where it goes wrong" : "unmarked"}`, async () => {
      const value = wired(spec, target, ...parts);
      const verdict = gate.evaluate(value, target, spec);
      expect({ correct: verdict.correct, kind: verdict.kind }).toEqual({ correct: !kind, kind: kind as typeof verdict.kind });
      const props = { spec, stage: 3 as const, values: {}, target, anchorT: 1, changed: null, build: { value, onChange: () => {} } };
      const { container, rerender } = render(<breadboard.Board {...props} verdict={null} />);
      // Nothing gives the answer away before Power.
      expect(container.querySelector("[data-fault]")).toBeNull();
      expect(container.querySelector(".bb-flow")).toBeNull();
      rerender(<breadboard.Board {...props} verdict={verdict} />);
      const drawn = () => [...container.querySelectorAll("[data-fault]")].map((m) => m.getAttribute("data-fault"));
      // An LED that burns flares first, and smokes after.
      if (mark) await waitFor(() => expect(drawn()).toContain(mark), { timeout: 4000 });
      else expect(drawn()).toEqual([]);
    });
  }

  it("does not pass before anything is placed, and never through control values", () => {
    for (const spec of [LOOP, PROTECT]) {
      expect(gate.evaluate(gate.start(spec, FREE), FREE, spec).correct).toBe(false);
      expect(breadboard.predictionControls(spec, FREE)).toEqual([]);
      expect(breadboard.evaluate({ outWire: 1, backWire: 1, resistor: 2 }, FREE, 0, spec).correct).toBe(false);
    }
  });

  it("says where the fault is, with its holes", () => {
    const say = (parts: Part[]) => {
      const value = wired(LOOP, FREE, ...parts);
      const { container } = render(<breadboard.Board spec={LOOP} stage={3} values={{}} target={FREE} anchorT={1} changed={null} build={{ value }} verdict={gate.evaluate(value, FREE, LOOP)} />);
      const text = [...container.querySelectorAll("[aria-live]")].map((e) => e.textContent).join(" ");
      cleanup();
      return text;
    };
    expect(say([wire("wire1", "bat.+", "b3"), wire("wire2", "bat.-", "a6")])).toContain("Not joined: a6 and a4 share a row, but sit in different columns.");
    expect(say([wire("wire1", "bat.+", "b3"), wire("wire2", "bat.-", "g4")])).toContain("the centre gap lies between g4 and a4");
    expect(say([wire("wire1", "bat.+", "b3")])).toMatch(/The loop is open between (a4 and battery −|battery − and a4)/);
  });

  it("Stage 4 keeps the learner's wiring when it works, and shows a working one when it does not", () => {
    const drawn = (parts: Part[]) => {
      const { container } = render(<breadboard.Board spec={LOOP} stage={4} values={{}} target={FREE} anchorT={1} changed={null} build={{ value: wired(LOOP, FREE, ...parts) }} verdict={null} />);
      const out = { html: container.innerHTML, lit: container.textContent!.includes("LED lit") };
      cleanup();
      return out;
    };
    const own = drawn([wire("wire1", "bat.+", "b3"), wire("wire2", "bat.-", "d4")]);
    const broken = drawn([wire("wire1", "bat.+", "b3")]);
    expect([own.lit, broken.lit]).toEqual([true, true]);
    expect(own.html).not.toBe(broken.html);
  });

  it("no lesson in the course is answered this way yet: they keep their controls and choices", () => {
    for (const m of modules) {
      const def = getInteractive(m.interactive);
      if (!def) continue;
      const { stage3Prediction, retentionHooks, practice } = m.spec;
      const targets = [stage3Prediction.target, retentionHooks.reviewTarget, ...(retentionHooks.reviewVariants ?? []).map((v) => v.target), ...(practice?.items ?? []).map((i) => i.target)];
      for (const target of targets) if (target) expect([m.id, def.build?.asked(m.spec, target) ?? false]).toEqual([m.id, false]);
    }
  });

  it("a lesson without such a bench ignores the flag", () => {
    expect(gateKind(2, { build: 2, column: 3 })).toBe("strip");
    expect(gateKind(0, { build: 1 })).toBe("build");
    expect(gateKind(0, { build: 2 })).toBe("free");
  });
});

describe("finding holes", () => {
  const build = gate.start(LOOP, FREE);
  const geo = geometry({ columns: 10, rails: false }, build);

  it("the arrows reach the battery from the first column, and come back", () => {
    const go = (from: string, ...keys: string[]) => keys.reduce((h, k) => stepCursor(h, k, geo, build), from);
    expect(go("a1", "ArrowLeft")).toBe("bat.+");
    expect(go("e1", "ArrowLeft")).toBe("bat.-");
    expect(go("a1", "ArrowLeft", "ArrowDown")).toBe("bat.-");
    expect(go("a1", "ArrowLeft", "ArrowDown", "ArrowUp", "ArrowUp")).toBe("bat.+");
    expect(go("e1", "ArrowLeft", "ArrowRight")).toBe("d1");
    expect(go("bat.+", "ArrowLeft")).toBe("bat.+");
    expect(go("c3", "ArrowLeft")).toBe("c2");
  });

  it("a finger beside a hole means that hole, and over a taken one the nearest free hole of its strip", () => {
    const at = (h: string, dx = 0, dy = 0) => ({ x: geo.at(h)!.x + dx, y: geo.at(h)!.y + dy });
    const taken = occupiedHoles(build);
    expect(freeHole(at("c6", 6, -5), geo, taken, P)).toBe("c6");
    // The LED's long leg is in a3: never the hole of another column, however near.
    expect(freeHole(at("a3", 4, 0), geo, taken, 1.2 * P)).toBe("b3");
    expect(freeHole(at("a3"), geo, taken, 0.5 * P)).toBeNull();
    expect(nearestHole(at("bat.+", 12, 8), geo, P)).toBe("bat.+");
    expect(nearestHole({ x: -200, y: -200 }, geo, P)).toBeNull();
  });
});

describe("the bench by keyboard", () => {
  let current: Build;
  function Bench({ start, still = false, tray = [] as const }: { start: Build; still?: boolean; tray?: readonly ("resistor" | "led")[] }) {
    const [build, setBuild] = useState(start);
    current = build;
    return <Workbench layout={{ columns: 10, rails: false }} build={build} onBuildChange={setBuild} still={still} tray={tray} wires locked={start.parts.map((p) => p.id)} powered={false} label="Wire it" />;
  }
  const board = () => screen.getByRole("application");
  const keys = (...names: string[]) => names.forEach((key) => fireEvent.keyDown(board(), { key }));
  const placed = () => current.parts.filter((p) => !["bat", "led1"].includes(p.id));

  it("wires, moves, puts back and removes, and says each step", () => {
    render(<Bench start={gate.start(LOOP, FREE)} />);
    const said = () => [...document.querySelectorAll("[aria-live]")].map((e) => e.textContent).join("");
    keys("Home", "ArrowLeft");
    expect(said()).toBe("battery −");
    keys("Enter");
    expect(said()).toBe("Wire from battery −");
    keys("ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "Enter");
    expect(placed()).toEqual([wire("wire1", "bat.-", "d4")]);
    expect(said()).toBe("Wire from battery − to d4");
    // What is on the board can be read at any time.
    expect(document.getElementById(board().getAttribute("aria-describedby")!.split(" ")[0]!)!.textContent).toBe("LED, long leg in a3, short leg in a4; wire from battery − to d4");

    // Take the end up again and set it one column on.
    keys("Enter", "ArrowRight", "Enter");
    expect(placed()).toEqual([wire("wire1", "bat.-", "d5")]);
    // Up and back down in the same hole is no change: the build is the very same object.
    const before = current;
    keys("Enter", "Enter");
    expect(current).toBe(before);
    keys("Enter", "ArrowRight", "Escape", "ArrowLeft", "Delete");
    expect(placed()).toEqual([]);
    expect(said()).toBe("Wire removed");
  });

  it("never offers more than two kinds of thing, and never moves what the task placed", () => {
    render(<Bench start={gate.start(LOOP, FREE)} tray={["resistor", "led"]} />);
    const tray = within(screen.getByRole("group", { name: "Parts tray" }));
    expect(tray.getAllByRole("button").map((b) => b.getAttribute("aria-label")).filter((n) => !n!.startsWith("Zoom"))).toEqual(["Resistor", "Wire"]);
    keys("Home", "ArrowRight", "ArrowRight", "ArrowUp", "ArrowUp", "Delete", "Enter", "ArrowDown", "Enter");
    expect(current.parts.find((p) => p.id === "led1")!.pins).toEqual({ anode: "a3", cathode: "a4" });
  });

  it("a screen reader's click takes a part from the tray, and the bin puts it away", () => {
    render(<Bench start={gate.start(LOOP, FREE)} tray={["resistor"]} />);
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Resistor" }), { detail: 0 });
    keys("ArrowDown", "Enter");
    expect(placed().map((p) => [p.kind, p.pins])).toEqual([["resistor", { a: "d5", b: "d8" }]]);
    keys("Enter");
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(placed()).toEqual([]);
  });

  it("takes no changes once the build has passed", () => {
    const start = gate.start(LOOP, FREE);
    render(<Bench start={start} still />);
    expect(screen.queryByRole("application")).toBeNull();
    expect(screen.queryByRole("button", { name: "Wire" })).toBeNull();
    fireEvent.keyDown(screen.getByRole("img"), { key: "Enter" });
    expect(current).toBe(start);
  });
});
