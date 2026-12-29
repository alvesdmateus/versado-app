/**
 * `breadboard` lesson board (Electronics course). Contract: the header of
 * `apps/api/src/content/electronics.ts`; one board, the lesson picks its mode with `fixed.mode`.
 * Builds per mode live in `scenes.ts`.
 *
 * - Stage 1: the mode's silent film (`ModeDef.anchor`), showing what its caption says. No numbers,
 *   signs or fault marks.
 * - Stage 2: the mode's bench, built from the lesson's controls and always powered, so every
 *   control change re-simulates at once. Controls also exist on the board: tap a wire end to plug it
 *   in or pull it out (loop), tap the LED to turn it round (polarity), tap the resistor to swap it for a
 *   plain wire and back (protect), a rail of standard values under the board (dim, calc), drag the + wire's end over
 *   the holes or along its rails (strips), tap the switch (switch).
 * - Stage 3, by target:
 *   - pick a board (`answer` = a miss code): one mini board per option, shuffled by `target.seed`;
 *     after the check every board powers, so each miss shows its own fault mark (knobs then turn by themselves);
 *   - pick an outcome (`brightness` in the switch lesson): the build powered, then the change runs; the
 *     dim lesson keeps the board before the swap beside the one after it;
 *   - pick a value (calc): the learner's own resistor is fitted, and Power shows the current it lets
 *     through beside the goal;
 *   - strips practice (`column`/`row`): place the free end, powered after the check;
 *   - build (`build: 1`): the lesson's own controls set the build; the check simulates it and
 *     grades `lit` / `faults`;
 *   - wire it yourself (`build: 2`, modes with a `ModeDef.free` bench): the learner places the parts and
 *     Power is their answer. No controls: the build is a `BuildGate` answer, judged by `judgeBuild`, and
 *     its one fault (short, burnt, reversed, row, gap, open, bypass) is marked where it sits. The kinds
 *     are `byKind` names. A spaced check has no Power button: its target keeps to the other gates.
 * - Stage 4: the learner's own wiring when they built one that works, or else the working build, two of them where the formula sets two side by side (pair), (or the outcome's after-state), powered.
 */
import { useContext, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ModuleSpec } from "@versado/core";
import { judgeBuild, simulate, type Build, type HoleId, type Part, type SimResult } from "@/lib/circuit";
import { bandColor, GROUND, INK, SEAM } from "../../bands";
import { BoardSpeechContext, Tag } from "../board-kit";
import { ChoiceGrid } from "../../controls";
import { OwnControls } from "../setup-note";
import { DragArea, PlaneHandle, RAIL_CROSS, RAIL_GUTTER, Rails, useBoardInput, type RailBinding } from "../rail";
import type { BoardProps, BuildAnswer, BuildGate, ControlDef, InteractiveDefinition, Values, Verdict } from "../types";
import { formatOhms, geometry, OX, P, suppliesOf, type Geometry, type Pt, type Rect } from "./geometry";
import { usePrefersReducedMotion } from "@/lib/motion";
import { BenchStyles, Clips, Faults, FlowDots, formatAmps, formatRange, GlowDefs, LiveStrips, Meters, Parts, Plate, StripGlow, Supplies, type LegTags } from "./layers";
import { dialCentre, faultMarks, flows, litLeds, liveHoles, pinPoints, stalledFlows, turnAt } from "./marks";
import { describeBuild } from "./describe";
import {
  calcOptions,
  endHole,
  gateCodes,
  gateKind,
  MISS_KINDS,
  knobRange,
  loopAmps,
  modeDef,
  nearestStop,
  ROWS,
  sameStrip,
  stopIndex,
  STOPS,
  STRIP_COLUMN,
  stripStart,
  stripTarget,
  type Ctx,
  type FreeBench,
  type ModeDef,
  type Moment,
  type Scene,
} from "./scenes";
import { BENCH_H, BENCH_W, burntLeds, looseEnd, useSurge, Workbench, type Frame } from "./Workbench";

const LETTERS = ["a", "b", "c", "d"] as const;

const modeOf = (spec: ModuleSpec | undefined) => spec?.stage2Exploration.fixed?.mode;
const fixedOf = (spec: ModuleSpec) => spec.stage2Exploration.fixed ?? {};

/** The build the simulator sees: loose wires are off the board. */
export function circuitOf(s: Scene): Build {
  return s.loose.length ? { parts: s.build.parts.filter((p) => !s.loose.includes(p.id)) } : s.build;
}

/** LED colours by `LED_COLORS` index, as `learn` keys. */
const COLORS = ["red", "yellow", "green", "blue"] as const;
const byName = (c: ControlDef): ControlDef => ({ ...c, choices: COLORS.map((_, i) => i), choiceLabels: Object.fromEntries(COLORS.map((name, i) => [i, `lesson.choice.breadboard.${name}`])), columns: 4 });

/** A part pulled out hovers this far above its holes (see `Workbench`'s `loose`). */
const PULLED = 0.35;
const looseParts = (s: Scene) => s.loose.map((wireId) => (s.build.parts.find((p) => p.id === wireId)?.kind === "wire" ? { wireId, t: 0 } : { wireId, t: PULLED, drop: true }));

/** Stage-2 controls as the runner shows them (a toggle is two named states). */
function stageControls(spec: ModuleSpec): ControlDef[] {
  return spec.stage2Exploration.controls.map((c) => ({
    variableName: c.variableName,
    label: c.label,
    min: c.min,
    max: c.max,
    step: c.step,
    colorToken: c.colorToken,
    ...(c.controlType === "toggle" && c.stateLabels ? { choices: [c.min, c.max], optionLabels: c.stateLabels } : {}),
  }));
}

function stageInitials(spec: ModuleSpec): Values {
  return Object.fromEntries(spec.stage2Exploration.controls.map((c) => [c.variableName, c.initial]));
}

