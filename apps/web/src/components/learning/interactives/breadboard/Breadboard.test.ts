import { beforeAll, describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ModuleSpec } from "@versado/core";
import i18n from "@/i18n";
import { holeExists } from "@/lib/circuit";
import { getInteractive } from "../index";
import type { BoardProps, Values } from "../types";
import { breadboard, gateColumns } from "./Breadboard";
import { describeBuild } from "./describe";
import { FOOTPRINTS, formatOhms, geometry, isPlaceable } from "./geometry";
import { turnAt } from "./marks";
import { BUILT_MODES, calcOptions, gateCodes, gateKind, knobRange, loopAmps, MISS_KINDS, modeDef, nearestStop, shuffle, stopIndex, STOPS, type Scene } from "./scenes";

type Lesson = { id: string; interactive: string; status?: string; spec: ModuleSpec };
// Runtime import keeps the API content outside the web TypeScript rootDir.
const contentPath = "../../../../../../api/src/content/electronics";
const content = (await import(contentPath)) as Record<"loopsModules" | "resistanceModules" | "devBoardsModules" | "buildsModules", Lesson[]>;
const chapter1 = content.loopsModules;
/** Every lesson whose mode the board draws: chapter 1, then chapter 2 as its lessons are built. */
const built = [...chapter1, ...content.resistanceModules].filter((m) => BUILT_MODES.includes(m.spec.stage2Exploration.fixed!.mode!));
const lesson = (id: string) => built.find((m) => m.id === id)!.spec;

// Boards print translated text, whichever test file loaded i18n first.
beforeAll(() => i18n.changeLanguage("en"));

function render(spec: ModuleSpec, props: Partial<BoardProps>) {
  const stage = props.stage ?? 2;
  const target = props.target ?? spec.stage3Prediction.target;
  return renderToStaticMarkup(
    createElement(breadboard.Board, {
      spec,
      stage,
      values: props.values ?? breadboard.initialValues(spec, stage, target),
      target,
      verdict: null,
      anchorT: 1,
      changed: null,
      ...props,
    }),
  );
}

/** Every target a lesson grades: the gate, the spaced review and each practice item. */
function targetsOf(spec: ModuleSpec): Values[] {
  return [spec.stage3Prediction.target, spec.retentionHooks.reviewTarget, ...(spec.practice?.items ?? []).map((i) => i.target)].filter(
    (t): t is Values => !!t,
  );
}

/** Every board a mode can draw, for the footprint check. */
function allScenes(): Scene[] {
  const out: Scene[] = [];
  for (const mode of BUILT_MODES) {
    const def = modeDef(mode)!;
    for (const side of [0, 1]) {
      const ctx = { fixed: {}, target: { side } };
      out.push(def.working(ctx));
      for (const code of def.options) if (def.board) out.push(def.board(code, ctx)!);
      if (def.compare) out.push(...def.compare(ctx));
      if (def.fitted) out.push(def.fitted(undefined, ctx), def.fitted(150, ctx));
      if (def.outcome) out.push(def.outcome(ctx, false), def.outcome(ctx, true));
    }
  }
  return out;
}

describe("published content resolves on the board", () => {
  it("has the four loop lessons, all on the breadboard", () => {
    expect(chapter1.map((m) => m.id)).toEqual(["el-loop-01", "el-led-direction-01", "el-strips-01", "el-switch-01"]);
    for (const m of chapter1) expect(m.interactive).toBe("breadboard");
  });

  it("draws every published lesson", () => {
    for (const m of [...chapter1, ...content.resistanceModules].filter((x) => x.status === "published")) expect(built).toContain(m);
  });

  for (const m of built) {
    describe(m.id, () => {
      const spec = m.spec;
      const mode = spec.stage2Exploration.fixed?.mode;

      it("names a mode the board builds", () => {
        expect(BUILT_MODES).toContain(mode!);
      });

      it("binds every Stage-2 control to the build", () => {
        const def = modeDef(mode)!;
        const start = breadboard.initialValues(spec, 2, {});
        const base = JSON.stringify(def.bench(start, { fixed: spec.stage2Exploration.fixed ?? {}, target: {} }));
        for (const c of spec.stage2Exploration.controls) {
          const moved = { ...start, [c.variableName]: start[c.variableName] === c.max ? c.min : c.max };
          expect(JSON.stringify(def.bench(moved, { fixed: spec.stage2Exploration.fixed ?? {}, target: {} }))).not.toBe(base);
        }
      });

      for (const target of targetsOf(spec)) {
        it(`grades ${JSON.stringify(target)}`, () => {
          const kind = gateKind(mode, target);
          expect(kind).not.toBe("none");
          const controls = breadboard.predictionControls(spec, target);
          expect(controls.length).toBeGreaterThan(0);
          expect(controls.length).toBeLessThanOrEqual(2);
          // Its own solution passes.
          const solved = { ...breadboard.initialValues(spec, 3, target), ...breadboard.solve(target, spec) };
          expect(breadboard.evaluate(solved, target, 0, spec).correct).toBe(true);
          if (kind === "board") {
            const codes = gateCodes(mode, target);
            expect(codes).toContain(target.answer ?? 0);
            expect(controls[0]!.choices).toEqual(codes);
            // Every wrong board names a misconception the lesson has copy for.
            for (const code of codes.filter((c) => c !== (target.answer ?? 0))) {
              const verdict = breadboard.evaluate({ answer: code }, target, 0, spec);
              expect(verdict.correct).toBe(false);
              expect(spec.stage3Prediction.adaptiveFeedback.byKind?.[verdict.kind!]).toBeTruthy();
            }
          }
          if (kind === "value") {
            for (const choice of controls[0]!.choices!.filter((c) => c !== target.ohms)) {
              const verdict = breadboard.evaluate({ answer: choice }, target, 0, spec);
              expect(spec.stage3Prediction.adaptiveFeedback.byKind?.[verdict.kind!]).toBeTruthy();
            }
          }
          if (kind === "outcome") {
            for (const choice of controls[0]!.choices!) {
              const verdict = breadboard.evaluate({ [controls[0]!.variableName]: choice }, target, 0, spec);
              if (!verdict.correct && verdict.kind) expect(spec.stage3Prediction.adaptiveFeedback.byKind?.[verdict.kind]).toBeTruthy();
            }
          }
        });
      }

      it("renders every stage at one outer size", () => {
        const boxes = [1, 2, 3, 4].map((stage) => /viewBox="([^"]+)"/.exec(render(spec, { stage: stage as 1 | 2 | 3 | 4 }))![1]);
        expect(new Set(boxes).size).toBe(1);
      });
    });
  }

  it("leaves modes 9–16 to do, drawing an empty bench without failing", () => {
    const later = [...content.resistanceModules.filter((m) => !built.includes(m)), ...content.devBoardsModules, ...content.buildsModules];
    const modes = [...new Set(later.map((m) => m.spec.stage2Exploration.fixed?.mode))].sort((a, b) => a! - b!);
    expect(modes).toEqual([9, 10, 11, 12, 13, 14, 15, 16]);
    for (const m of later) {
      expect(modeDef(m.spec.stage2Exploration.fixed?.mode)).toBeUndefined();
      expect(render(m.spec, { stage: 2 })).toContain("data-workbench");
    }
  });
});

