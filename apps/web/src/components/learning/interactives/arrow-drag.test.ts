import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ModuleSpec } from "@versado/core";
import type { LearningModuleInput } from "@versado/validation";
import { INTERACTIVES } from "./index";
import { rotatePoint, turnFrom } from "./MatrixTurn";
import { carryTo, trimInput } from "./rail";
import { dropSpot } from "./VectorPath";

// Dynamic path keeps API content outside the web tsconfig's rootDir, as in LogRuler.test.ts.
const contentPath = "../../../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => { modules: LearningModuleInput[] }[] };
const lessons = loadLearningContent().flatMap((course) => course.modules);

const plane = { xMin: -5, xMax: 5, yMin: -5, yMax: 5 };

function draw(id: string, stage: 2 | 3) {
  const lesson = lessons.find((m) => m.id === id)!;
  const spec = lesson.spec as ModuleSpec;
  const def = INTERACTIVES[lesson.interactive]!;
  const target = spec.stage3Prediction.target;
  const controls = stage === 2 ? spec.stage2Exploration.controls : def.predictionControls(spec, target);
  // Away from the starting zeros, so every arrow is long enough to take by its body.
  const values = stage === 2 ? def.initialValues(spec, 2, target) : { ...def.initialValues(spec, 3, target), ...def.solve(target, spec) };
  return renderToStaticMarkup(
    createElement(def.Board, { spec, stage, values, target, verdict: null, anchorT: 1, changed: null, input: { controls, onChange() {} } })
  );
}
const count = (html: string, name: string) => html.split(`"${name}"`).length - 1;

describe("carrying an arrow", () => {
  it("lands on a peg and keeps both ends on the board", () => {
    expect(carryTo(plane, { x: 1.4, y: -2.6 }, 2, 1)).toEqual({ x: 1, y: -3 });
    expect(carryTo(plane, { x: 9, y: 9 }, 3, -2)).toEqual({ x: 2, y: 5 });
    expect(carryTo(plane, { x: -9, y: -9 }, -4, -4)).toEqual({ x: -1, y: -1 });
  });
  it("stops the step counts where the tip would leave the board", () => {
    const control = { variableName: "dx", label: "Across", min: -4, max: 4, step: 1, colorToken: "blue" as const };
    const input = { controls: [control, { ...control, variableName: "dy" }], onChange() {} };
    const [dx, dy] = trimInput(input, { dx: [-8, 2] })!.controls;
    expect([dx!.min, dx!.max]).toEqual([-4, 2]);
    expect([dy!.min, dy!.max]).toEqual([-4, 4]);
    expect(trimInput(undefined, {})).toBeUndefined();
  });
  it("clicks the second move onto the nearest dock, and leaves it where it is when far from both", () => {
    const docks = [{ x: -1, y: -1 }, { x: -4, y: -3 }];
    expect(dropSpot({ x: 0, y: 0 }, docks)).toEqual(docks[0]!);
    expect(dropSpot({ x: -4, y: -2 }, docks)).toEqual(docks[1]!);
    expect(dropSpot({ x: 3, y: 3 }, docks)).toEqual({ x: 3, y: 3 });
  });
});

describe("turning the floor by either arrow", () => {
  it("reads the same turn from the across arrow and the up arrow", () => {
    for (const turn of [-1, 0, 1]) {
      const across = rotatePoint({ x: 1, y: 0 }, turn);
      const up = rotatePoint({ x: 0, y: 1 }, turn);
      expect(turnFrom(across.x, across.y, 0)).toBeCloseTo(turn);
      expect(turnFrom(up.x, up.y, 1)).toBeCloseTo(turn);
    }
    // Half a turn either way is the same place.
    expect(Math.abs(turnFrom(0, -1, 1))).toBeCloseTo(2);
  });
  it("never leaves the control's range", () => {
    for (let a = 0; a < 360; a += 5)
      for (const start of [0, 1]) expect(Math.abs(turnFrom(Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180), start))).toBeLessThanOrEqual(2);
  });
});

describe("what can be taken on each board", () => {
  it("free arrows are carried while exploring only: at the prediction a carry would draw the answer", () => {
    for (const id of ["math-vector-01", "math-vector-sum-01"]) {
      expect(count(draw(id, 2), "gb-carry")).toBe(1);
      expect(count(draw(id, 3), "gb-carry")).toBe(0);
    }
  });
  it("every movable arrow can be taken by its body", () => {
    const bodies: [string, 2 | 3, number][] = [
      ["math-vector-01", 3, 1],
      ["math-vector-sum-01", 3, 1],
      ["math-matrix-stretch-01", 2, 2],
      ["math-matrix-columns-01", 2, 1],
      ["math-matrix-rotation-01", 2, 2],
      ["math-determinant-01", 2, 2],
      ["math-determinant-01", 3, 2],
      ["math-singular-01", 2, 1],
      // Its across undo is half a step long: shorter than a fingertip, so the tip alone covers it.
      ["math-inverse-01", 3, 1],
      ["math-linear-system-01", 3, 1],
      ["math-eigenvector-01", 2, 1],
    ];
    for (const [id, stage, n] of bodies) expect({ id, stage, n: count(draw(id, stage), "gb-arrow-halo") }).toEqual({ id, stage, n });
  });
  it("the determinant's tile has a third grip, on the corner where both arrows meet", () => {
    expect(count(draw("math-determinant-01", 2), "gb-handle-grip")).toBe(3);
  });
});