/** A build item starts from the Stage-2 bench, with the loop lesson's wires both pulled out. */
function buildStart(spec: ModuleSpec, target: Values): Values {
  const v = stageInitials(spec);
  if (modeOf(spec) === 0) return { ...v, outWire: 0, backWire: 0 };
  if (modeOf(spec) === 4) return {}; // the resistor is still to place
  if (modeOf(spec) === 8 && target.legs !== undefined) return {}; // the knob is still to wire
  return v;
}

/** The values that complete a build item (guided demonstrations and assisted presets). */
function buildSolution(mode: number | undefined, target: Values): Values {
  if (mode === 0) return { outWire: 1, backWire: 1 };
  if (mode === 1) return { flip: 0, legs: target.legs ?? 0 };
  if (mode === 4) return { resistor: 2 };
  if (mode === 5) return { ohms: target.ohms ?? 1000 };
  if (mode === 6) return { ohms: target.ohms ?? 150, color: target.color ?? 0 };
  if (mode === 8) return target.legs === undefined ? { turn: target.turn ?? 1 } : { legs: target.legs };
  if (mode === 7) return { layout: target.layout ?? 1, removed: target.removed ?? 1 };
  if (mode === 3) return { closed: target.lit === 0 ? 0 : 1, side: target.side ?? 0 };
  return {};
}

/**
 * Practice names the long leg by its side of the board: "toward +" would hand over the answer. The
 * learner has to follow the wires, and with the battery turned round the other side is right.
 */
function legSides({ optionLabels: _labels, ...c }: ControlDef, target: Values): ControlDef {
  const [left, right] = target.turned === 1 ? [1, 0] : [0, 1];
  return { ...c, choices: [left!, right!], choiceLabels: { [left!]: "lesson.choice.breadboard.left", [right!]: "lesson.choice.breadboard.right" } };
}

/** Practice places the resistor instead of switching it on: one place works, two are the lesson's misses. */
function resistorPlaces({ optionLabels: _labels, ...c }: ControlDef): ControlDef {
  const places = { 9: "across", 2: "after", 8: "oneColumn" };
  return { ...c, max: 9, choices: [9, 2, 8], columns: 3, choiceLabels: Object.fromEntries(Object.entries(places).map(([v, key]) => [v, `lesson.choice.breadboard.${key}`])) };
}

/** The two names the formula gives the LED's legs ("anode", "cathode"), written on the legs in Stage 4. */
function legNames(spec: ModuleSpec): LegTags | undefined {
  const [anode, cathode] = ["rose", "slate"].map((token) => spec.stage4Formalization.colorMapping.find((m) => m.colorToken === token)?.symbol.split(" ")[0]);
  return anode && cathode ? { anode, cathode } : undefined;
}

/** The formula's symbols on the board in Stage 4 of the strips lesson: the two strips of one column, then the gap. */
function clipNames(spec: ModuleSpec) {
  const holes = [`a${STRIP_COLUMN}`, `j${STRIP_COLUMN}`, null];
  return spec.stage4Formalization.colorMapping.slice(0, 3).map((m, i) => ({ hole: holes[i]!, text: m.symbol, color: bandColor(m.colorToken) }));
}

function predictionControls(spec: ModuleSpec, target: Values): ControlDef[] {
  const mode = modeOf(spec);
  const def = modeDef(mode);
  const kind = gateKind(mode, target);
  if (!def) return [];
  if (kind === "board") {
    const codes = gateCodes(mode, target);
    if (codes.length < 2) return [];
    return [
      {
        variableName: "answer",
        label: "Board",
        min: Math.min(...codes),
        max: Math.max(...codes),
        step: 1,
        colorToken: "amber",
        choices: codes,
        ...(def.grid ? { columns: codes.length } : {}),
        choiceLabels: Object.fromEntries(codes.map((code, i) => [code, `lesson.choice.breadboard.${LETTERS[i]}`])),
      },
    ];
  }
  if (kind === "outcome" && def.answerKey) {
    return [
      {
        variableName: def.answerKey,
        label: "LED",
        min: Math.min(...def.options),
        max: Math.max(...def.options),
        step: 0.5,
        colorToken: "emerald",
        choices: [...def.options],
        choiceLabels: def.optionKeys?.(target),
        columns: def.options.length,
      },
    ];
  }
  if (kind === "value") {
    const options = calcOptions(target, fixedOf(spec).volts).map((o) => o.ohms);
    const label = spec.stage2Exploration.controls.find((c) => c.variableName === "ohms")?.label ?? "Resistor";
    return [{ variableName: "answer", label, min: options[0]!, max: options[options.length - 1]!, step: 0.01, colorToken: "amber", choices: options, optionLabels: options.map(formatOhms) }];
  }
  if (kind === "strip") {
    // Rows are printed as letters, so they are read as letters too.
    return stageControls(spec).flatMap((c) => (c.variableName === "column" ? [c] : c.variableName === "row" ? [{ ...c, optionLabels: ROWS }] : []));
  }
  if (kind === "build" && mode === 8 && target.legs !== undefined) {
    const legs = { 11: "bothEnds", 0: "middleAndEnd", 12: "middleOnly" };
    return [{ variableName: "legs", label: "Knob legs", min: 0, max: 12, step: 1, colorToken: "blue", choices: [11, 0, 12], columns: 3, choiceLabels: Object.fromEntries(Object.entries(legs).map(([v, key]) => [v, `lesson.choice.breadboard.${key}`])) }];
  }
  if (kind === "build") return stageControls(spec).map((c) => (c.variableName === "color" ? byName(c) : mode === 1 ? legSides(c, target) : mode === 4 ? resistorPlaces(c) : c));
  return [];
}

/** The bench of a task the learner wires themselves. */
const freeBench = (spec: ModuleSpec, target: Values) => modeDef(modeOf(spec))!.free!({ fixed: fixedOf(spec), target });
const partIds = (build: Build) => build.parts.map((p) => p.id);
/** What Power makes of the learner's wiring. */
const judgeFree = (build: Build, bench: FreeBench, target: Values) => judgeBuild(build, bench.layout, { lit: target.lit ?? 1, preset: partIds(bench.build) });