describe("practice", () => {
  // Faded worked examples: no item may pass before the learner does anything.
  for (const m of built.filter((l) => l.status === "published")) {
    for (const item of m.spec.practice!.items.filter((i) => i.fade !== "guided")) {
      it(`${m.id} (${item.fade}): the start does not already pass`, () => {
        const solution = breadboard.solve(item.target, m.spec);
        const start = { ...breadboard.initialValues(m.spec, 3, item.target) };
        for (const name of item.presetControls ?? []) start[name] = solution[name] ?? start[name]!;
        expect(breadboard.evaluate(start, item.target, 0, m.spec).correct).toBe(false);
        expect(breadboard.evaluate({ ...start, ...solution }, item.target, 0, m.spec).correct).toBe(true);
      });
    }
  }

  it("guided wiring brings the wires in one by one and marks no faults on the way", () => {
    const spec = lesson("el-loop-01");
    const target = { build: 1, lit: 1, faults: 0 };
    const at = (guide: number) => render(spec, { stage: 3, target, guide });
    expect(at(0).match(/data-bb-loose=/g)).toHaveLength(2);
    expect(at(0.4).match(/data-bb-loose=/g)).toHaveLength(1);
    expect(at(0.4)).not.toContain("data-fault");
    expect(at(1)).not.toContain("data-bb-loose=");
    expect(at(1)).toContain("data-glow");
  });
});

describe("LED direction", () => {
  const spec = lesson("el-led-direction-01");
  it("Stage 1 shows the LED dark one way round, turning, then lit", () => {
    const at = (anchorT: number) => render(spec, { stage: 1, anchorT });
    expect(at(0.2)).not.toContain("data-glow");
    expect(at(0.2)).toContain("data-stalled");
    expect(at(0.45)).toContain('data-bb-loose="led1"');
    expect(at(1)).toContain("data-glow");
    expect(at(1)).not.toContain("data-leg-tag");
  });

  it("names the legs while exploring and in the formula's words, and fades the names in practice", () => {
    expect(render(spec, { stage: 2, values: { flip: 1 } })).toContain('data-leg-tag="anode">+<');
    expect(render(spec, { stage: 4, target: spec.stage3Prediction.target })).toContain('data-leg-tag="anode">anode<');
    const [, assisted, alone] = spec.practice!.items;
    expect(render(spec, { stage: 3, target: assisted!.target, values: { flip: 1 } })).toContain("data-leg-tag");
    expect(render(spec, { stage: 3, target: alone!.target, values: { flip: 1 } })).not.toContain("data-leg-tag");
  });

  it("practice names the sides of the board, left first, and the right one swaps with the battery", () => {
    const [, assisted, alone] = spec.practice!.items;
    const sides = (target: Values) => {
      const c = breadboard.predictionControls(spec, target)[0]!;
      expect(c.optionLabels).toBeUndefined();
      return c.choices!.map((v) => [c.choiceLabels![v]!.split(".").pop(), breadboard.evaluate({ flip: v }, target, 0, spec).correct]);
    };
    expect(sides(assisted!.target)).toEqual([["left", true], ["right", false]]);
    expect(sides(alone!.target)).toEqual([["left", false], ["right", true]]);
  });
});

