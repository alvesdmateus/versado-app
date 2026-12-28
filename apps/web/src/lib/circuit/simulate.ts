/**
 * DC circuit simulator for the electronics course (contract in `types.ts`).
 *
 * Pipeline:
 * 1. Nets (`netlist.ts`): strips and rails, joined by wires, closed switches and pressed buttons.
 * 2. Elements on nets: resistors, potentiometers (two resistors split by `turn`), buzzers (a
 *    resistor), LEDs (piecewise-linear diode: open below its knee, then `LED_SERIES_OHMS`, so it
 *    drops exactly its forward voltage at the rated current), supplies and mcu outputs (ideal source behind `SOURCE_OHMS`, stamped as a
 *    Norton equivalent so a dead short stays solvable), mcu input pulls (`PULL_OHMS`).
 * 3. Nodal analysis per connected group (one reference node each), dense Gaussian elimination,
 *    repeated until every LED's on/off state agrees with its voltage. An LED above `LED_BURN_AMPS`
 *    burns (the hottest one first) and is re-solved as open.
 * 4. PWM: channels start high together, so one period splits into a few DC intervals; each is solved
 *    and results are time-weighted (average current → LED brightness, as a real LED looks).
 * 5. Part states and diagnostic faults (open loop + gap, short + path, reversed, overcurrent, floating).
 *
 * Never throws: an odd build degrades to every part "off".
 */
import { holePosition, stripKey } from "./breadboard";
import { makeDsu, solveDense, stampConductance } from "./linear";
import { buildNetlist, isWireLike } from "./netlist";
import {
  LED_BURN_AMPS,
  LED_COLORS,
  LED_RATED_AMPS,
  PART_PINS,
  SHORT_AMPS,
  type BoardLayout,
  type Build,
  type Fault,
  type HoleId,
  type Part,
  type PartResult,
  type PartState,
  type SimResult,
  type Simulate,
  type SimulateOptions,
} from "./types";

/** Internal resistance of a supply or mcu pin (Ω): a wire across one draws volts / 0.1 A. */
export const SOURCE_OHMS = 0.1;
/** LED resistance once it conducts (Ω). */
export const LED_SERIES_OHMS = 10;
/** Buzzer modelled as a resistor (Ω); it sounds above `BUZZER_MIN_AMPS` from + to -. */
export const BUZZER_OHMS = 120;
export const BUZZER_MIN_AMPS = 1e-3;
/** Internal pull-up / pull-down resistor of an mcu input (Ω). */
export const PULL_OHMS = 45_000;
/** Logic-high level of the dev board (V); digital inputs read 1 at or above half of it. */
export const MCU_VOLTS = 3.3;
export const DIGITAL_THRESHOLD_VOLTS = MCU_VOLTS / 2;
export const ADC_MAX = 1023;
/** Potentiometer value when `props.ohms` is missing (Ω). */
export const DEFAULT_POT_OHMS = 10_000;
/** Below this a part counts as carrying no current (A); keeps solver leakage from lighting things. */
export const CONDUCT_AMPS = 1e-6;

const MIN_OHMS = 0.01;
const GMIN = 1e-9;
const FALLBACK_GMIN = 1e-6;
const G_SOURCE = 1 / SOURCE_OHMS;
const G_LED = 1 / LED_SERIES_OHMS;
/** A supply's internal resistance: `props.ohms` when given (a coin cell's 50 Ω), else `SOURCE_OHMS`. */
const supplyConductance = (ohms: number | undefined) => 1 / Math.max(num(ohms, SOURCE_OHMS), MIN_OHMS);
/** LED state hysteresis (V): on needs a real forward current, off needs a clear excess over vf. */
const ON_MARGIN = 1e-10;
const OFF_MARGIN = 1e-9;
const MCU_SIGNAL_PINS = ["D2", "D4", "D5", "A0"] as const;
/** The voltage an LED starts to conduct at: `forwardVolts` is what it drops at the rated current. */
export const ledKnee = (forwardVolts: number) => forwardVolts - LED_RATED_AMPS * LED_SERIES_OHMS;
const LOAD_KINDS = new Set<string>(["resistor", "led", "buzzer", "potentiometer"]);

interface Terminal {
  node: number;
  hole: HoleId;
}

