import { beforeAll, describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fireEvent, render as mount } from "@testing-library/react";
import type { ModuleSpec } from "@versado/core";
import type { LearningModuleInput } from "@versado/validation";
import { bridgeSlope, calculusSlope, practiceInput, slopeCase, slopeGraph } from "./CalculusSlope";
import { splitControls, unanswered } from "../controls";
import { diagnosis } from "../diagnosis";
import i18n from "@/i18n";
import { getInteractive } from "./index";
import type { BoardProps, Values } from "./types";

// Runtime import keeps API content outside the web TypeScript rootDir.
const contentPath = "../../../../../api/src/content/calculus";
const { calculusModules } = await import(contentPath) as { calculusModules: LearningModuleInput[] };
const lessons = calculusModules.filter((lesson) => lesson.interactive === "calculus-slope");
const specs = lessons.map((lesson) => lesson.spec as ModuleSpec);
const [secant, derivative, extrema] = specs as [ModuleSpec, ModuleSpec, ModuleSpec];
const goal = (s: ModuleSpec) => s.stage3Prediction.target;
const review = (s: ModuleSpec) => s.retentionHooks.reviewTarget!;

function render(spec: ModuleSpec, overrides: Partial<BoardProps> = {}) {
  return renderToStaticMarkup(createElement(calculusSlope.Board, {
    spec, stage: 3, target: goal(spec), values: calculusSlope.initialValues(spec, 3, goal(spec)),
    verdict: null, anchorT: 1, changed: null, ...overrides,
  }));
}

beforeAll(() => i18n.changeLanguage("en"));