describe("strips", () => {
  const spec = lesson("el-strips-01");
  it("Stage 1 shows the clips first, then the LED in them, then light", () => {
    const at = (anchorT: number) => render(spec, { stage: 1, anchorT });
    expect(at(0.35)).toContain("data-clips");
    expect(at(0.35)).not.toContain("data-glow");
    expect(at(0.45)).toContain('data-bb-loose="led1"');
    expect(at(1)).toContain("data-glow");
    expect(at(1)).not.toContain("data-grid-names");
  });

  it("prints rows and columns on the bench, and names both strips and the gap in Stage 4", () => {
    expect(render(spec, { stage: 2 })).toContain("data-grid-names");
    const html = render(spec, { stage: 4, target: spec.stage3Prediction.target });
    for (const [hole, text] of [["a5", "a–e"], ["j5", "f–j"], ["gap", "gap"]]) expect(html).toContain(`data-clip-tag="${hole}">${text}<`);
  });

  it("shows the clips on gate boards only after the check", () => {
    const target = spec.stage3Prediction.target;
    expect(render(spec, { stage: 3, target })).not.toContain("data-clips");
    expect(render(spec, { stage: 3, target, verdict: { correct: false, delta: 0, kind: "gap" } }).match(/data-clips/g)).toHaveLength(4);
  });
});

describe("switch", () => {
  const spec = lesson("el-switch-01");
  it("Stage 1 lifts the bridge, stops the whole ring, and lowers it again", () => {
    const at = (anchorT: number) => render(spec, { stage: 1, anchorT });
    expect(at(0.1)).toContain("data-glow");
    expect(at(0.55)).not.toContain("data-glow");
    for (const id of ["w+", "w-"]) expect(at(0.55)).toContain(`data-stalled="${id}"`);
    expect(at(1)).toContain("data-glow");
  });

  it("freezes the dots in both wires on either side, and marks no fault", () => {
    for (const side of [0, 1]) {
      const html = render(spec, { stage: 2, values: { closed: 0, side } });
      expect(html.match(/data-stalled=/g)).toHaveLength(2);
      expect(html).toContain("data-open-contact");
      expect(html).not.toContain("data-fault");
    }
  });

  it("writes the formula's zero current at both battery terminals in Stage 4", () => {
    expect(render(spec, { stage: 4, target: spec.stage3Prediction.target }).match(/data-current-tag="true">I = 0</g)).toHaveLength(2);
  });
});

describe("protect", () => {
  const spec = lesson("el-resistor-01");
  const target = spec.stage3Prediction.target;
  const missed = { correct: false, delta: 0, kind: "bare" } as const;

  it("Stage 1 races, burns, then glows behind the resistor, with no numbers", () => {
    const at = (anchorT: number) => render(spec, { stage: 1, anchorT });
    expect(at(0.1)).toContain("data-glow");
    expect(at(0.1)).not.toContain('data-fault="burnt"');
    expect(at(0.4)).toContain('data-fault="burnt"');
    expect(at(0.4)).not.toContain("data-glow");
    expect(at(0.65)).toContain('data-bb-loose="r1"');
    expect(at(1)).toContain("data-glow");
    for (const t of [0.1, 0.4, 1]) expect(at(t)).not.toMatch(/mA<|Ω<| V</);
  });

  it("writes the current on the wire, and in red the current that burnt the LED", () => {
    const fitted = render(spec, { stage: 2, values: { resistor: 1 } });
    expect(fitted).toContain('data-meter="back">13 mA<');
    expect(fitted).toContain('data-tag="ohms">220 Ω<');
    const bare = render(spec, { stage: 2, values: { resistor: 0 } });
    expect(bare).toContain('data-meter="back">0 mA<');
    expect(bare).toMatch(/fill="var\(--color-band-red\)"[^>]*data-meter="led1">297 mA</);
    expect(bare).toContain('data-fault="burnt"');
  });

  it("burns three gate boards after the check and lights the fourth", () => {
    expect(render(spec, { stage: 3, target })).not.toContain("data-fault");
    const html = render(spec, { stage: 3, target, values: { answer: 10 }, verdict: missed });
    expect(html.match(/data-fault="burnt"/g)).toHaveLength(3);
    expect(html.match(/data-glow/g)).toHaveLength(1);
  });

  it("shows the clips before Power only on the assisted item", () => {
    expect(render(spec, { stage: 3, target })).not.toContain("data-clips");
    expect(render(spec, { stage: 3, target: spec.practice!.items[1]!.target }).match(/data-clips/g)).toHaveLength(4);
  });

  it("puts the review's working resistor after the LED", () => {
    const working = modeDef(4)!.board!(0, { fixed: {}, target: spec.retentionHooks.reviewTarget })!;
    const at = (id: string) => Object.values(working.build.parts.find((p) => p.id === id)!.pins).map((h) => Number(h!.slice(1)));
    expect(Math.max(...at("led1"))).toBeLessThanOrEqual(Math.min(...at("r1")));
  });

  it("practice places the resistor: beside the LED and in one column burn it", () => {
    const build = spec.practice!.items[2]!.target;
    const [control] = breadboard.predictionControls(spec, build);
    expect(control!.choices).toEqual([9, 2, 8]);
    expect(control!.optionLabels).toBeUndefined();
    expect([9, 2, 8].map((resistor) => breadboard.evaluate({ resistor }, build, 0, spec).kind)).toEqual(["parallel", undefined, "bypass"]);
    expect(breadboard.evaluate({ resistor: 2 }, build, 0, spec).correct).toBe(true);
    expect(breadboard.evaluate({}, build, 0, spec).kind).toBe("bare");
  });
});