/** Two-terminal element; current is measured from `a` to `b` through the element. */
type Element = ResistorElement | SourceElement | DiodeElement;
interface ResistorElement {
  type: "R";
  a: Terminal;
  b: Terminal;
  g: number;
  partId: string;
  /** mcu pull resistor: inside the board, never part of a learner's loop. */
  internal: boolean;
}
/** Source driving `b` (+) above `a` (-); `duty` set for PWM pins. */
interface SourceElement {
  type: "V";
  a: Terminal;
  b: Terminal;
  volts: number;
  /** Conductance of the internal resistance (1 / ohms). */
  g: number;
  duty?: number;
  partId: string;
}
/** LED: `a` anode, `b` cathode. */
interface DiodeElement {
  type: "D";
  a: Terminal;
  b: Terminal;
  vf: number;
  partId: string;
}

interface Phase {
  weight: number;
  mid: number;
}

interface PhaseSolution extends Phase {
  v: Float64Array;
  on: Uint8Array;
}

interface McuInput {
  partId: string;
  pin: string;
  hole: HoleId;
  gnd: HoleId;
  pulled: boolean;
}

const num = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));

export const simulate: Simulate = (build, layout, options) => {
  try {
    return run(build, layout, options ?? {});
  } catch {
    return degraded(build);
  }
};

/** Last resort: every placed part "off", nothing solved. */
function degraded(build: Build): SimResult {
  const parts: Record<string, PartResult> = {};
  for (const part of Array.isArray(build?.parts) ? build.parts : []) {
    if (!part || typeof part.id !== "string") continue;
    const placed = Object.values(part.pins ?? {}).every((h) => typeof h === "string");
    parts[part.id] = { current: 0, voltage: 0, state: placed ? "off" : "unplaced", ...(part.kind === "led" ? { brightness: 0 } : {}) };
  }
  return { nets: [], parts, faults: [], reads: {} };
}