const gate: BuildGate = {
  asked: (spec, target) => gateKind(modeOf(spec), target) === "free",
  start: (spec, target) => freeBench(spec, target).build,
  evaluate(build, target, spec) {
    const { lit, fault } = judgeFree(build, freeBench(spec, target), target);
    return fault ? { correct: false, delta: lit - (target.lit ?? 1), kind: fault.kind } : { correct: true, delta: 0 };
  },
};

/** LEDs lit and faults found when a build powers up (the build gate's outcome keys). */
export function buildOutcome(s: Scene): { lit: number; faults: number; sim: SimResult } {
  const circuit = circuitOf(s);
  const sim = simulate(circuit, s.layout);
  return { lit: litLeds(sim, circuit), faults: sim.faults.length, sim };
}

function evaluate(values: Values, target: Values, _tolerance: number, spec?: ModuleSpec): Verdict {
  const mode = modeOf(spec);
  const def = modeDef(mode);
  const kind = gateKind(mode, target);
  // Wired by the learner: `gate` judges it, no control holds it.
  if (!def || !spec || kind === "free") return { correct: false, delta: 0 };
  if (kind === "board" || kind === "none") {
    const picked = values.answer;
    if (picked === undefined || !Number.isFinite(picked)) return { correct: false, delta: 0 };
    if (picked === (target.answer ?? 0)) return { correct: true, delta: 0 };
    return { correct: false, delta: 0, kind: MISS_KINDS[picked] };
  }
  if (kind === "outcome" && def.answerKey) {
    const picked = values[def.answerKey];
    const truth = target[def.answerKey]!;
    if (picked === undefined) return { correct: false, delta: 0 };
    if (Math.abs(picked - truth) < 1e-9) return { correct: true, delta: 0 };
    return { correct: false, delta: picked - truth, kind: def.outcomeKinds?.[picked] };
  }
  if (kind === "strip") {
    const end = endHole(values.column ?? 1, values.row ?? 0, fixedOf(spec).columns);
    const goal = stripTarget(target);
    if (sameStrip(end, goal)) return { correct: true, delta: 0 };
    const [col, goalCol] = [Number(end.slice(1)), Number(goal.slice(1))];
    const sameSide = end[0]! <= "e" === goal[0]! <= "e";
    // On the short leg's strip, + meets the return wire directly: the LED is skipped.
    const missKind = col === goalCol ? "gap" : col === goalCol + 1 && sameSide ? "bypass" : "row";
    return { correct: false, delta: col - goalCol, kind: missKind };
  }
  if (kind === "value") {
    const picked = values.answer;
    if (picked === undefined) return { correct: false, delta: 0 };
    if (Math.abs(picked - target.ohms!) < 1e-6) return { correct: true, delta: 0 };
    return { correct: false, delta: picked - target.ohms!, kind: calcOptions(target, fixedOf(spec).volts).find((o) => Math.abs(o.ohms - picked) < 1e-6)?.kind };
  }
  if (mode === 5 || mode === 6) {
    // Set the dial: the resistor asked for, and in the calc lesson its LED.
    const ohms = nearestStop(values.ohms ?? 0);
    if (ohms === target.ohms && (mode === 5 || Math.round(values.color ?? 0) === target.color)) return { correct: true, delta: 0 };
    return { correct: false, delta: ohms - (target.ohms ?? ohms), kind: mode === 5 ? "bigger" : undefined };
  }
  if (mode === 8) {
    if (target.legs === undefined) return { correct: Math.abs((values.turn ?? 0) - (target.turn ?? 1)) < 0.03, delta: (values.turn ?? 0) - (target.turn ?? 1) };
    // A dimmer is a knob that changes the current; the simulator decides.
    const [from, to] = knobRange({ fixed: fixedOf(spec), target }, values.legs);
    if (values.legs !== undefined && Math.min(from, to) > 0 && Math.abs(from - to) > 1e-3) return { correct: true, delta: 0 };
    return { correct: false, delta: 0, kind: values.legs === undefined ? undefined : MISS_KINDS[values.legs] };
  }
  // Build: simulate the learner's bench and grade the outcome keys the target names.
  const { lit, faults, sim } = buildOutcome(def.bench(values, { fixed: fixedOf(spec), target }));
  const ok = (target.lit === undefined || lit === target.lit) && (target.faults === undefined || faults === target.faults);
  if (mode === 3) {
    // Still lit: the bridge is down. Dark, but with the switch and the LED in each other's place: `swap`.
    if (!ok) return { correct: false, delta: lit - (target.lit ?? lit), kind: "unchanged" };
    if (target.side !== undefined && values.side !== target.side) return { correct: false, delta: 0, kind: "swap" };
  }
  if (ok) return { correct: true, delta: 0 };
  if (mode === 4) return { correct: false, delta: lit - (target.lit ?? lit), kind: MISS_KINDS[values.resistor ?? 10] ?? "bare" };
  // Two chained LEDs with one pulled out: both dark.
  if (mode === 7) return { correct: false, delta: lit - (target.lit ?? lit), kind: lit === 0 ? "ownPath" : undefined };
  const fault = sim.faults[0]?.kind;
  return { correct: false, delta: lit - (target.lit ?? lit), kind: fault === "open" || fault === "reversed" ? fault : undefined };
}

/** A spaced check has no rail to leave room for: its board gives the gutter back. */
function framed(def: ModeDef | undefined, alone: boolean): ModeDef | undefined {
  if (!alone || !def?.frame?.gutter) return def;
  return { ...def, frame: { ...def.frame, height: def.frame.height - def.frame.gutter, gutter: 0 } };
}