describe("dim", () => {
  const spec = lesson("el-resistance-01");
  const target = spec.stage3Prediction.target;
  const brightness = (html: string) => [...html.matchAll(/data-brightness="([\d.]+)"/g)].map((m) => Number(m[1]));

  it("each stop on the rail narrows the resistor, cuts the current and dims the LED", () => {
    const seen = STOPS.map((ohms) => {
      const html = render(spec, { stage: 2, values: { ohms } });
      return { neck: Number(/data-neck="([\d.]+)"/.exec(html)![1]), amps: Number(/data-meter="back">(\d+) mA</.exec(html)![1]), glow: brightness(html)[0]!, ohms: html.includes(`data-tag="ohms">${formatOhms(ohms)}<`) };
    });
    for (let i = 1; i < seen.length; i++) {
      expect(seen[i]!.neck).toBeGreaterThan(seen[i - 1]!.neck);
      expect(seen[i]!.amps).toBeLessThan(seen[i - 1]!.amps);
      expect(seen[i]!.glow).toBeLessThanOrEqual(seen[i - 1]!.glow);
      expect(seen[i]!.ohms).toBe(true);
    }
  });

  it("snaps a value between two stops to the nearer one", () => {
    expect([100, 120, 130, 700, 900, 5000].map(nearestStop)).toEqual([100, 100, 150, 680, 1000, 1000]);
    for (const ohms of STOPS) expect(STOPS[stopIndex(ohms)]).toBe(ohms);
  });

  it("reads the rail in ohms, one step per stop", () => {
    let moved: number | undefined;
    const controls = breadboard.predictionControls(spec, { build: 1, ohms: 1000 });
    const html = render(spec, { stage: 2, values: { ohms: 220 }, input: { controls, onChange: (_, v) => (moved = v) } });
    expect(html).toMatch(/aria-valuemax="6"[^>]*aria-valuenow="2"[^>]*aria-valuetext="220 Ω"/);
    expect(moved).toBeUndefined();
  });

  it("keeps the loop before the swap beside the loop after it, dark until the check", () => {
    const open = render(spec, { stage: 3, target });
    expect(brightness(open)).toHaveLength(1);
    expect(open).toContain('data-tag="ohms">220 Ω<');
    expect(open).toContain('data-tag="ohms">1 kΩ<');
    expect(open.match(/data-meter="back"/g)).toHaveLength(1);
    const [before, after] = brightness(render(spec, { stage: 3, target, verdict: { correct: true, delta: 0 } }));
    expect(after!).toBeLessThan(before!);
  });

  it("the assisted item writes both currents before the check", () => {
    expect(render(spec, { stage: 3, target: spec.practice!.items[1]!.target }).match(/data-meter="back"/g)).toHaveLength(2);
  });

  it("names both misses, on the gate and on the rail", () => {
    expect(breadboard.evaluate({ answer: 1 }, target, 0, spec).kind).toBe("bigger");
    expect(breadboard.evaluate({ answer: 0 }, target, 0, spec).kind).toBe("same");
    expect(breadboard.evaluate({ ohms: 220 }, { build: 1, ohms: 1000 }, 0, spec).kind).toBe("bigger");
  });

  it("the simulator agrees with every answer the lesson grades", () => {
    for (const t of targetsOf(spec).filter((x) => x.answer !== undefined)) {
      const [before, after] = modeDef(5)!.compare!({ fixed: spec.stage2Exploration.fixed!, target: t }).map((s) => loopAmps(s));
      expect(Math.sign(after! - before!)).toBe(t.answer!);
    }
  });

  it("Stage 1 thins the stream with no numbers", () => {
    const at = (anchorT: number) => render(spec, { stage: 1, anchorT });
    expect(brightness(at(0.1))[0]!).toBeGreaterThan(brightness(at(0.5))[0]!);
    expect(brightness(at(0.5))[0]!).toBeGreaterThan(brightness(at(1))[0]!);
    for (const t of [0, 0.3, 0.5, 0.7, 1]) expect(at(t)).not.toMatch(/mA<|Ω<| V</);
  });
});