function run(build: Build, layout: BoardLayout, options: SimulateOptions): SimResult {
  const netlist = buildNetlist(build, layout);
  const parts = (Array.isArray(build?.parts) ? build.parts : []).filter((p): p is Part => !!p && typeof p.id === "string");
  const partOrder = new Map(parts.map((p, i) => [p.id, i]));
  const pinModes = options.pinModes ?? {};

  // ── Nodes: one per net that touches an element (or a switch/button, for the open-loop graph).
  const nodeOfRoot = new Map<string, number>();
  const term = (hole: HoleId): Terminal => {
    const root = netlist.rootOf(hole);
    let node = nodeOfRoot.get(root);
    if (node === undefined) {
      node = nodeOfRoot.size;
      nodeOfRoot.set(root, node);
    }
    return { node, hole };
  };
  const nodeOfHole = (hole: HoleId) => nodeOfRoot.get(netlist.rootOf(hole));

  // ── Elements
  const elements: Element[] = [];
  const partElements = new Map<string, number[]>();
  const add = (el: Element) => {
    const list = partElements.get(el.partId);
    if (list) list.push(elements.length);
    else partElements.set(el.partId, [elements.length]);
    elements.push(el);
  };
  /** Open switches and released buttons: breaks the learner placed on purpose. */
  const breaks: { partId: string; a: Terminal; b: Terminal }[] = [];
  const mcuInputs: McuInput[] = [];
  const mcu3v3 = new Map<string, number>();

  for (const part of parts) {
    const pins = netlist.placed.get(part.id);
    if (!pins) continue;
    // placedPins guarantees every pin of the kind is present.
    const at = (name: string) => term(pins[name]!);
    const props = part.props ?? {};
    switch (part.kind) {
      case "supply":
        add({ type: "V", a: at("-"), b: at("+"), volts: num(props.volts, 0), g: supplyConductance(props.ohms), partId: part.id });
        break;
      case "resistor": {
        const ohms = num(props.ohms, Number.NaN);
        if (ohms >= 0) add({ type: "R", a: at("a"), b: at("b"), g: 1 / Math.max(ohms, MIN_OHMS), partId: part.id, internal: false });
        break;
      }
      case "led": {
        const color = LED_COLORS[Math.trunc(num(props.color, 0))] ?? LED_COLORS[0];
        add({ type: "D", a: at("anode"), b: at("cathode"), vf: ledKnee(color.forwardVolts), partId: part.id });
        break;
      }
      case "buzzer":
        add({ type: "R", a: at("+"), b: at("-"), g: 1 / BUZZER_OHMS, partId: part.id, internal: false });
        break;
      case "potentiometer": {
        const total = Math.max(num(props.ohms, DEFAULT_POT_OHMS), MIN_OHMS * 2);
        const turn = clamp(num(props.turn, 0.5), 0, 1);
        add({ type: "R", a: at("a"), b: at("wiper"), g: 1 / Math.max(total * turn, MIN_OHMS), partId: part.id, internal: false });
        add({ type: "R", a: at("wiper"), b: at("b"), g: 1 / Math.max(total * (1 - turn), MIN_OHMS), partId: part.id, internal: false });
        break;
      }
      case "switch":
      case "button":
        if (!isWireLike(part)) breaks.push({ partId: part.id, a: at("a"), b: at("b") });
        break;
      case "mcu": {
        const gnd = at("GND");
        mcu3v3.set(part.id, elements.length);
        add({ type: "V", a: gnd, b: at("3V3"), volts: MCU_VOLTS, g: G_SOURCE, partId: part.id });
        for (const pin of MCU_SIGNAL_PINS) {
          const mode = pinModes[`${part.id}.${pin}`];
          if (!mode) continue;
          if (mode.mode === "output") add({ type: "V", a: gnd, b: at(pin), volts: mode.level ? MCU_VOLTS : 0, g: G_SOURCE, partId: part.id });
          else if (mode.mode === "pwm") add({ type: "V", a: gnd, b: at(pin), volts: MCU_VOLTS, duty: clamp(num(mode.duty, 0), 0, 1), g: G_SOURCE, partId: part.id });
          else if (mode.mode === "input") {
            const pulled = mode.pull === "up" || mode.pull === "down";
            if (pulled) add({ type: "R", a: at(pin), b: mode.pull === "up" ? at("3V3") : gnd, g: 1 / PULL_OHMS, partId: part.id, internal: true });
            mcuInputs.push({ partId: part.id, pin, hole: pins[pin]!, gnd: pins.GND!, pulled });
          }
        }
        break;
      }
      default:
        break;
    }
  }

  const nodeCount = nodeOfRoot.size;
  const diodes = elements.flatMap((el, k) => (el.type === "D" ? [{ k, el }] : []));

  // ── One reference node per electrically connected group keeps the matrix regular.
  const groups = makeDsu(nodeCount);
  for (const el of elements) groups.union(el.a.node, el.b.node);
  const rowOf = new Int32Array(nodeCount);
  const grounded = new Set<number>();
  let size = 0;
  for (let i = 0; i < nodeCount; i++) {
    const root = groups.find(i);
    if (grounded.has(root)) rowOf[i] = size++;
    else {
      grounded.add(root);
      rowOf[i] = -1;
    }
  }
  const row = (node: number) => rowOf[node]!;

  const sourceVolts = (el: SourceElement, mid: number) => (el.duty === undefined ? el.volts : el.duty > mid ? el.volts : 0);
  const burnt = new Uint8Array(elements.length);

  const solveLinear = (on: Uint8Array, mid: number, extraGmin: number): Float64Array | null => {
    const a = new Float64Array(size * size);
    const b = new Float64Array(size);
    const conduct = (i: number, j: number, g: number) => stampConductance(a, size, row(i), row(j), g);
    const inject = (i: number, current: number) => {
      const r = row(i);
      if (r >= 0) b[r] = b[r]! + current;
    };
    elements.forEach((el, k) => {
      if (el.type === "R") conduct(el.a.node, el.b.node, el.g);
      else if (el.type === "V") {
        const volts = sourceVolts(el, mid);
        conduct(el.a.node, el.b.node, el.g);
        inject(el.b.node, volts * el.g);
        inject(el.a.node, -volts * el.g);
      } else if (on[k] && !burnt[k]) {
        conduct(el.a.node, el.b.node, G_LED);
        inject(el.a.node, el.vf * G_LED);
        inject(el.b.node, -el.vf * G_LED);
      } else conduct(el.a.node, el.b.node, GMIN);
    });
    if (extraGmin > 0) for (let r = 0; r < size; r++) a[r * size + r] = a[r * size + r]! + extraGmin;
    const x = solveDense(a, b, size);
    if (!x) return null;
    const v = new Float64Array(nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const r = row(i);
      v[i] = r >= 0 ? x[r]! : 0;
    }
    return v;
  };

  /** Solves one DC interval, flipping LED states until each agrees with its own voltage. */
  const solvePhase = (mid: number, on: Uint8Array): Float64Array | null => {
    let v: Float64Array | null = null;
    for (let iter = 0; iter < 64; iter++) {
      v = solveLinear(on, mid, 0) ?? solveLinear(on, mid, FALLBACK_GMIN);
      if (!v) return null;
      const wrong: number[] = [];
      let worst = -1;
      let worstBy = 0;
      for (const { k, el } of diodes) {
        if (burnt[k]) continue;
        const excess = v[el.a.node]! - v[el.b.node]! - el.vf;
        const by = on[k] ? ON_MARGIN - excess : excess - OFF_MARGIN;
        if (by > 0) {
          wrong.push(k);
          if (by > worstBy) {
            worstBy = by;
            worst = k;
          }
        }
      }
      if (wrong.length === 0) break;
      if (iter < 8) for (const k of wrong) on[k] = on[k] ? 0 : 1;
      else on[worst] = on[worst] ? 0 : 1;
    }
    return v;
  };

  // ── PWM intervals: channels start high together, so each duty is a cut in the period.
  const duties = elements.flatMap((el) => (el.type === "V" && el.duty !== undefined && el.duty > 0 && el.duty < 1 ? [el.duty] : []));
  const cuts = [...new Set([0, 1, ...duties])].sort((x, y) => x - y);
  const phases: Phase[] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const start = cuts[i]!;
    const end = cuts[i + 1]!;
    phases.push({ weight: end - start, mid: (start + end) / 2 });
  }

  // ── Solve; burn the hottest over-limit LED and re-solve until nothing else burns.
  const burnAmps = new Map<number, number>();
  let solutions: PhaseSolution[] = [];
  for (let round = 0; round <= diodes.length; round++) {
    solutions = [];
    const on = new Uint8Array(elements.length);
    for (const { k } of diodes) on[k] = burnt[k] ? 0 : 1;
    let hottest = -1;
    let hottestAmps = LED_BURN_AMPS;
    for (const phase of phases) {
      let v = solvePhase(phase.mid, on);
      if (!v) {
        v = new Float64Array(nodeCount);
        on.fill(0);
      }
      solutions.push({ ...phase, v, on: on.slice() });
      for (const { k, el } of diodes) {
        if (!on[k] || burnt[k]) continue;
        const amps = (v[el.a.node]! - v[el.b.node]! - el.vf) / LED_SERIES_OHMS;
        if (amps > hottestAmps) {
          hottestAmps = amps;
          hottest = k;
        }
      }
    }
    if (hottest < 0 || options.burn === false) break;
    burnt[hottest] = 1;
    burnAmps.set(hottest, hottestAmps);
  }

  // ── Time-weighted element currents and node voltages.
  const currentIn = (el: Element, k: number, s: PhaseSolution): number => {
    const vd = s.v[el.a.node]! - s.v[el.b.node]!;
    if (el.type === "R") return el.g * vd;
    if (el.type === "V") return el.g * (sourceVolts(el, s.mid) + vd);
    return s.on[k] && !burnt[k] ? Math.max(0, (vd - el.vf) / LED_SERIES_OHMS) : 0;
  };
  const avgI = new Float64Array(elements.length);
  const peakI = new Float64Array(elements.length);
  const maxReverse = new Float64Array(elements.length).fill(-Infinity);
  const litOnce = new Uint8Array(elements.length);
  const avgV = new Float64Array(nodeCount);
  for (const s of solutions) {
    for (let i = 0; i < nodeCount; i++) avgV[i] = avgV[i]! + s.weight * s.v[i]!;
    elements.forEach((el, k) => {
      const amps = currentIn(el, k, s);
      avgI[k] = avgI[k]! + s.weight * amps;
      peakI[k] = Math.max(peakI[k]!, Math.abs(amps));
      if (el.type === "D") {
        maxReverse[k] = Math.max(maxReverse[k]!, s.v[el.b.node]! - s.v[el.a.node]!);
        if (s.on[k] && !burnt[k] && amps > CONDUCT_AMPS) litOnce[k] = 1;
      }
    });
  }
  const amps = (k: number | undefined) => (k === undefined ? 0 : avgI[k]!);
  const voltAt = (hole: HoleId | undefined) => {
    const node = hole === undefined ? undefined : nodeOfHole(hole);
    return node === undefined ? 0 : avgV[node]!;
  };

  // ── Currents through wire-like parts: share each net's element currents over its links.
  const wireAmps = wireCurrents(parts, netlist.placed, netlist.rootOf, elements, avgI);

  // ── Part results
  const results: Record<string, PartResult> = {};
  for (const part of parts) {
    const pins = netlist.placed.get(part.id);
    if (!pins) {
      results[part.id] = { current: 0, voltage: 0, state: "unplaced", ...(part.kind === "led" ? { brightness: 0 } : {}) };
      continue;
    }
    const els = partElements.get(part.id) ?? [];
    const k = els[0];
    const [first = "", second = ""] = PART_PINS[part.kind];
    const voltage = voltAt(pins[first]) - voltAt(pins[second]);
    const flowing = (current: number): PartState => (Math.abs(current) > CONDUCT_AMPS ? "ok" : "off");
    switch (part.kind) {
      case "supply": {
        const delivered = amps(k);
        results[part.id] = { current: -delivered, voltage, state: flowing(delivered) };
        break;
      }
      case "resistor":
      case "potentiometer": {
        const anyFlow = els.some((e) => Math.abs(avgI[e]!) > CONDUCT_AMPS);
        results[part.id] = { current: amps(k), voltage, state: anyFlow ? "ok" : "off", ...(part.kind === "potentiometer" ? { onward: amps(els[1]) } : {}) };
        break;
      }
      case "buzzer": {
        const current = amps(k);
        const state = current > BUZZER_MIN_AMPS ? "ok" : current < -BUZZER_MIN_AMPS ? "reversed" : "off";
        results[part.id] = { current, voltage, state };
        break;
      }
      case "led": {
        const el = k === undefined ? undefined : elements[k];
        if (k === undefined || el?.type !== "D") {
          results[part.id] = { current: 0, voltage, state: "off", brightness: 0 };
        } else if (burnt[k]) {
          results[part.id] = { current: 0, voltage, state: "burnt", brightness: 0 };
        } else {
          const current = amps(k);
          const lit = current > CONDUCT_AMPS && litOnce[k] === 1;
          const state = lit ? "ok" : maxReverse[k]! > el.vf ? "reversed" : "off";
          results[part.id] = { current: lit ? current : 0, voltage, state, brightness: lit ? clamp(current / LED_RATED_AMPS, 0, 1) : 0 };
        }
        break;
      }
      case "wire":
      case "switch":
      case "button": {
        if (isWireLike(part)) {
          const current = wireAmps.get(part.id) ?? 0;
          results[part.id] = { current, voltage: 0, state: flowing(current) };
        } else results[part.id] = { current: 0, voltage, state: "off" };
        break;
      }
      case "mcu":
        results[part.id] = { current: -amps(mcu3v3.get(part.id)), voltage, state: "ok" };
        break;
      default:
        results[part.id] = { current: 0, voltage: 0, state: "off" };
    }
  }

  // ── Faults
  const faults: Fault[] = [];

  // Short: a source pushing more than SHORT_AMPS, with the hole path from its + to its -.
  const shorted = new Set<string>();
  elements.forEach((el, k) => {
    if (el.type !== "V" || shorted.has(el.partId) || peakI[k]! <= SHORT_AMPS) return;
    shorted.add(el.partId);
    const links: [HoleId, HoleId][] = [];
    for (const part of parts) {
      const pins = netlist.placed.get(part.id);
      if (pins && isWireLike(part)) links.push([pins.a!, pins.b!]);
    }
    elements.forEach((other, j) => {
      if (other.type !== "V" && peakI[j]! > SHORT_AMPS / 2) links.push([other.a.hole, other.b.hole]);
    });
    faults.push({ kind: "short", supplyId: el.partId, path: holePath(el.b.hole, el.a.hole, links) });
  });

  for (const { k, el } of diodes) {
    const peak = burnAmps.get(k);
    if (peak !== undefined) faults.push({ kind: "overcurrent", partId: el.partId, current: peak });
  }
  for (const part of parts) if (results[part.id]?.state === "reversed") faults.push({ kind: "reversed", partId: part.id });

  faults.push(...openFaults());

  // Floating inputs and reads.
  const reads: Record<string, number> = {};
  const driven = drivenNodes();
  for (const input of mcuInputs) {
    const node = nodeOfHole(input.hole);
    const floating = !input.pulled && (node === undefined || !driven.has(node));
    if (floating) faults.push({ kind: "floating", partId: input.partId, pin: input.pin });
    const volts = floating ? 0 : voltAt(input.hole) - voltAt(input.gnd);
    reads[`${input.partId}.${input.pin}`] =
      input.pin === "A0" ? Math.round(clamp(volts / MCU_VOLTS, 0, 1) * ADC_MAX) : volts >= DIGITAL_THRESHOLD_VOLTS ? 1 : 0;
  }

  return { nets: netlist.nets, parts: results, faults, reads };

  /** Nodes with a conducting path to a source terminal (a level is set there). */
  function drivenNodes(): Set<number> {
    const adj: number[][] = Array.from({ length: nodeCount }, () => []);
    const seeds: number[] = [];
    elements.forEach((el, k) => {
      if (el.type === "D" && (!litOnce[k] || burnt[k])) return;
      adj[el.a.node]!.push(el.b.node);
      adj[el.b.node]!.push(el.a.node);
      if (el.type === "V") seeds.push(el.a.node, el.b.node);
    });
    const seen = new Set<number>(seeds);
    const queue = [...seeds];
    for (let n = queue.pop(); n !== undefined; n = queue.pop()) {
      for (const m of adj[n]!) {
        if (!seen.has(m)) {
          seen.add(m);
          queue.push(m);
        }
      }
    }
    return seen;
  }

  /**
   * Open loops: a part whose every edge is a bridge of the circuit graph (sources, loads, switches)
   * has no closed loop through it. Bridges that touch are grouped; each group with a load is one fault.
   */
  function openFaults(): Fault[] {
    interface Edge {
      u: number;
      v: number;
      partId: string;
      role: "source" | "load" | "internal" | "break";
    }
    const edges: Edge[] = elements.map((el) => ({
      u: el.a.node,
      v: el.b.node,
      partId: el.partId,
      role: el.type === "V" ? "source" : el.type === "R" && el.internal ? "internal" : "load",
    }));
    for (const br of breaks) edges.push({ u: br.a.node, v: br.b.node, partId: br.partId, role: "break" });
    if (!edges.some((e) => e.role === "source")) return [];

    const bridge = findBridges(nodeCount, edges);
    const degree = new Int32Array(nodeCount);
    for (const e of edges) {
      degree[e.u] = degree[e.u]! + 1;
      degree[e.v] = degree[e.v]! + 1;
    }
    const allBridged = new Map<string, boolean>();
    edges.forEach((e, i) => allBridged.set(e.partId, (allBridged.get(e.partId) ?? true) && bridge[i] === 1));

    const component = makeDsu(nodeCount);
    for (const e of edges) component.union(e.u, e.v);
    const poweredComponents = new Set(edges.filter((e) => e.role === "source").map((e) => component.find(e.u)));
    const sourceNodes = new Set(edges.flatMap((e) => (e.role === "source" ? [e.u, e.v] : [])));

    const holesAt = new Map<number, HoleId[]>();
    for (const pins of netlist.placed.values()) {
      for (const hole of Object.values(pins)) {
        const node = nodeOfHole(hole);
        if (node === undefined) continue;
        const list = holesAt.get(node);
        if (!list) holesAt.set(node, [hole]);
        else if (!list.includes(hole)) list.push(hole);
      }
    }
    const holesOf = (nodes: Iterable<number>) => [...nodes].flatMap((n) => holesAt.get(n) ?? []);

    const bridgeGroups = makeDsu(nodeCount);
    edges.forEach((e, i) => {
      if (bridge[i]) bridgeGroups.union(e.u, e.v);
    });
    const grouped = new Map<number, Edge[]>();
    edges.forEach((e, i) => {
      if (!bridge[i]) return;
      const key = bridgeGroups.find(e.u);
      const list = grouped.get(key);
      if (list) list.push(e);
      else grouped.set(key, [e]);
    });

    const kindOf = new Map(parts.map((p) => [p.id, p.kind]));
    const out: Fault[] = [];
    for (const groupEdges of grouped.values()) {
      const ids = new Set<string>();
      const nodes = new Set<number>();
      for (const e of groupEdges) {
        nodes.add(e.u);
        nodes.add(e.v);
        const kind = kindOf.get(e.partId);
        if (allBridged.get(e.partId) && (e.role === "load" || (e.role === "source" && kind === "supply"))) ids.add(e.partId);
      }
      if (![...ids].some((id) => LOAD_KINDS.has(kindOf.get(id) ?? ""))) {
        // A supply hanging by one terminal while its loads sit on the other side only (both leads of
        // a loop on +): no load is a bridge, yet nothing can flow. Name the dangling terminal.
        const supply = [...ids].find((id) => kindOf.get(id) === "supply");
        if (!supply) continue;
        const root = component.find(anyNodeOf(groupEdges));
        const loads = edges.filter((e) => e.role === "load" && LOAD_KINDS.has(kindOf.get(e.partId) ?? "") && component.find(e.u) === root);
        if (loads.length === 0) continue;
        const leafHoles = holesOf([...nodes].filter((n) => degree[n] === 1));
        const gap = closestPair(leafHoles, holesOf(loads.flatMap((e) => [e.u, e.v])));
        const partIds = [supply, ...new Set(loads.map((e) => e.partId))].sort((x, y) => (partOrder.get(x) ?? 0) - (partOrder.get(y) ?? 0));
        out.push(gap ? { kind: "open", partIds, gap } : { kind: "open", partIds });
        continue;
      }
      const leaves = [...nodes].filter((n) => degree[n] === 1);
      const leafHoles = holesOf(leaves);
      const anyNode = groupEdges[0]!.u;
      let gap: [HoleId, HoleId] | undefined;
      if (!poweredComponents.has(component.find(anyNode))) {
        gap = closestPair(leafHoles, holesOf(sourceNodes));
      } else if (leaves.length >= 2) {
        gap = closestPair(leafHoles, leafHoles);
      } else if (leaves.length === 1) {
        // One loose end: the break most likely closes onto the side at the furthest voltage.
        const leaf = leaves[0]!;
        const root = component.find(leaf);
        let target = -1;
        let spread = 0;
        for (let n = 0; n < nodeCount; n++) {
          const d = Math.abs(avgV[n]! - avgV[leaf]!);
          if (component.find(n) === root && d > spread) {
            spread = d;
            target = n;
          }
        }
        if (target >= 0) gap = closestPair(leafHoles, holesAt.get(target) ?? []);
      }
      const partIds = [...ids].sort((x, y) => (partOrder.get(x) ?? 0) - (partOrder.get(y) ?? 0));
      out.push(gap ? { kind: "open", partIds, gap } : { kind: "open", partIds });
    }
    return out;
  }

  function anyNodeOf(list: { u: number }[]): number {
    return list[0]!.u;
  }

  /** The two holes, on different nets, nearest each other on the board (off-board pins last). */
  function closestPair(from: HoleId[], to: HoleId[]): [HoleId, HoleId] | undefined {
    let best: [HoleId, HoleId] | undefined;
    let bestDistance = Infinity;
    for (const x of from) {
      const px = holePosition(x, layout);
      for (const y of to) {
        if (nodeOfHole(x) === nodeOfHole(y)) continue;
        const py = holePosition(y, layout);
        const distance = px && py ? Math.hypot(px.x - py.x, px.y - py.y) : px || py ? 1e6 : 2e6;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = [x, y];
        }
      }
    }
    return best;
  }
}

