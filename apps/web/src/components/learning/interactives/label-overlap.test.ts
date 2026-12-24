import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ModuleSpec } from "@versado/core";
import type { LearningModuleInput } from "@versado/validation";
import { labelBox, roomySize, sceneLabel, type Box, type Spot } from "./board-kit";
import { INTERACTIVES } from "./index";
import { RAIL_GUTTER } from "./rail";
import type { Values } from "./types";

// Dynamic path keeps API content outside the web tsconfig's rootDir, as in LogRuler.test.ts.
const contentPath = "../../../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => { modules: LearningModuleInput[] }[] };
const lessons = loadLearningContent().flatMap((course) => course.modules);

/** Every label on a board with the room it takes. Widths are the placer's own estimate, so no font is needed. */
function labels(html: string) {
  return [...html.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)].map((m) => {
    const at = (name: string) => m[1]!.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
    const size = Number(at("font-size"));
    return { text: m[2]!, box: labelBox(m[2]!, { x: Number(at("x")), y: Number(at("y")), anchor: (at("text-anchor") ?? "start") as Spot["anchor"] }, size) };
  });
}

const clash = (a: Box, b: Box) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 2;

function board(lesson: LearningModuleInput, target: Values, values: Values, checked: boolean) {
  const spec = lesson.spec as ModuleSpec;
  const def = INTERACTIVES[lesson.interactive]!;
  const controls = def.predictionControls(spec, target);
  const verdict = checked ? def.evaluate(values, target, spec.stage3Prediction.tolerance, spec) : null;
  return renderToStaticMarkup(createElement(def.Board, { spec, stage: 3, values, target, verdict, anchorT: 1, changed: null, input: { controls, onChange() {} } }));
}

describe("board labels that can all be read", () => {
  // The order board settles its reveal in an effect; its addresses are checked in MatrixOrder.test.ts.
  for (const id of ["math-inverse-01", "math-linear-system-01"]) {
    it(`${id}: no label prints over another, whatever the answer`, () => {
      const lesson = lessons.find((m) => m.id === id)!;
      const spec = lesson.spec as ModuleSpec;
      const def = INTERACTIVES[lesson.interactive]!;
      const piles: string[] = [];
      for (const target of [spec.stage3Prediction.target, spec.retentionHooks.reviewTarget, ...spec.retentionHooks.reviewVariants.map((v) => v.target), ...spec.practice!.items.slice(1).map((item) => item.target)]) {
        const [across, up] = def.predictionControls(spec, target);
        // Every second mark across and every one up: the whole sweep takes ten seconds and finds no more.
        for (let a = across!.min; a <= across!.max + 1e-9; a += 2 * across!.step)
          for (let b = up!.min; b <= up!.max + 1e-9; b += up!.step)
            for (const checked of [false, true]) {
              const values = { ...def.initialValues(spec, 3, target), [across!.variableName]: a, [up!.variableName]: b };
              const all = labels(board(lesson, target, values, checked));
              all.forEach((x, i) => all.slice(i + 1).forEach((y) => clash(x.box, y.box) && piles.push(`(${a}, ${b}) ${x.text} | ${y.text}`)));
            }
      }
      expect(piles).toEqual([]);
    }, 60_000);
  }
});

describe("the up gap on the circle board", () => {
  it("never prints over a shadow's length, also when the goal is on the floor", () => {
    const lesson = lessons.find((m) => (m.spec as ModuleSpec).retentionHooks.reviewVariants.some((v) => v.prompt === "Move until the floor shadow points fully left."))!;
    const { target } = (lesson.spec as ModuleSpec).retentionHooks.reviewVariants.find((v) => v.prompt === "Move until the floor shadow points fully left.")!;
    const piles: string[] = [];
    for (let theta = 0; theta <= 6.28; theta += 0.05) {
      const all = labels(board(lesson, target, { theta }, true));
      const gap = all.find((l) => l.text.startsWith("Δy"));
      if (gap) for (const l of all) if (l !== gap && clash(gap.box, l.box)) piles.push(`${theta.toFixed(2)}: ${gap.text} | ${l.text}`);
    }
    expect(piles).toEqual([]);
  });
});

describe("rail names", () => {
  it("stay inside the board in every lesson, at the prediction and in exploration", () => {
    let seen = 0;
    for (const lesson of lessons) {
      const spec = lesson.spec as ModuleSpec;
      const def = INTERACTIVES[lesson.interactive]!;
      const target = spec.stage3Prediction.target;
      for (const stage of [2, 3] as const) {
        // Some boards leave the name of a control to the page, which translates it.
        const controls = (stage === 2 ? spec.stage2Exploration.controls : def.predictionControls(spec, target)).map((c) => ({ ...c, label: c.label ?? c.variableName }));
        const html = renderToStaticMarkup(createElement(def.Board, { spec, stage, values: def.initialValues(spec, stage, target), target, verdict: null, anchorT: 1, changed: null, input: { controls, onChange() {} } }));
        const [x0, y0] = html.match(/viewBox="(\S+) (\S+) /)!.slice(1).map(Number) as [number, number];
        for (const control of controls.filter((c) => def.axes?.[c.variableName] === "y")) {
          const name = labels(html).find((l) => l.text === control.label);
          if (!name) continue;
          seen++;
          expect({ id: lesson.id, stage, name: control.label, cut: name.box.y0 < y0 - 0.5 || name.box.x0 < x0 - RAIL_GUTTER }).toEqual({ id: lesson.id, stage, name: control.label, cut: false });
        }
      }
    }
    expect(seen).toBeGreaterThan(20);
  });
});

describe("labels on a board drawn small", () => {
  it("grow to the readable size, unless the board's edge would cut them", () => {
    expect(roomySize(14, 11, 200, "Marker")).toBe(14);
    expect(roomySize(14, 11, 44, "Marker")).toBeCloseTo(13.1, 1);
    expect(roomySize(14, 11, 20, "Marker")).toBe(11);
  });
});

describe("words a screen reader hears before formalization", () => {
  it("never include the lesson's goal, and the answers have a plain name", () => {
    for (const lesson of lessons) {
      const spec = lesson.spec as ModuleSpec;
      const def = INTERACTIVES[lesson.interactive]!;
      const target = spec.stage3Prediction.target;
      for (const stage of [1, 2, 3] as const) {
        const html = renderToStaticMarkup(createElement(def.Board, { spec, stage, values: def.initialValues(spec, stage, target), target, verdict: null, anchorT: 1, changed: null }));
        expect({ id: lesson.id, stage, goal: html.includes(`aria-label="${spec.targetSkill}"`) }).toEqual({ id: lesson.id, stage, goal: false });
        expect(sceneLabel(spec, stage)).not.toBe(spec.targetSkill);
      }
      for (const control of def.predictionControls(spec, target)) expect(`${lesson.id} ${control.label}`).not.toMatch(/′|\?$/);
    }
  });
});