describe("calc", () => {
  const spec = lesson("el-pick-resistor-01");
  const gates = targetsOf(spec).filter((t) => t.build !== 1);

  it("the answer the content names is (V − Vf) / I, and gives the goal's current on the board", () => {
    for (const target of gates) {
      const options = calcOptions(target);
      expect(options.find((o) => !o.kind)!.ohms).toBe(target.ohms!);
      expect(new Set(options.map((o) => o.ohms)).size).toBe(4);
      const ctx = { fixed: spec.stage2Exploration.fixed!, target };
      expect(Math.abs(loopAmps(modeDef(6)!.fitted!(target.ohms, ctx)) * 1000 - target.milliamps!)).toBeLessThan(1);
      for (const o of options.filter((x) => x.kind)) {
        expect(breadboard.evaluate({ answer: o.ohms }, target, 0, spec)).toMatchObject({ correct: false, kind: o.kind });
        expect(Math.abs(loopAmps(modeDef(6)!.fitted!(o.ohms, ctx)) * 1000 - target.milliamps!)).toBeGreaterThan(2);
      }
    }
  });

  it("asks for what is left over, and writes it after the check or with the assisted help", () => {
    const target = spec.stage3Prediction.target;
    const open = render(spec, { stage: 3, target, values: {} });
    expect(open).toContain('data-share="left">?<');
    expect(open).toContain('data-share="bite">2 V<');
    expect(open).toContain('data-goal="20 mA"');
    expect(open).not.toContain('data-part-kind="resistor"');
    const missed = render(spec, { stage: 3, target, values: { answer: 250 }, verdict: { correct: false, delta: 100, kind: "ignoreVf" } });
    expect(missed).toContain('data-share="left">3 V<');
    expect(missed).toContain('data-meter="back">12 mA<');
    expect(render(spec, { stage: 3, target: spec.practice!.items[1]!.target, values: {} })).toContain('data-share="left">2 V<');
  });

  it("burns the LED behind a resistor worked out in milliamps", () => {
    const target = spec.stage3Prediction.target;
    const html = render(spec, { stage: 3, target, values: { answer: 0.15 }, verdict: { correct: false, delta: -149.85, kind: "milli" } });
    expect(html).toContain('data-fault="burnt"');
    expect(html).toContain('data-tag="ohms">0.15 Ω<');
  });

  it("offers the four colours by name under the board, and the bite follows the colour", () => {
    const controls = spec.stage2Exploration.controls.map((c) => ({ ...c }));
    const at = (color: number) => render(spec, { stage: 2, values: { ohms: 330, color }, input: { controls, onChange: () => {} } });
    for (const name of ["Red", "Yellow", "Green", "Blue"]) expect(at(0)).toContain(`>${name}<`);
    expect([0, 1, 2, 3].map((c) => /data-share="bite">([^<]+)</.exec(at(c))![1])).toEqual(["2 V", "2.1 V", "2.2 V", "3 V"]);
  });

  it("Stage 1 shares the push out with no numbers", () => {
    for (const t of [0, 0.3, 0.5, 0.7, 1]) {
      const html = render(spec, { stage: 1, anchorT: t });
      expect(html).toContain("data-push-bar");
      expect(html).not.toMatch(/mA<|Ω<| V</);
    }
  });
});

describe("chain and branches", () => {
  const spec = lesson("el-series-parallel-01");
  const fixed = spec.stage2Exploration.fixed!;
  const def = modeDef(7)!;
  const other = (layout: number, removed: number) => loopAmps(def.bench({ layout, removed }, { fixed, target: {} }), "led2");
  const meters = (html: string) => [...html.matchAll(/data-meter="\w+">(\d+) mA</g)].map((m) => Number(m[1]));

  it("the simulator agrees with the lesson: a chain dies with one LED, a branch does not notice", () => {
    expect(other(0, 0)).toBeGreaterThan(0.004);
    expect(other(0, 1)).toBe(0);
    expect(other(1, 1)).toBeCloseTo(other(1, 0), 4);
  });

  it("writes one current for the chain and one for each branch", () => {
    expect(meters(render(spec, { stage: 2, values: { layout: 0, removed: 0 } }))).toHaveLength(1);
    const pulled = meters(render(spec, { stage: 2, values: { layout: 1, removed: 1 } }));
    expect(pulled).toHaveLength(2);
    expect(pulled[0]).toBe(0);
    expect(pulled[1]).toBeGreaterThan(10);
  });

  it("draws the pulled LED above its holes, out of the circuit", () => {
    expect(render(spec, { stage: 2, values: { layout: 0, removed: 0 } })).not.toContain("data-bb-loose");
    const html = render(spec, { stage: 2, values: { layout: 0, removed: 1 } });
    expect(html).toContain('data-bb-loose="led1"');
    expect(html).not.toContain("data-glow");
    // Pulled on purpose: two empty holes, and no fault.
    expect(html.match(/data-empty-hole/g)).toHaveLength(2);
    expect(html).not.toContain("data-fault");
  });

  it("pulls the LED on the check, and names each misconception for its layout", () => {
    const chain = spec.stage3Prediction.target;
    const branch = spec.retentionHooks.reviewTarget!;
    expect(render(spec, { stage: 3, target: chain }).match(/data-glow/g)).toHaveLength(2);
    expect(render(spec, { stage: 3, target: chain, verdict: { correct: true, delta: 0 } })).not.toContain("data-glow");
    expect(render(spec, { stage: 3, target: branch, verdict: { correct: true, delta: 0 } }).match(/data-glow/g)).toHaveLength(1);
    expect([1, 2].map((answer) => breadboard.evaluate({ answer }, chain, 0, spec).kind)).toEqual(["ownPath", "shareMore"]);
    expect([0, 2].map((answer) => breadboard.evaluate({ answer }, branch, 0, spec).kind)).toEqual(["chainAll", "shareMore"]);
  });

  it("one LED alone only glows in branches", () => {
    const target = spec.practice!.items[2]!.target;
    const grade = (layout: number, removed: number) => breadboard.evaluate({ layout, removed }, target, 0, spec);
    expect(grade(1, 1).correct).toBe(true);
    expect(grade(0, 1)).toMatchObject({ correct: false, kind: "ownPath" });
    for (const layout of [0, 1]) expect(grade(layout, 0).correct).toBe(false);
  });

  it("Stage 4 sets both layouts beside their words", () => {
    const html = render(spec, { stage: 4 });
    expect(html).toContain('data-pair="chain"');
    expect(html).toContain('data-pair="branches"');
    expect(html.match(/data-glow/g)).toHaveLength(4);
  });
});