/** Bridge edges (Tarjan); parallel edges and self-loops are never bridges. */
function findBridges(nodeCount: number, edges: { u: number; v: number }[]): Uint8Array {
  const adj: number[][] = Array.from({ length: nodeCount }, () => []);
  edges.forEach((e, i) => {
    if (e.u === e.v) return;
    adj[e.u]!.push(i);
    adj[e.v]!.push(i);
  });
  const disc = new Int32Array(nodeCount).fill(-1);
  const low = new Int32Array(nodeCount);
  const bridge = new Uint8Array(edges.length);
  let time = 0;
  const visit = (u: number, parentEdge: number) => {
    disc[u] = low[u] = time++;
    for (const i of adj[u]!) {
      if (i === parentEdge) continue;
      const e = edges[i]!;
      const w = e.u === u ? e.v : e.u;
      if (disc[w]! < 0) {
        visit(w, i);
        low[u] = Math.min(low[u]!, low[w]!);
        if (low[w]! > disc[u]!) bridge[i] = 1;
      } else low[u] = Math.min(low[u]!, disc[w]!);
    }
  };
  for (let u = 0; u < nodeCount; u++) if (disc[u]! < 0) visit(u, -1);
  return bridge;
}

/**
 * Shortest strip-to-strip route from one hole to another over the given links, as the holes the
 * current passes: start, each link's two ends, end. Falls back to [from, to].
 */