function Board({ spec, stage, values, target, verdict, anchorT, input, build, guide, alone = false }: BoardProps) {
  const fixed = fixedOf(spec);
  const mode = modeOf(spec);
  const def = useMemo(() => framed(modeDef(mode), alone), [mode, alone]);
  const label = stage === 1 ? spec.stage1Anchoring.caption : stage === 3 ? spec.stage3Prediction.challengePrompt : stage === 4 ? spec.stage4Formalization.caption : spec.stage2Exploration.prompt;
  if (!def) {
    // Modes 9–16 are still to do: an empty board of the lesson's size.
    return <Workbench layout={{ columns: fixed.columns ?? 16, rails: fixed.rails === 1 }} build={{ parts: [] }} powered={false} label={label} />;
  }
  const lesson: Ctx = { fixed, target: {} };
  if (stage === 1) return <Film moment={def.anchor(anchorT, lesson)} frame={def.frame} frozen={def.frozen} label={label} silent />;
  if (stage === 2) {
    return <Bench def={def} mode={mode!} ctx={lesson} values={values} input={input} powered label={label} />;
  }
  const ctx: Ctx = { fixed, target };
  const kind = gateKind(mode, target);
  if (stage === 4 && def.pair) {
    const names = spec.stage4Formalization.colorMapping.map((m) => ({ text: m.symbol, color: bandColor(m.colorToken) }));
    return <Pair scenes={def.pair(ctx)} names={names} frame={def.frame} label={label} />;
  }
  if (stage === 4) {
    const s = kind === "outcome" && def.outcome ? def.outcome(ctx, true) : def.working(ctx);
    // The rule is about the loop the learner has just wired, when they did so on this visit.
    const own = kind === "free" && build && !judgeFree(build.value, def.free!(ctx), target).fault ? build.value : undefined;
    return (
      <Workbench
        layout={s.layout}
        build={own ?? circuitOf(s)}
        powered
        frame={own && !inFocus(own, s.layout, def.frame) ? { height: def.frame!.height } : def.frame}
        legTags={mode === 1 ? legNames(spec) : undefined}
        frozen={def.frozen}
        meters={s.meters}
        goal={s.goal}
        share={s.share}
        currentTag={def.frozen ? spec.stage4Formalization.colorMapping.find((m) => m.colorToken === "violet")?.symbol : undefined}
        grid={def.grid}
        highlight={def.grid ? [`a${STRIP_COLUMN}`, `j${STRIP_COLUMN}`] : undefined}
        clipTags={def.grid ? clipNames(spec) : undefined}
        label={label}
      />
    );
  }
  const guiding = guide !== null && guide !== undefined;
  if (kind === "board") {
    const codes = gateCodes(mode, target);
    const canPick = !!input?.controls.some((c) => c.variableName === "answer");
    const powered = verdict !== null || (guiding && guide! >= 0.5);
    const gate = (at: Ctx) => (
      <Gate
        boards={codes.map((code) => def.board?.(code, at) ?? def.working(at))}
        picked={values.answer === undefined ? undefined : codes.indexOf(values.answer)}
        powered={powered}
        frame={def.frame}
        clips={def.grid}
        seeThrough={target.clips === 1}
        onPick={canPick ? (i) => input!.onChange("answer", codes[i]!) : undefined}
        label={label}
      />
    );
    return mode === 8 ? <Turning on={powered}>{(turn) => gate({ fixed, target: { ...target, turn } })}</Turning> : gate(ctx);
  }
  if (kind === "outcome" && def.compare) {
    const after = verdict !== null || (guiding && guide! >= 0.5);
    return <Compare scenes={def.compare(ctx)} after={after} told={after || target.amps === 1} frame={def.frame} label={label} />;
  }
  if (kind === "value" && def.fitted) {
    const s = def.fitted(values.answer, ctx);
    // Checked: what was left over is no longer a question.
    const share = s.share && verdict ? { ...s.share, left: "volts" as const } : s.share;
    return <Workbench layout={s.layout} build={s.build} powered={verdict !== null} frame={def.frame} meters={s.meters} goal={s.goal} share={share} label={label} />;
  }
  if (kind === "outcome" && def.outcome) {
    // Powered from the start; the check (or the guided demo) runs the change the learner predicted.
    const s = def.outcome(ctx, verdict !== null || (guiding && guide! >= 0.5));
    return <Workbench layout={s.layout} build={s.build} loose={looseParts(s)} powered frozen={def.frozen} frame={def.frame} meters={s.meters} label={label} />;
  }
  if (kind === "free" && !guiding) return <FreeBoard def={def} ctx={ctx} answer={build} judged={verdict !== null} label={label} />;
  if ((kind === "build" || kind === "free") && guiding && def.demo) return <Film moment={def.demo(guide!, ctx)} frame={def.frame} frozen={def.frozen} label={label} />;
  if (kind === "build" && mode === 8 && target.legs !== undefined) {
    return (
      <Turning on={verdict !== null}>
        {(turn) => <Bench def={def} mode={mode} ctx={{ fixed, target: { ...target, turn } }} values={values} input={input} powered={verdict !== null} label={label} />}
      </Turning>
    );
  }
  if (kind === "strip" || kind === "build") {
    return <Bench def={def} mode={mode!} ctx={ctx} values={values} input={input} powered={verdict !== null || guiding} faults={!guiding} label={label} />;
  }
  return <Workbench layout={{ columns: fixed.columns ?? 10, rails: false }} build={{ parts: [] }} powered={false} label={label} />;
}

/** Whether every end of the build shows in the camera's crop. */
function inFocus(build: Build, layout: Scene["layout"], frame: Frame | undefined): boolean {
  const focus = frame?.focus;
  if (!focus) return true;
  const geo = geometry(layout, build);
  return build.parts.every((p) =>
    Object.values(p.pins).every((h) => {
      const at = h ? geo.at(h) : null;
      return !at || (at.x >= focus.x && at.y >= focus.y && at.x <= focus.x + focus.w && at.y <= focus.y + focus.h);
    }),
  );
}