describe("knob", () => {
  const spec = lesson("el-potentiometer-01");
  const fixed = spec.stage2Exploration.fixed!;
  const target = spec.stage3Prediction.target;
  const ranges = (side: number) => Object.fromEntries([0, 11, 12, 8].map((code) => [code, knobRange({ fixed, target: { side } }, code).map((a) => Math.round(a * 1000))]));

  it("the simulator agrees: only the middle leg with one end changes the current", () => {
    expect(ranges(0)).toEqual({ 0: [19, 3], 11: [3, 3], 12: [0, 0], 8: [19, 19] });
    expect(ranges(1)[0]).toEqual([3, 19]);
  });

  it("fills the track in use and writes its ohms, more with every turn", () => {
    const at = (turn: number) => render(spec, { stage: 2, values: { turn } });
    expect([0.25, 0.5, 1].map((x) => Number(/data-track-used="(\d+)"/.exec(at(x))![1]))).toEqual([25, 50, 100]);
    expect(at(0.5)).toContain('data-tag="track">500 Ω<');
    expect(at(0.5)).toContain('data-flow="pot"');
    const amps = [0, 0.5, 1].map((x) => Number(/data-meter="back">(\d+) mA</.exec(at(x))![1]));
    expect(amps[0]!).toBeGreaterThan(amps[1]!);
    expect(amps[1]!).toBeGreaterThan(amps[2]!);
  });

  it("the current runs along the other stretch when the other end is wired", () => {
    const html = render(spec, { stage: 4, target: { ...target, side: 1, turn: 0.25 } });
    expect(html).toContain('data-track-used="75"');
    expect(html).toContain('data-flow="pot"');
  });

  it("reads a finger's direction as a turn, and keeps to the ends below the dial", () => {
    expect(turnAt(0, -10)).toBeCloseTo(0.5);
    expect(turnAt(-10, 10)).toBeCloseTo(0);
    expect(turnAt(10, 10)).toBeCloseTo(1);
    expect([turnAt(-1, 10), turnAt(1, 10)]).toEqual([0, 1]);
  });

  it("writes what a turn does on every checked board, never before", () => {
    expect(render(spec, { stage: 3, target })).not.toContain("data-meter");
    const html = render(spec, { stage: 3, target, values: { answer: 11 }, verdict: { correct: false, delta: 0, kind: "outerLegs" } });
    expect([...html.matchAll(/data-meter="back">([^<]+)</g)].map((m) => m[1]).sort()).toEqual(["0 mA", "19 mA", "19 → 3 mA", "3 mA"]);
  });

  it("practice wires the knob: both ends or the middle alone make no dimmer", () => {
    const build = spec.practice!.items[2]!.target;
    const [control] = breadboard.predictionControls(spec, build);
    expect(control!.choices).toEqual([11, 0, 12]);
    expect([11, 0, 12].map((legs) => breadboard.evaluate({ legs }, build, 0, spec).kind)).toEqual(["outerLegs", undefined, "wiperOnly"]);
    expect(breadboard.evaluate({ legs: 0 }, build, 0, spec).correct).toBe(true);
    expect(render(spec, { stage: 3, target: build, values: {} })).not.toContain('data-meter');
  });

  it("Stage 1 dims and brightens with no numbers", () => {
    const at = (anchorT: number) => render(spec, { stage: 1, anchorT });
    const glow = (html: string) => Number(/data-brightness="([\d.]+)"/.exec(html)![1]);
    expect(glow(at(0))).toBeGreaterThan(glow(at(0.55)));
    expect(glow(at(1))).toBeGreaterThan(glow(at(0.55)));
    for (const x of [0, 0.3, 0.55, 1]) expect(at(x)).not.toMatch(/mA<|Ω<| V</);
  });
});

describe("builds", () => {
  it("only use holes that exist and footprints the workbench can snap to", () => {
    for (const s of allScenes()) {
      const geo = geometry(s.layout, s.build);
      for (const part of s.build.parts) {
        for (const h of Object.values(part.pins)) expect(h && (holeExists(h, s.layout) || geo.at(h) !== null)).toBeTruthy();
        if (!isPlaceable(part.kind)) continue;
        const pts = FOOTPRINTS[part.kind].map(([pin]) => geo.at(part.pins[pin]!)!);
        const [a, b] = [pts[0]!, pts[pts.length - 1]!];
        const span = FOOTPRINTS[part.kind][FOOTPRINTS[part.kind].length - 1]![1];
        // A resistor bent into a single strip (the bypass mistake) leaves a hole at each end for the wires.
        if (part.kind === "resistor" && a.x === b.x) {
          expect(Math.abs(b.y - a.y)).toBe(40);
          continue;
        }
        expect(Math.round(Math.hypot(b.x - a.x, b.y - a.y))).toBe(span * 20);
      }
    }
  });

  it("run chapter 1 on a 3 V coin cell with 50 Ω inside", () => {
    const s = modeDef(0)!.working({ fixed: lesson("el-loop-01").stage2Exploration.fixed ?? {}, target: {} });
    expect(s.build.parts.find((p) => p.kind === "supply")!.props).toEqual({ volts: 3, ohms: 50 });
  });
});