export function holePath(from: HoleId, to: HoleId, links: [HoleId, HoleId][]): HoleId[] {
  const start = stripKey(from);
  const goal = stripKey(to);
  if (start === goal) return [from, to];
  const adj = new Map<string, { enter: HoleId; exit: HoleId; next: string }[]>();
  const link = (x: HoleId, y: HoleId) => {
    const key = stripKey(x);
    const list = adj.get(key) ?? [];
    list.push({ enter: x, exit: y, next: stripKey(y) });
    adj.set(key, list);
  };
  for (const [x, y] of links) {
    link(x, y);
    link(y, x);
  }
  const prev = new Map<string, { from: string; enter: HoleId; exit: HoleId }>();
  const queue = [start];
  const seen = new Set([start]);
  for (let head = 0; head < queue.length && !seen.has(goal); head++) {
    const key = queue[head]!;
    for (const step of adj.get(key) ?? []) {
      if (seen.has(step.next)) continue;
      seen.add(step.next);
      prev.set(step.next, { from: key, enter: step.enter, exit: step.exit });
      queue.push(step.next);
    }
  }
  if (!seen.has(goal)) return [from, to];
  const hops: HoleId[] = [];
  for (let key = goal; key !== start; ) {
    const step = prev.get(key)!;
    hops.unshift(step.enter, step.exit);
    key = step.from;
  }
  const path = [from, ...hops, to];
  return path.filter((hole, i) => i === 0 || hole !== path[i - 1]);
}