const nothing = () => {};

/** The learner's own wiring: live until Power, then one mark where it goes wrong. */
function FreeBoard({ def, ctx, answer, judged, label }: { def: ModeDef; ctx: Ctx; answer: BuildAnswer | undefined; judged: boolean; label: string }) {
  const bench = useMemo(() => def.free!(ctx), [def, ctx.fixed, ctx.target]); // eslint-disable-line react-hooks/exhaustive-deps
  const build = answer?.value ?? bench.build;
  const fault = useMemo(() => (judged ? judgeFree(build, bench, ctx.target).fault : null), [judged, build, bench, ctx.target]);
  return (
    <Workbench
      layout={bench.layout}
      build={build}
      onBuildChange={answer?.onChange ?? nothing}
      still={!answer?.onChange}
      tray={bench.tray}
      wires={bench.wires}
      defaults={bench.defaults}
      locked={partIds(bench.build)}
      powered={judged}
      fault={fault}
      meters={bench.meters}
      frame={def.frame}
      grid
      label={label}
    />
  );
}

/**
 * The mode's bench built from control values, with the controls also on the board: taps on the
 * part a toggle changes, and for the strips lesson the free end's rails and in-plane grip.
 */
function Bench({
  def,
  mode,
  ctx,
  values,
  input,
  powered,
  faults = true,
  label,
}: {
  def: ModeDef;
  mode: number;
  ctx: Ctx;
  values: Values;
  input: BoardProps["input"];
  powered: boolean;
  faults?: boolean;
  label: string;
}) {
  const s = useMemo(() => def.bench(values, ctx), [def, values, ctx.fixed, ctx.target]); // eslint-disable-line react-hooks/exhaustive-deps
  const { can, set } = useBoardInput(input, values);
  const strips = mode === 2;
  const overlay = (toScreen: (p: Pt) => Pt, geo: Geometry): ReactNode => {
    const at = (h: HoleId | null | undefined) => (h ? geo.at(h) : null);
    const part = (id: string) => s.build.parts.find((p) => p.id === id);
    if (strips) {
      const lead = part("w+");
      const endPt = at(lead?.pins.b);
      if (!endPt) return null;
      const end = toScreen(endPt);
      const col1 = toScreen(geo.at("a1")!);
      const rowY = (v: number) => {
        const lo = Math.max(0, Math.min(9, Math.floor(v)));
        const hi = Math.min(9, lo + 1);
        const [a, b] = [toScreen(geo.at(`${ROWS[lo]}1`)!).y, toScreen(geo.at(`${ROWS[hi]}1`)!).y];
        return a + (b - a) * (v - lo);
      };
      const z = toScreen({ x: 1, y: 0 }).x - toScreen({ x: 0, y: 0 }).x;
      const bind: Partial<Record<string, RailBinding>> = {
        column: { axis: "x", at: (v) => col1.x + (v - 1) * P * z, cross: (def.frame?.height ?? BENCH_H) - RAIL_CROSS, reach: end.y },
        row: { axis: "y", at: rowY, cross: BENCH_W - RAIL_CROSS, reach: end.x, name: (v) => ROWS[v] ?? "" },
      };
      const grip = can("column") || can("row");
      return (
        <>
          <Rails input={input} values={values} bind={bind} />
          {grip && (
            <PlaneHandle
              x={end.x}
              y={end.y}
              color={bandColor("blue")}
              onDrag={(p) => {
                const w = { x: (p.x - toScreen({ x: 0, y: 0 }).x) / z, y: (p.y - toScreen({ x: 0, y: 0 }).y) / z };
                const hole = geo.holeAt(w, 0.71 * P);
                const m = hole ? /^([a-j])(\d+)$/.exec(hole) : null;
                if (!m) return;
                set("column", Number(m[2]));
                set("row", ROWS.indexOf(m[1] as (typeof ROWS)[number]));
              }}
            />
          )}
        </>
      );
    }
    if (def.stops) return <StopRail input={input!} values={values} frame={def.frame!} />;
    if (mode === 8) {
      const knob = part("pot");
      if (!knob || !can("turn")) return null;
      const c = toScreen(dialCentre(pinPoints(knob, geo)));
      return (
        <DragArea onDrag={(p) => set("turn", turnAt(p.x - c.x, p.y - c.y))}>
          <circle cx={c.x} cy={c.y} r={30} fill="transparent" />
        </DragArea>
      );
    }
    const taps: { name: string; pt: Pt }[] = [];
    const tapPart = (name: string, p: Part | undefined) => {
      if (!p || !can(name)) return;
      const pts = Object.values(p.pins).map(at).filter((x): x is Pt => !!x);
      if (pts.length) taps.push({ name, pt: { x: pts.reduce((a, q) => a + q.x, 0) / pts.length, y: pts.reduce((a, q) => a + q.y, 0) / pts.length - 0.3 * P } });
    };
    const tapEnd = (name: string, id: string) => {
      const p = part(id);
      const a = at(p?.pins.a);
      const b = at(p?.pins.b);
      if (!p || !a || !b || !can(name)) return;
      taps.push({ name, pt: s.loose.includes(id) ? looseEnd(a, b, 0) : b });
    };
    if (mode === 0) {
      tapEnd("outWire", "w+");
      tapEnd("backWire", "w-");
    }
    if (mode === 1) tapPart("flip", part("led1"));
    if (mode === 3) tapPart("closed", part("sw1"));
    if (mode === 7) tapPart("removed", part("led1"));
    // Only the Stage-2 switch between two states: practice picks one of three places.
    if (mode === 4 && input!.controls[0]?.optionLabels) tapPart("resistor", part("r1") ?? part("link"));
    return taps.map(({ name, pt }) => {
      const c = toScreen(pt);
      const control = input!.controls.find((x) => x.variableName === name)!;
      return <Tap key={name} x={c.x} y={c.y} onTap={() => set(name, values[name] === control.max ? control.min : control.max)} />;
    });
  };
  // The LED lesson marks the legs while the learner explores; practice fades the marks unless it keeps them (`legs`).
  const legTags = mode === 1 && (ctx.target.legs === 1 || !("build" in ctx.target)) ? { anode: "+", cathode: "−" } : undefined;
  const color = input?.controls.find((c) => c.variableName === "color");
  const bench = (
    <Workbench
      layout={s.layout}
      build={s.build}
      legTags={legTags}
      powered={powered}
      loose={looseParts(s)}
      highlight={s.glow}
      grid={def.grid}
      frozen={def.frozen}
      meters={s.meters}
      goal={s.goal}
      range={powered ? s.range : undefined}
      share={s.share}
      inset={strips ? { right: RAIL_GUTTER, bottom: RAIL_GUTTER } : undefined}
      overlay={input ? overlay : undefined}
      frame={def.frame}
      faults={faults}
      label={label}
    />
  );
  if (!color) return bench;
  return (
    <>
      {bench}
      <OwnControls>
        <ChoiceGrid control={byName(color)} value={Math.round(values.color ?? 0)} onChange={(v) => set("color", v)} disabled={!can("color")} />
      </OwnControls>
    </>
  );
}