describe("gates", () => {
  it("shuffle the same way for a seed, and differently across seeds", () => {
    expect(shuffle([0, 2, 1, 3], 1)).toEqual(shuffle([0, 2, 1, 3], 1));
    expect(shuffle([0, 2, 1, 3], 1).sort()).toEqual([0, 1, 2, 3]);
    const firsts = new Set([0, 1, 2, 3, 4, 5].map((seed) => shuffle([0, 2, 1, 3], seed).indexOf(0)));
    expect(firsts.size).toBeGreaterThan(1);
  });

  it("map miss codes to the content's kind names", () => {
    expect([1, 2, 3, 4, 6, 7, 8].map((c) => MISS_KINDS[c])).toEqual(["open", "oneWire", "sameEnd", "reversed", "row", "gap", "bypass"]);
    expect(MISS_KINDS[5]).toBeUndefined();
  });

  it("pick a board: letters follow the shuffled order, tapping a board picks its code", () => {
    const spec = lesson("el-loop-01");
    const target = spec.stage3Prediction.target;
    const codes = gateCodes(0, target);
    const [control] = breadboard.predictionControls(spec, target);
    expect(control!.choiceLabels?.[codes[2]!]).toBe("lesson.choice.breadboard.c");
    const html = render(spec, { stage: 3, values: { answer: codes[1]! } });
    expect(html.match(/data-gate-board=/g)).toHaveLength(4);
    expect(html).toContain('data-gate-board="b" data-picked="true"');
    expect(html).not.toContain("data-flow");
  });

  it("lay four wide boards out in one column and full-height ones two by two", () => {
    expect(gateColumns(4, 306, 110)).toBe(1);
    expect(gateColumns(4, 306, 280)).toBe(2);
  });

  it("pick an outcome: the switch lesson names plusOnly and usedUp", () => {
    const spec = lesson("el-switch-01");
    const target = spec.stage3Prediction.target;
    const [control] = breadboard.predictionControls(spec, target);
    expect(control!.variableName).toBe("brightness");
    expect(control!.choices).toEqual([1, 0, 0.5]);
    expect(control!.choiceLabels?.[0.5]).toBe("lesson.choice.breadboard.dim");
    expect(breadboard.evaluate({ brightness: 0 }, target, 0, spec).correct).toBe(true);
    expect(breadboard.evaluate({ brightness: 1 }, target, 0, spec).kind).toBe("plusOnly");
    expect(breadboard.evaluate({ brightness: 0.5 }, target, 0, spec).kind).toBe("usedUp");
    // Closing it asks the other way round, from an open, dark start.
    const closing = spec.practice!.items[1]!.target;
    expect(breadboard.predictionControls(spec, closing)[0]!.choiceLabels?.[1]).toBe("lesson.choice.breadboard.lights");
    expect(breadboard.evaluate({ brightness: 0 }, closing, 0, spec).kind).toBe("plusOnly");
    expect(render(spec, { stage: 3, target: closing, values: {} })).not.toContain("data-glow");
    expect(render(spec, { stage: 3, target: closing, values: { brightness: 1 }, verdict: { correct: true, delta: 0 } })).toContain("data-glow");
  });
});

describe("practice and builds", () => {
  it("strips practice: passes on the long leg's strip, names row, gap and bypass", () => {
    const spec = lesson("el-strips-01");
    const target = { column: 5, row: 3 };
    expect(breadboard.evaluate({ column: 5, row: 4 }, target, 0, spec).correct).toBe(true);
    expect(breadboard.evaluate({ column: 3, row: 2 }, target, 0, spec).kind).toBe("row");
    expect(breadboard.evaluate({ column: 5, row: 7 }, target, 0, spec).kind).toBe("gap");
    expect(breadboard.evaluate({ column: 6, row: 1 }, target, 0, spec).kind).toBe("bypass");
    // Below the gap the f–j strip is the one that counts.
    expect(breadboard.evaluate({ column: 5, row: 9 }, { column: 5, row: 7, side: 1 }, 0, spec).correct).toBe(true);
    expect(breadboard.evaluate({ column: 5, row: 0 }, { column: 5, row: 7, side: 1 }, 0, spec).kind).toBe("gap");
  });

  it("build items grade the simulated build", () => {
    const loop = lesson("el-loop-01");
    const build = { build: 1, lit: 1, faults: 0 };
    expect(breadboard.initialValues(loop, 3, build)).toEqual({ outWire: 0, backWire: 0 });
    expect(breadboard.evaluate({ outWire: 1, backWire: 0 }, build, 0, loop)).toMatchObject({ correct: false, kind: "open" });
    expect(breadboard.evaluate({ outWire: 1, backWire: 1 }, build, 0, loop).correct).toBe(true);
    const polarity = lesson("el-led-direction-01");
    expect(breadboard.evaluate({ flip: 1 }, build, 0, polarity)).toMatchObject({ correct: false, kind: "reversed" });
    const sw = lesson("el-switch-01");
    const off = { build: 1, lit: 0, side: 1, faults: 0 };
    expect(breadboard.evaluate({ closed: 1, side: 1 }, off, 0, sw)).toMatchObject({ correct: false, kind: "unchanged" });
    expect(breadboard.evaluate({ closed: 0, side: 0 }, off, 0, sw)).toMatchObject({ correct: false, kind: "swap" });
    expect(breadboard.evaluate({ closed: 0, side: 1 }, off, 0, sw).correct).toBe(true);
  });
});