/**
 * Currents through ideal links (wires, closed switches, pressed buttons). Inside one net, current
 * entering each strip from elements must leave over the links; links share it as equal resistances.
 */
function wireCurrents(
  parts: Part[],
  placed: Map<string, Record<string, HoleId>>,
  rootOf: (hole: HoleId) => string,
  elements: Element[],
  avgI: Float64Array,
): Map<string, number> {
  const out = new Map<string, number>();
  const linksByNet = new Map<string, { partId: string; a: string; b: string }[]>();
  for (const part of parts) {
    const pins = placed.get(part.id);
    if (!pins || !isWireLike(part)) continue;
    const root = rootOf(pins.a!);
    const list = linksByNet.get(root) ?? [];
    list.push({ partId: part.id, a: stripKey(pins.a!), b: stripKey(pins.b!) });
    linksByNet.set(root, list);
  }
  if (linksByNet.size === 0) return out;

  const inflow = new Map<string, number>();
  const addFlow = (hole: HoleId, current: number) => {
    const key = stripKey(hole);
    inflow.set(key, (inflow.get(key) ?? 0) + current);
  };
  elements.forEach((el, k) => {
    addFlow(el.a.hole, -avgI[k]!);
    addFlow(el.b.hole, avgI[k]!);
  });

  for (const links of linksByNet.values()) {
    const strips = [...new Set(links.flatMap((l) => [l.a, l.b]))];
    const index = new Map(strips.map((s, i) => [s, i]));
    const n = strips.length - 1; // strip 0 is the reference
    const potential = new Float64Array(strips.length);
    if (n > 0) {
      const a = new Float64Array(n * n);
      const b = new Float64Array(n);
      for (const l of links) stampConductance(a, n, (index.get(l.a) ?? 0) - 1, (index.get(l.b) ?? 0) - 1, 1);
      for (let s = 1; s < strips.length; s++) b[s - 1] = inflow.get(strips[s]!) ?? 0;
      const x = solveDense(a, b, n);
      if (x) potential.set(x, 1);
    }
    for (const l of links) out.set(l.partId, potential[index.get(l.a) ?? 0]! - potential[index.get(l.b) ?? 0]!);
  }
  return out;
}