/** The resistor box as a rail: one stop per standard value, evenly spaced, each written under its stop. */
function StopRail({ input, values, frame }: { input: NonNullable<BoardProps["input"]>; values: Values; frame: Frame }) {
  const control = input.controls.find((c) => c.variableName === "ohms");
  if (!control) return null;
  const last = STOPS.length - 1;
  const [x0, x1, y] = [100, BENCH_W - 24, frame.height - 32];
  const at = (i: number) => x0 + ((x1 - x0) * i) / last;
  const now = stopIndex(values.ohms ?? control.min);
  return (
    <>
      {/* The board runs on behind the rail: give the rail a ground of its own. */}
      <rect x={0} y={frame.height - (frame.gutter ?? 0)} width={BENCH_W} height={frame.gutter ?? 0} fill={GROUND} />
      {STOPS.map((ohms, i) => {
        const on = Math.round(now) === i;
        return (
          <g key={ohms} aria-hidden pointerEvents="none">
            <line x1={at(i)} x2={at(i)} y1={y - 5} y2={y + 5} stroke={SEAM} strokeWidth={2} strokeLinecap="round" />
            <text x={at(i)} y={y + 25} fontSize={11} fontWeight={on ? 700 : 500} textAnchor="middle" fill={on ? bandColor(control.colorToken) : "var(--color-gb-mute)"}>
              {ohms === 1000 ? "1k" : ohms}
            </text>
          </g>
        );
      })}
      <Rails
        input={{ ...input, controls: [{ ...control, min: 0, max: last, step: 1 }], onChange: (name, i) => input.onChange(name, STOPS[i]!) }}
        values={{ ohms: now }}
        bind={{ ohms: { axis: "x", at, cross: y, name: (i) => formatOhms(STOPS[Math.round(i)]!) } }}
      />
    </>
  );
}

/** A finger-sized tap target over a part; the toggles under the board stay the keyboard path. */
function Tap({ x, y, onTap }: { x: number; y: number; onTap: () => void }) {
  return (
    <circle
      className="gb-handle"
      data-bb-tap
      aria-hidden
      cx={x}
      cy={y}
      r={22}
      fill="transparent"
      style={{ cursor: "pointer" }}
      onClick={(e) => {
        e.stopPropagation();
        onTap();
      }}
    />
  );
}

/** One frame of a demonstration: always powered, never marked as faulty. `silent` (Stage 1): no numbers or signs. */
function Film({ moment, frame, frozen, label, silent = false }: { moment: Moment; frame?: Frame; frozen?: boolean; label: string; silent?: boolean }) {
  const { scene, loose } = moment;
  return (
    <Workbench layout={scene.layout} build={scene.build} powered labels={!silent} faults={false} loose={loose} highlight={scene.glow} xray={moment.xray} surge={moment.surge ?? false} share={scene.share} frozen={frozen} frame={frame} label={label} />
  );
}

/** Room above the board for LED domes standing on row a. */
const CROP_TOP = 0.9 * P;

/**
 * The part of the board any gate option uses (holes, legs, battery), plus a margin, so every cell
 * crops the same and the boards draw as large as the cell allows.
 */
function cropOf(boards: readonly Scene[]): Rect {
  let bottom = 0;
  let right = 0;
  for (const s of boards) {
    const geo = geometry(s.layout, s.build);
    for (const p of s.build.parts)
      for (const h of Object.values(p.pins)) {
        const at = h ? geo.at(h) : null;
        if (!at) continue;
        bottom = Math.max(bottom, at.y);
        right = Math.max(right, at.x);
      }
    for (const sup of suppliesOf(s.build)) bottom = Math.max(bottom, sup.box.y + sup.box.h);
  }
  // From above the LED domes (row a's legs stand a pitch below its dome) down to the lowest part.
  return { x: 0, y: -CROP_TOP, w: right + 2.2 * P, h: bottom + 1.2 * P + CROP_TOP };
}