describe("calculusSlope", () => {
  it("registers the board and solves every real lesson, review, and practice target", () => {
    expect(getInteractive("calculus-slope")?.evaluate).toBe(calculusSlope.evaluate);
    expect(lessons.map((l) => l.id)).toEqual(["math-secant-01", "math-derivative-01", "math-extrema-01"]);
    for (const s of specs) {
      for (const t of [goal(s), review(s), ...s.practice!.items.map((item) => item.target)]) {
        const solution = calculusSlope.solve(t, s);
        expect(calculusSlope.evaluate(solution, t, s.stage3Prediction.tolerance, s)).toEqual({ correct: true, delta: 0 });
        const controls = calculusSlope.predictionControls(s, t);
        expect(controls.length).toBeLessThanOrEqual(2);
        for (const c of controls) {
          const value = solution[c.variableName]!;
          expect(Number.isFinite(value)).toBe(true);
          expect(value).toBeGreaterThanOrEqual(c.min);
          expect(value).toBeLessThanOrEqual(c.max);
          if (c.choices) expect(c.choices).toContain(value);
          else expect((value - c.min) / c.step).toBeCloseTo(Math.round((value - c.min) / c.step));
        }
      }
      for (const item of s.practice!.items) {
        for (const name of item.presetControls ?? []) expect(calculusSlope.solve(item.target, s)[name]).toBeDefined();
      }
    }
  });

  it("changes only the review case, preserving the parabola and anchor in practice", () => {
    expect(slopeCase(goal(secant), secant).anchor).toBe(1);
    expect(slopeCase(review(secant), secant).anchor).toBe(-1);
    expect(calculusSlope.solve(review(secant), secant)).toEqual({ answer: -2 });
    expect(slopeCase(review(derivative), derivative).straight).toBe(true);
    expect(calculusSlope.solve(review(derivative), derivative)).toEqual({ answer: 5 });
    expect(calculusSlope.solve(review(extrema), extrema)).toEqual({ surfer_x: 1 });
    for (const item of secant.practice!.items) expect(slopeCase(item.target, secant).anchor).toBe(1);
    for (const item of derivative.practice!.items) expect(slopeCase(item.target, derivative).straight).toBe(false);
  });

  it("never divides by zero, and uses the unrounded bridge geometry", () => {
    expect(bridgeSlope(1, 3)).toBe(5);
    expect(bridgeSlope(1, 0.01)).toBe(2.01);
    expect(bridgeSlope(-1, 3)).toBe(1);
    expect(bridgeSlope(1, 0)).toBe(2.01);
    expect(bridgeSlope(1, -3)).toBe(2.01);
    expect(calculusSlope.evaluate({ answer: 2.001 }, goal(secant), 0, secant).correct).toBe(false);
    expect(calculusSlope.evaluate({ surfer_x: -1.049 }, goal(extrema), 0.05, extrema).correct).toBe(true);
    expect(calculusSlope.evaluate({ surfer_x: -1.051 }, goal(extrema), 0.05, extrema).correct).toBe(false);
  });

  it("names every misconception in the real lesson feedback", () => {
    const cases: [ModuleSpec, Values, Values, string][] = [
      [secant, goal(secant), { answer: 5 }, "secant"],
      [secant, review(secant), { answer: 1 }, "secant"],
      [secant, goal(secant), { answer: 0 }, "zero"],
      [secant, goal(secant), { answer: -2 }, "sign"],
      [secant, review(secant), { answer: 2 }, "sign"],
      [derivative, goal(derivative), { answer: 2 }, "height"],
      [derivative, goal(derivative), { answer: 3 }, "sign"],
      [derivative, goal(derivative), { answer: 4 }, "reversed"],
      [derivative, review(derivative), { answer: 6 }, "height"],
      [derivative, review(derivative), { answer: 7 }, "intercept"],
      [derivative, review(derivative), { answer: 8 }, "flat"],
      [extrema, goal(extrema), { surfer_x: 0 }, "height"],
      [extrema, goal(extrema), { surfer_x: 1 }, "valley"],
      [extrema, review(extrema), { surfer_x: -1 }, "hilltop"],
      [extrema, goal(extrema), { surfer_x: -1.6 }, "climbing"],
      [extrema, goal(extrema), { surfer_x: 0.5 }, "falling"],
      [extrema, { surfer_x: -1, answer: -1 }, { surfer_x: -1, answer: 0 }, "shelf"],
      [extrema, { surfer_x: -1, answer: -1 }, { surfer_x: -1, answer: 1 }, "reversed"],
    ];
    for (const [s, t, v, kind] of cases) {
      const result = calculusSlope.evaluate(v, t, s.stage3Prediction.tolerance, s);
      expect(result.correct).toBe(false);
      expect(result.kind).toBe(kind as typeof result.kind);
      expect(s.stage3Prediction.adaptiveFeedback.byKind?.[kind]).toBeDefined();
    }
  });

  it("says which way the hillside on the board goes when the rail leans the other way", () => {
    const told = (target: Values, answer: number) => diagnosis(secant.stage3Prediction.adaptiveFeedback, calculusSlope.evaluate({ answer }, target, 0, secant));
    expect(slopeCase(goal(secant), secant).anchor).toBeGreaterThan(0); // right of the bowl's bottom: climbing
    expect(told(goal(secant), -2)).toMatch(/rail falls.*hillside rises/);
    expect(slopeCase(review(secant), secant).anchor).toBeLessThan(0);
    expect(told(review(secant), 2)).toMatch(/rail rises.*hillside falls/);
  });

  it("describes the hill at every spot a pin can stand, in the lesson, its review and its practice", () => {
    const f = (x: number) => x ** 3 - 3 * x;
    const { tolerance, adaptiveFeedback } = extrema.stage3Prediction;
    const targets = [goal(extrema), review(extrema), ...extrema.practice!.items.map((i) => i.target)];
    for (const target of targets) {
      const [pin] = calculusSlope.predictionControls(extrema, target);
      for (let i = 0; i <= (pin!.max - pin!.min) / pin!.step; i++) {
        const x = Number((pin!.min + i * pin!.step).toFixed(6));
        if (Math.abs(x - target.surfer_x!) <= tolerance) continue;
        const verdict = calculusSlope.evaluate({ surfer_x: x, answer: target.answer ?? 0 }, target, tolerance, extrema);
        const text = diagnosis(adaptiveFeedback, verdict);
        const said = { x, text };
        const turn = f(x) > f(x - 0.1) && f(x) > f(x + 0.1) ? "hilltop" : f(x) < f(x - 0.1) && f(x) < f(x + 0.1) ? "valley" : null;
        const slope = 3 * x * x - 3;
        expect({ ...said, hilltop: /hilltop/.test(text) }).toEqual({ ...said, hilltop: turn === "hilltop" });
        expect({ ...said, valley: /valley/.test(text) }).toEqual({ ...said, valley: turn === "valley" });
        if (/crosses the floor/.test(text)) expect({ ...said, atFloor: Math.abs(f(x)) < 0.5 }).toEqual({ ...said, atFloor: true });
        else if (!turn) expect({ ...said, way: /still climbs/.test(text) ? 1 : /still falls/.test(text) ? -1 : 0 }).toEqual({ ...said, way: Math.sign(slope) });
      }
    }
  });

  it("evaluates setup as well as answer, rejects missing/nonfinite values, and keeps answers discrete", () => {
    for (const s of specs) {
      for (const t of [goal(s), review(s), ...s.practice!.items.map((item) => item.target)]) {
        const solution = calculusSlope.solve(t, s);
        for (const key of Object.keys(solution)) {
          for (const bad of [undefined, NaN, Infinity]) {
            const v = { ...solution, [key]: bad } as Values;
            expect(calculusSlope.evaluate(v, t, 0.05, s).correct).toBe(false);
          }
        }
      }
    }
    expect(calculusSlope.evaluate({ step_gap_h: 1, answer: 2 }, { step_gap_h: 0.01, answer: 2 }, 0, secant).correct).toBe(false);
    expect(calculusSlope.evaluate({ zoom_magnification: 49, answer: 1 }, { zoom_magnification: 50, answer: 1 }, 0, derivative).correct).toBe(false);
    expect(calculusSlope.evaluate({ surfer_x: -1, answer: -0.99 }, { surfer_x: -1, answer: -1 }, 0.05, extrema).correct).toBe(false);
    expect(calculusSlope.formatDelta({ correct: false, delta: 3 })).toBe("Δ +3");
  });

  it("provides numeric slope choices and translated graph/direction choices", () => {
    expect(calculusSlope.predictionControls(secant, goal(secant))[0]!.choices).toEqual([2, 5, 0, -2]);
    expect(calculusSlope.predictionControls(secant, review(secant))[0]!.choices).toEqual([-2, 1, 0, 2]);
    for (const [t, expected] of [[goal(derivative), [1, 2, 3, 4]], [review(derivative), [5, 6, 7, 8]]] as const) {
      const [c] = calculusSlope.predictionControls(derivative, t);
      expect(c!.choices).toEqual([...expected]);
      for (const option of c!.choices!) expect(c!.choiceLabels?.[option]).toStartWith("lesson.choice.calculus-slope.");
    }
    expect(calculusSlope.predictionControls(extrema, goal(extrema))).toHaveLength(1);
    expect(calculusSlope.predictionControls(extrema, goal(extrema))[0]!.variableName).toBe("surfer_x");
    const practice = calculusSlope.predictionControls(extrema, { surfer_x: -1, answer: -1 });
    expect(practice[1]!.choices).toEqual([-1, 1, 0]);
    expect(practice[1]!.choiceLabels?.[0]).toBe("lesson.choice.calculus-slope.level");
  });

  it("honors spec initial values and leaves choices unpicked at every gate", () => {
    for (const s of specs) {
      const initial = Object.fromEntries(s.stage2Exploration.controls.map((c) => [c.variableName, c.initial]));
      expect(calculusSlope.initialValues(s, 1, goal(s))).toEqual(initial);
      expect(calculusSlope.initialValues(s, 2, goal(s))).toEqual(initial);
      expect(calculusSlope.initialValues(s, 4, goal(s))).toEqual({ ...initial, ...calculusSlope.solve(goal(s), s) });
      for (const t of [goal(s), review(s), ...s.practice!.items.map((item) => item.target)]) {
        const values = calculusSlope.initialValues(s, 3, t);
        expect(values.answer).toBeUndefined();
        const controls = calculusSlope.predictionControls(s, t);
        if (controls.some((c) => c.choices)) expect(unanswered(controls, values)).toBe(true);
        // Locally owned controls never duplicate the host's sliders or choices.
        expect(splitControls(calculusSlope, controls).free).toEqual([]);
      }
    }
    const changed = { ...derivative, stage2Exploration: { ...derivative.stage2Exploration, controls: derivative.stage2Exploration.controls.map((c) => ({ ...c, initial: c.variableName === "probe_x" ? -0.5 : 7 })) } };
    expect(calculusSlope.initialValues(changed, 2, goal(changed))).toEqual({ probe_x: -0.5, zoom_magnification: 7 });
  });

  it("runs setup then choice, retaining assisted presets and one live variable except a movable pin", () => {
    for (const s of specs) {
      for (const item of s.practice!.items.filter((i) => i.fade !== "guided")) {
        const controls = calculusSlope.predictionControls(s, item.target);
        const initial = calculusSlope.initialValues(s, 3, item.target);
        const setup = controls.find((c) => !c.choices)!;
        const waiting = practiceInput({ controls, onChange() {} }, initial, item.target, s)!;
        expect(waiting.controls.filter((c) => !waiting.locked?.includes(c.variableName))).toHaveLength(1);
        expect(waiting.controls.some((c) => c.choices)).toBe(false);
        const solved = calculusSlope.solve(item.target, s);
        const ready = practiceInput({ controls, onChange() {}, locked: item.presetControls }, { [setup.variableName]: solved[setup.variableName]! }, item.target, s)!;
        expect(ready.controls.some((c) => c.choices)).toBe(true);
        if (s === extrema && !item.presetControls?.length) {
          // The pin is a prediction: any placement opens the choice, and the pin stays correctable.
          const placed = practiceInput({ controls, onChange() {} }, { surfer_x: -0.5 }, item.target, s)!;
          expect(placed.controls.some((c) => c.choices)).toBe(true);
          expect(placed.locked ?? []).not.toContain("surfer_x");
          continue;
        }
        expect(ready.locked).toContain(setup.variableName);
        expect(ready.controls.filter((c) => !ready.locked?.includes(c.variableName))).toHaveLength(1);
      }
    }
  });

  it("lets a finger reach the answers: a setup close to the asked-for value is taken as that value", () => {
    for (const s of [secant, derivative]) {
      const item = s.practice!.items.find((i) => i.fade === "autonomous")!;
      const controls = calculusSlope.predictionControls(s, item.target);
      const setup = controls.find((c) => !c.choices)!;
      const asked = item.target[setup.variableName]!;
      const calls: [string, number][] = [];
      const input = practiceInput({ controls, onChange: (n, v) => calls.push([n, v]) }, calculusSlope.initialValues(s, 3, item.target), item.target, s)!;
      // A slider of some 100 px on a 360 px phone: three pixels either way still count.
      const wobble = (3 * (setup.max - setup.min)) / 100;
      for (const v of [asked - wobble, asked + wobble].filter((v) => v >= setup.min && v <= setup.max)) input.onChange(setup.variableName, v);
      for (const call of calls) expect(call).toEqual([setup.variableName, asked]);
      expect(calls.length).toBeGreaterThan(0);
      // Further away the slider stays the learner's own.
      const far = setup.min + (setup.max - setup.min) / 2 === asked ? setup.max : setup.min + (setup.max - setup.min) / 2;
      input.onChange(setup.variableName, far);
      expect(calls[calls.length - 1]).toEqual([setup.variableName, far]);
    }
  });

  it("says what to set first while the answers wait, without placing a predicted pin", () => {
    for (const [s, words] of [[secant, "Set “Pin gap” to 1 to see the answers."], [extrema, "Move “x” to see the answers."]] as const) {
      const { target } = s.practice!.items.find((i) => i.fade === "autonomous")!;
      const input = { controls: calculusSlope.predictionControls(s, target), onChange() {} };
      const waiting = render(s, { target, input });
      expect(waiting).not.toContain('role="radiogroup"');
      expect(waiting).toContain(words);
      const ready = render(s, { target, input, values: calculusSlope.solve(target, s) });
      expect(ready).toContain('role="radiogroup"');
      expect(ready).not.toContain("data-setup-note");
      // Nothing to set first: the gate itself never shows the note.
      expect(render(s, { input: { controls: calculusSlope.predictionControls(s, goal(s)), onChange() {} } })).not.toContain("data-setup-note");
    }
  });

  it("keeps anchoring silent, changes geometry over time, and retains informative final ghosts", () => {
    for (const s of specs) {
      const first = render(s, { stage: 1, anchorT: 0 });
      const last = render(s, { stage: 1, anchorT: 1 });
      expect(last).toContain("gb-anchoring");
      expect(last).not.toContain("<text");
      expect(first).not.toEqual(last);
      expect(last).toMatch(/opacity="0\.(25|3)"/);
      const boxes = [1, 2, 3, 4].map((stage) => render(s, { stage: stage as BoardProps["stage"] }).match(/viewBox="([^"]+)"/)?.[1]);
      expect(new Set(boxes).size).toBe(1);
    }
  });

  it("keeps the lens slope trail unfinished before commit and the lens off the probe", () => {
    // Stages 1-2 show the moving slope dot; the completed trail is the prediction's answer.
    for (const stage of [1, 2] as const) {
      const html = render(derivative, { stage, values: { probe_x: 1, zoom_magnification: 1 } });
      expect(html).toContain('data-slope="slope-dot"');
      expect(html).not.toContain('data-slope="trace"');
    }
    // The lens sits on the side away from the probe, for the bowl and the review line alike.
    expect(render(derivative, { stage: 2, values: { probe_x: 1.8, zoom_magnification: 1 } })).toContain('cx="72" cy="78" r="51"');
    expect(render(derivative, { stage: 2, values: { probe_x: -1.8, zoom_magnification: 1 } })).toContain('cx="268" cy="78" r="51"');
    const t = review(derivative);
    expect(render(derivative, { target: t, values: calculusSlope.initialValues(derivative, 3, t) })).toContain('cx="72" cy="78" r="51"');
  });

  it("draws the bridge as one tall panel, without the linked trace below", () => {
    for (const stage of [1, 2, 3, 4] as const) {
      const html = render(secant, { stage });
      expect(html).toContain('viewBox="0 0 340 340"');
      expect(html).not.toContain('data-slope="trace"');
    }
  });

  it("hides limiting rails and slope traces until commit, including the negative-slope review", () => {
    for (const t of [goal(secant), review(secant)]) {
      const waiting = render(secant, { target: t, values: { step_gap_h: 3, answer: t.answer! } });
      expect(waiting).not.toContain('data-slope="limit"');
      expect(waiting).not.toContain('data-slope="trace"');
      expect(waiting).not.toContain('data-slope="slope-dot"');
      expect(waiting).toContain('data-slope="bridge"');
      const revealed = render(secant, { target: t, values: { answer: 0 }, verdict: { correct: false, delta: -t.answer!, kind: "zero" } });
      expect(revealed).toContain('data-slope="limit"');
      expect(revealed).toContain('data-slope="miss"');
      expect(revealed).toContain('stroke-dasharray="6 4"');
      expect(revealed).toContain("gb-march");
      expect(revealed).toContain("Δ");
      // The committed reveal shrinks the finite bridge, stopping before the zero-gap singularity.
      expect(revealed).toContain(">0.01</text>");
      expect(revealed).toContain(t.answer === 2 ? ">2.01</text>" : ">-1.99</text>");
    }
    for (const t of [goal(derivative), review(derivative)]) {
      const waiting = render(derivative, { target: t });
      expect(waiting).not.toContain('data-slope="trace"');
      expect(waiting).not.toContain('data-slope="slope-dot"');
      expect(waiting).toContain('data-slope="candidates"');
      const picked = render(derivative, { target: t, values: { answer: 2, probe_x: 1 } });
      expect(picked).toContain('data-slope="candidate"');
      expect(picked).not.toContain('data-slope="trace"');
      const revealed = render(derivative, { target: t, values: { answer: 2 }, verdict: { correct: false, delta: 1, kind: "height" } });
      expect(revealed).toContain('data-slope="trace"');
      expect(revealed).toContain('data-slope="miss"');
      expect(revealed).toContain("gb-march");
      // The options stay on the board through a miss so the learner can pick again.
      expect(revealed).toContain('data-slope="candidates"');
      // The squat lower panel drops its -2 label instead of printing it on the x-label row.
      expect(waiting.match(/>-2<\/text>/g)?.length).toBe(2);
    }
  });

  it("hides the upper hill while keeping the slope graph and pin controllable", () => {
    const hidden = render(extrema);
    expect(hidden).not.toContain('data-slope="curve"');
    expect(hidden).not.toContain('data-slope="surfer"');
    expect(hidden).toContain('data-slope="trace"');
    expect(hidden).toContain('data-slope="hidden-pin"');
    const revealed = render(extrema, { values: { surfer_x: 1 }, verdict: { correct: false, delta: 2, kind: "valley" } });
    expect(revealed).toContain('data-slope="curve"');
    expect(revealed).toContain('data-slope="surfer"');
    expect(revealed).toContain('data-slope="level"');
    expect(revealed).toContain('data-slope="miss"');
    expect(revealed).toContain("Δx +2");
  });

  it("drives guided geometry and delays readouts until the demo settles", () => {
    for (const s of specs) {
      const t = s.practice!.items[0]!.target;
      const moving = render(s, { target: t, guide: 0.5, values: calculusSlope.solve(t, s) });
      expect(moving).toContain('data-slope="curve"');
      // The bridge is one panel: its limiting rail carries the slope, so only modes 2-3 draw a trace.
      if (s === secant) expect(moving).not.toContain('data-slope="trace"');
      else expect(moving).toContain('data-slope="trace"');
      expect(moving).not.toContain('data-slope="hidden-pin"');
      // Axis ticks remain; value tags are withheld during the demonstration.
      expect(moving).not.toContain('stroke-width="4" stroke-linejoin="round"');
      expect(render(s, { target: t, guide: 1, values: calculusSlope.solve(t, s) })).toContain('stroke-width="4" stroke-linejoin="round"');
    }
  });

  it("ends the pin demonstration on the pin it shows, level, after the whole hill", () => {
    const s = specs.find((x) => x.stage2Exploration.controls.some((c) => c.variableName === "surfer_x"))!;
    for (const target of [review(s), ...s.retentionHooks.reviewVariants.map((v) => v.target)]) {
      const at = (guide: number) => render(s, { target, guide, values: calculusSlope.solve(target, s) });
      expect(at(1)).toContain('data-slope="level"');
      expect(at(0.62)).not.toContain('data-slope="level"');
    }
  });

  it("shows the exact derivative candidates and formal colors/zero-slope shelf", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((a) => slopeGraph(a, -1))).toEqual([-2, 1, 2, 2, 3, -2, 1, 0]);
    expect(render(secant, { stage: 4 })).toContain("f(x+h) − f(x)");
    const bowl = render(derivative, { stage: 4, values: { probe_x: 1, zoom_magnification: 50 } });
    expect(bowl).toContain('fill="var(--color-band-blue)"');
    expect(bowl).toContain("x²");
    expect(bowl).toContain('fill="var(--color-band-emerald)"');
    expect(bowl).toContain("2x");
    const turning = render(extrema, { stage: 4, values: { surfer_x: -1 } });
    expect(turning).toContain("f′(x) = 0");
    expect(turning).toContain('data-slope="shelf"');
    expect(turning).toContain("+ 0 +");
    expect(turning).toContain("+ 0 −");
    expect(turning).toContain("− 0 +");
  });

  it("moves rails by keyboard and handles, then locks the surfer before direction choice", () => {
    const calls: [string, number][] = [];
    const t = { surfer_x: -1, answer: -1 };
    const controls = calculusSlope.predictionControls(extrema, t);
    const props: BoardProps = {
      spec: extrema, stage: 3, target: t, values: { surfer_x: -1.5 }, verdict: null, anchorT: 1, changed: null,
      input: { controls, onChange: (name, value) => calls.push([name, value]) },
    };
    const view = mount(createElement(calculusSlope.Board, props));
    try {
      expect(view.queryByRole("radiogroup")).toBeNull();
      fireEvent.keyDown(view.getByRole("slider"), { key: "ArrowRight" });
      expect(calls).toEqual([["surfer_x", -1.4]]);
      calls.length = 0;
      const svg = view.container.querySelector("svg")!;
      const handle = view.container.querySelector(".gb-handle")!;
      Object.defineProperty(svg, "getScreenCTM", { value: () => null });
      Object.defineProperty(handle, "setPointerCapture", { value() {} });
      fireEvent.pointerDown(handle, { clientX: 170, clientY: 100, pointerId: 1 });
      expect(calls).toEqual([["surfer_x", 0]]);
      calls.length = 0;
      view.rerender(createElement(calculusSlope.Board, { ...props, values: { surfer_x: -1 }, input: { ...props.input!, locked: ["surfer_x"] } }));
      expect(view.getByRole("slider").getAttribute("aria-disabled")).toBe("true");
      expect(view.container.querySelector(".gb-handle")).toBeNull();
      expect(view.getByRole("radiogroup")).toBeDefined();
      fireEvent.keyDown(view.getByRole("slider"), { key: "ArrowRight" });
      expect(calls).toEqual([]);
      fireEvent.click(view.getAllByRole("radio")[0]!);
      expect(calls).toEqual([["answer", -1]]);
    } finally { view.unmount(); }
  });

  it("keeps zoom and probe as two exploration variables, with a keyboard probe rail", () => {
    const calls: [string, number][] = [];
    const input = { controls: derivative.stage2Exploration.controls.map((c) => ({ ...c })), onChange: (name: string, value: number) => calls.push([name, value]) };
    const props: BoardProps = { spec: derivative, stage: 2, target: goal(derivative), values: { probe_x: 1, zoom_magnification: 1 }, verdict: null, anchorT: 1, changed: null, input };
    const view = mount(createElement(calculusSlope.Board, props));
    try {
      expect(view.getAllByRole("slider")).toHaveLength(2);
      expect(view.getByRole("group", { name: "Probe position" })).toBeDefined();
      fireEvent.keyDown(view.getByRole("slider", { name: "x" }), { key: "ArrowLeft" });
      expect(calls).toEqual([["probe_x", 0.9]]);
      const before = view.container.querySelector('[data-slope="lens-curve"]')!.getAttribute("d");
      view.rerender(createElement(calculusSlope.Board, { ...props, values: { probe_x: 1, zoom_magnification: 50 } }));
      expect(view.container.querySelector('[data-slope="lens-curve"]')!.getAttribute("d")).not.toEqual(before);
    } finally { view.unmount(); }
  });
});