describe("breadboard rendering", () => {
  it("is registered under its content slug", () => {
    expect(getInteractive("breadboard")?.evaluate).toBe(breadboard.evaluate);
  });

  it("loop: Stage 1 runs, breaks and runs again, with no numbers or fault marks", () => {
    const spec = lesson("el-loop-01");
    const at = (anchorT: number) => render(spec, { stage: 1, anchorT });
    expect(at(0.1)).toContain("data-glow");
    expect(at(0.55)).not.toContain("data-glow");
    expect(at(0.55)).toContain("data-stalled");
    expect(at(0.55)).not.toContain("data-fault");
    expect(at(0.55)).not.toContain("3 V");
    expect(at(1)).toContain("data-glow");
  });

  it("says whether the LED lights, on the bench and on each powered gate board", () => {
    const spec = lesson("el-loop-01");
    const lit = i18n.t("breadboard.say.lit", { ns: "learn" });
    const dark = i18n.t("breadboard.say.dark", { ns: "learn" });
    expect([lit, dark]).toEqual(["LED lit", "LED dark"]);
    expect(render(spec, { stage: 2, values: { outWire: 1, backWire: 0 } })).toContain(dark);
    expect(render(spec, { stage: 2, values: { outWire: 1, backWire: 1 } })).toContain(lit);
    const target = spec.stage3Prediction.target;
    const unchecked = render(spec, { stage: 3, target });
    expect(unchecked).not.toContain(lit);
    expect(unchecked).not.toContain(dark);
    const checked = render(spec, { stage: 3, target, values: { answer: 0 }, verdict: { correct: true, delta: 0 } });
    expect(checked.split(lit)).toHaveLength(1 + 1);
    expect(checked.split(dark)).toHaveLength(3 + 1);
  });

  it("read-only boards let a finger scroll the page; only their grips hold it", () => {
    expect(render(lesson("el-loop-01"), { stage: 2 })).not.toContain("touch-none");
  });

  it("loop bench: marks the break at the loose wire's own tip, dots waiting behind it", () => {
    const html = render(lesson("el-loop-01"), { stage: 2, values: { outWire: 1, backWire: 0 } });
    expect(html.match(/data-fault="gap"/g)).toHaveLength(1);
    expect(html).toContain('data-stalled="w+"');
    expect(html).not.toContain("data-flow=");
  });

  it("is silent in Stage 1", () => {
    const html = render(lesson("el-loop-01"), { stage: 1, anchorT: 0.3 });
    expect(html).toContain("gb-anchoring");
    expect(html).not.toContain("data-bb-tray");
  });

  it("loop bench: draws a pulled-out wire lifted off the board, with a tap target on its end", () => {
    const spec = lesson("el-loop-01");
    const controls = breadboard.predictionControls(spec, { build: 1, lit: 1 });
    const html = render(spec, { stage: 2, values: { outWire: 1, backWire: 0 }, input: { controls, onChange: () => {} } });
    expect(html).toContain('data-bb-loose="w-"');
    expect(html).not.toContain('data-bb-loose="w+"');
    expect(html.match(/data-bb-tap/g)).toHaveLength(2);
  });

  it("strips bench: draws the column and row rails and a grip on the free end", () => {
    const spec = lesson("el-strips-01");
    const controls = breadboard.predictionControls(spec, { column: 5, row: 0 });
    const html = render(spec, { stage: 2, values: { column: 2, row: 0 }, input: { controls, onChange: () => {} } });
    expect(html.match(/role="slider"/g)).toHaveLength(2);
    expect(html).toContain('aria-orientation="vertical"');
    // The row rail is read as the letter printed on the board, never as its index.
    expect(html).toMatch(/aria-label="Row"[^>]*aria-valuetext="[a-j]"/);
    expect(html).toContain("gb-handle-grip");
  });

  it("describes gate boards part by part for screen readers", () => {
    const t = (key: string, vars: Record<string, string> = {}) => `${key.split(".").pop()}(${Object.values(vars).join(",")})`;
    const board = modeDef(1)!.board!(4, { fixed: {}, target: {} })!;
    const text = describeBuild(board.build, t);
    expect(text).toContain("led(a4,a3)");
    expect(text).toContain("wire(terminal(+),c3)");
    expect(text).not.toContain("supply");
  });
});