/** One gate board drawn into a cell, cropped to `crop` (world units). */
function Figure({ scene, crop, powered, clips, seeThrough, reduced, readouts, tags = readouts !== undefined }: { scene: Scene; crop: Rect; powered: boolean; clips: boolean; seeThrough: boolean; reduced: boolean; readouts?: boolean; tags?: boolean }) {
  const geo = useMemo(() => geometry(scene.layout, scene.build), [scene]);
  const settled: SimResult | null = useMemo(() => (powered ? simulate(scene.build, scene.layout) : null), [powered, scene]);
  const surging = useSurge(burntLeds(settled), reduced);
  const sim = useMemo(() => (surging ? simulate(scene.build, scene.layout, { burn: false }) : settled), [surging, settled, scene]);
  const box = { ...crop, w: Math.min(crop.w, geo.width - crop.x), h: Math.min(crop.h, geo.height - crop.y) };
  const clip = useId();
  return (
    <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMid meet">
      <clipPath id={clip}>
        <rect x={box.x} y={box.y} width={box.w} height={box.h} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <Plate geo={geo} />
        {(seeThrough || (sim && clips)) && <Clips geo={geo} />}
        {sim && <LiveStrips geo={geo} holes={liveHoles(sim, scene.build)} />}
        {sim && clips && <StripGlow geo={geo} holes={scene.glow} />}
        <Supplies build={scene.build} labels />
        <Parts build={scene.build} geo={geo} sim={sim} reduced={reduced} tags={tags} />
        {sim && <FlowDots flows={flows(sim, scene.build, geo)} reduced={reduced} />}
        {sim && <FlowDots flows={stalledFlows(sim, scene.build, geo)} reduced={reduced} stalled />}
        {sim && <Faults marks={faultMarks(sim, scene.build, geo)} reduced={reduced} />}
        {readouts && <Meters build={scene.build} geo={geo} sim={sim ?? simulate(scene.build, scene.layout)} wires={scene.meters ?? []} />}
        {sim && scene.range && <Meters build={scene.build} geo={geo} sim={sim} wires={scene.meters ?? []} range={scene.range} size={18} />}
      </g>
    </svg>
  );
}

/** The part of the board a before/after pair differs in: the rails and rows a–e of the loop's own columns. */
const LOOP_CROP: Rect = { x: OX - 0.7 * P, y: 0.25 * P, w: 7.3 * P, h: 8.8 * P };

/** The same loop before and after a swap, side by side: the first one runs, the second waits for the check. */
function Compare({ scenes, after, told, frame, label }: { scenes: [Scene, Scene]; after: boolean; told: boolean; frame?: Frame; label: string }) {
  const reduced = usePrefersReducedMotion();
  const { t } = useTranslation("learn");
  const speech = useContext(BoardSpeechContext);
  const height = frame?.height ?? BENCH_H;
  const gap = 20;
  const cw = (BENCH_W - gap) / 2;
  const ch = Math.min(height, (cw * LOOP_CROP.h) / LOOP_CROP.w);
  const y = (height - ch) / 2;
  return (
    <svg
      viewBox={`0 0 ${BENCH_W} ${height}`}
      className="block h-auto w-full select-none"
      role="group"
      aria-label={speech.label || label}
      aria-describedby={speech.describedBy}
      style={{ fontFamily: "var(--font-sans)", fontVariantNumeric: "tabular-nums" }}
    >
      <BenchStyles />
      <GlowDefs />
      {scenes.map((s, i) => {
        const powered = i === 0 || after;
        const x = i * (cw + gap);
        return (
          <g key={i} data-compare={i === 0 ? "before" : "after"} role="img" aria-label={[describeBuild(s.build, t), powered && t("breadboard.say.lit"), (powered || told) && formatAmps(loopAmps(s))].filter(Boolean).join(". ")}>
            <svg x={x + 1} y={y} width={cw - 2} height={ch}>
              <Figure scene={s} crop={LOOP_CROP} powered={powered} clips={false} seeThrough={false} reduced={reduced} readouts={told || i === 0} />
            </svg>
            <rect x={x + 0.5} y={y} width={cw - 1} height={ch} rx={6} fill="none" stroke={SEAM} strokeWidth={1} />
          </g>
        );
      })}
      <path d={`M${BENCH_W / 2 - 6} ${height / 2} h10 m-5 -5 l5 5 l-5 5`} fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden />
    </svg>
  );
}

/** How long the boards of a checked gate take to turn their knobs once, all the way both ways (ms). */
const TURN_MS = 4400;

/**
 * Turns every knob inside it together once `on`: up, down and back to the middle, one time. With reduced
 * motion the knobs rest at half; the current written on each board already says what a turn does.
 */
function Turning({ on, children }: { on: boolean; children: (turn: number) => ReactNode }) {
  const reduced = usePrefersReducedMotion();
  const [turn, setTurn] = useState(0.5);
  useEffect(() => {
    if (!on || reduced) return setTurn(0.5);
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / TURN_MS);
      // Whole twentieths: the circuit is solved again only when the pointer has moved.
      setTurn(Math.round((0.5 + 0.5 * Math.sin(2 * Math.PI * k)) * 20) / 20);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [on, reduced]);
  return <>{children(turn)}</>;
}

/** Two running loops under each other, each beside the formula's word for it. */
function Pair({ scenes, names, frame, label }: { scenes: [Scene, Scene]; names: { text: string; color: string }[]; frame?: Frame; label: string }) {
  const reduced = usePrefersReducedMotion();
  const { t } = useTranslation("learn");
  const height = frame?.height ?? BENCH_H;
  // The rails and rows a–d of columns 1–11: the battery is the same for both and stays out of the picture.
  const crop: Rect = { x: OX - 0.7 * P, y: 0.25 * P, w: 11.4 * P, h: 7.75 * P };
  const gap = 8;
  const ch = (height - gap) / 2;
  const cw = (ch * crop.w) / crop.h;
  return (
    <svg viewBox={`0 0 ${BENCH_W} ${height}`} className="block h-auto w-full select-none" role="group" aria-label={label} style={{ fontFamily: "var(--font-sans)", fontVariantNumeric: "tabular-nums" }}>
      <BenchStyles />
      <GlowDefs />
      {scenes.map((s, i) => {
        const y = i * (ch + gap);
        return (
          <g key={i} data-pair={names[i]?.text} role="img" aria-label={[names[i]?.text, describeBuild(s.build, t), ...(s.meters ?? []).map((id) => formatAmps(loopAmps(s, id)))].filter(Boolean).join(". ")}>
            <text x={BENCH_W - cw - 12} y={y + ch / 2 + 6} fontSize={17} fontWeight={700} textAnchor="end" fill={names[i]?.color}>
              {names[i]?.text}
            </text>
            <svg x={BENCH_W - cw} y={y} width={cw} height={ch}>
              <Figure scene={s} crop={crop} powered clips={false} seeThrough={false} reduced={reduced} readouts tags={false} />
            </svg>
            <rect x={BENCH_W - cw + 0.5} y={y + 0.5} width={cw - 1} height={ch - 1} rx={6} fill="none" stroke={SEAM} strokeWidth={1} />
          </g>
        );
      })}
    </svg>
  );
}

/** Cells per row for `n` boards of aspect w:h in the bench: the layout that draws them largest. */
export function gateColumns(n: number, w: number, h: number, height = BENCH_H, gap = 8): number {
  let best = 1;
  let bestScale = 0;
  for (const cols of [1, 2]) {
    const rows = Math.ceil(n / cols);
    const cw = (BENCH_W - gap * (cols - 1)) / cols - 12;
    const ch = (height - gap * (rows - 1)) / rows - 8;
    const scale = Math.min(cw / w, ch / h);
    if (scale > bestScale + 1e-6) [best, bestScale] = [cols, scale];
  }
  return best;
}

/** Stage 3: one board per option, laid out so legs stay readable on a phone. */
export function Gate({
  boards,
  picked,
  powered,
  frame,
  clips = false,
  seeThrough = false,
  onPick,
  label,
}: {
  boards: Scene[];
  picked: number | undefined;
  powered: boolean;
  frame?: Frame;
  /** Once powered, the plastic turns see-through: every clip shows, the one under the moved wire glows. */
  clips?: boolean;
  /** The clips show before Power too: the help an assisted item gives. */
  seeThrough?: boolean;
  onPick?: (i: number) => void;
  label: string;
}) {
  const reduced = usePrefersReducedMotion();
  const { t } = useTranslation("learn");
  const speech = useContext(BoardSpeechContext);
  const height = frame?.height ?? BENCH_H;
  const crop = useMemo(() => frame?.gate ?? frame?.focus ?? cropOf(boards), [frame, boards]);
  const n = boards.length;
  const cols = gateColumns(n, crop.w, crop.h, height);
  const rows = Math.ceil(n / cols);
  const gap = 8;
  const cw = (BENCH_W - gap * (cols - 1)) / cols;
  const ch = (height - gap * (rows - 1)) / rows;
  const [hover, setHover] = useState<number | null>(null);
  return (
    <svg
      viewBox={`0 0 ${BENCH_W} ${height}`}
      className="block h-auto w-full select-none"
      role="group"
      aria-label={speech.label || label}
      aria-describedby={speech.describedBy}
      style={{ fontFamily: "var(--font-sans)", fontVariantNumeric: "tabular-nums" }}
    >
      <BenchStyles />
      <GlowDefs />
      {boards.map((s, i) => {
        const letter = LETTERS[i]!.toUpperCase();
        const x = (i % cols) * (cw + gap);
        const y = Math.floor(i / cols) * (ch + gap);
        const chosen = picked === i;
        return (
          <g
            key={i}
            data-gate-board={LETTERS[i]}
            data-picked={chosen || undefined}
            role="img"
            aria-label={[t("breadboard.describe.board", { letter, parts: describeBuild(s.build, t) }), powered && t(buildOutcome(s).lit > 0 ? "breadboard.say.lit" : "breadboard.say.dark"), powered && s.range && formatRange(s.range)].filter(Boolean).join(". ")}
            onClick={onPick ? () => onPick(i) : undefined}
            onPointerEnter={onPick ? () => setHover(i) : undefined}
            onPointerLeave={onPick ? () => setHover(null) : undefined}
            style={onPick ? { cursor: "pointer" } : undefined}
          >
            <rect
              x={x + 0.5}
              y={y + 0.5}
              width={cw - 1}
              height={ch - 1}
              rx={6}
              fill="transparent"
              stroke={chosen || hover === i ? INK : SEAM}
              strokeWidth={chosen ? 2 : 1}
            />
            <svg x={x + 6} y={y + 4} width={cw - 12} height={ch - 8}>
              <Figure scene={s} crop={crop} powered={powered} clips={clips} seeThrough={seeThrough} reduced={reduced} />
            </svg>
            {/* The letter sits above the battery, the one corner that is empty in every crop. */}
            <Tag x={x + 12} y={y + 12} anchor="start" color={chosen ? INK : "var(--color-gb-mute)"}>
              {letter}
            </Tag>
          </g>
        );
      })}
    </svg>
  );
}

export const breadboard: InteractiveDefinition = {
  Board,
  // `color` has no axis: the board lays its choices out itself, right under the LED they change.
  axes: { column: "x", row: "y", ohms: "x", color: "x" },
  ownsBelow: (name) => name === "color",
  initialValues(spec, stage, target) {
    const mode = modeOf(spec);
    const kind = gateKind(mode, target);
    if (stage === 1 || stage === 2) return stageInitials(spec);
    if (stage === 4) return kind === "board" ? { answer: target.answer ?? 0 } : {};
    if (kind === "build") return buildStart(spec, target);
    if (kind === "strip") {
      const v = stageInitials(spec);
      return { column: v.column ?? 1, row: stripStart(target) };
    }
    return {};
  },
  predictionControls,
  solve(target, spec) {
    const mode = modeOf(spec);
    const def = modeDef(mode);
    const kind = gateKind(mode, target);
    if (kind === "outcome" && def?.answerKey) return { [def.answerKey]: target[def.answerKey]! };
    if (kind === "value") return { answer: target.ohms! };
    if (kind === "strip") return { column: target.column ?? 1, row: target.row ?? 0 };
    if (kind === "build") return buildSolution(mode, target);
    return { answer: target.answer ?? 0 };
  },
  evaluate,
  build: gate,
  // The miss is drawn on the board itself (gap marks, a reversed LED, dots skipping a part).
  formatDelta: () => "",
};
