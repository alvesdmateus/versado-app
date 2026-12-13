import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ModuleSpec, ModuleStage } from "@versado/core";
import { lineText, output, print, ref, runTo, set, lit } from "./program";
import { COPY, divergeLine, nameBox, options, program, SWAP, SWAP_ORDERS, UPDATE, WORDS } from "./NameBox";
import { diagnose, ERROR, JOIN, resultOf, SUM, valueKinds } from "./ValueKinds";
import type { BoardProps, InteractiveDefinition, Values } from "./types";

// Runtime import keeps API source outside the web compiler's rootDir.
const contentPath = "../../../../../api/src/content/programming";
type Lesson = { id: string; interactive: string; spec: ModuleSpec };
const { valuesModules } = (await import(contentPath)) as { valuesModules: Lesson[] };
const DEFS: Record<string, InteractiveDefinition> = { "name-box": nameBox, "value-kinds": valueKinds };

const render = (def: InteractiveDefinition, spec: ModuleSpec, stage: ModuleStage, props: Partial<BoardProps> = {}) =>
  renderToStaticMarkup(
    createElement(def.Board, {
      spec,
      stage,
      values: def.initialValues(spec, stage, spec.stage3Prediction.target),
      target: spec.stage3Prediction.target,
      verdict: null,
      anchorT: 1,
      changed: null,
      ...props,
    })
  );

describe("program model", () => {
  it("runs assignments in order and reports the value an overwrite knocked out", () => {
    const prog = [set("x", lit(3)), set("x", lit(8)), print("x")];
    expect(runTo(prog, 1)).toEqual({ env: { x: 3 }, out: null, lost: null });
    expect(runTo(prog, 2).lost).toEqual({ name: "x", value: 3 });
    expect(output(prog)).toEqual([8]);
  });

  it("reads a box before storing back into it, and copies values, not links", () => {
    expect(output([set("x", lit(5)), set("x", ref("x", 3)), set("x", ref("x", 3)), print("x")])).toEqual([11]);
    expect(output([set("a", lit(4)), set("b", ref("a")), set("a", lit(9)), print("b")])).toEqual([4]);
  });

  it("prints Python source", () => {
    expect(lineText(set("x", ref("x", 2)))).toBe("x = x + 2");
    expect(lineText(print("a", "b"))).toBe("print(a, b)");
  });
});

describe("name-box", () => {
  it("loses a value without a spare box and swaps with one", () => {
    expect(output(program(SWAP, { a: 2, b: 7, spare: 0 }))).toEqual([7, 7]);
    expect(output(program(SWAP, { a: 2, b: 7, spare: 1 }))).toEqual([7, 2]);
  });

  it("offers exactly one line order that swaps", () => {
    const swaps = SWAP_ORDERS.map((_, order) => output(program(SWAP, { write: 1, a: 3, b: 6, order }))).filter(
      (out) => out[0] === 6 && out[1] === 3
    );
    expect(swaps).toHaveLength(1);
    expect(output(program(SWAP, { write: 1, a: 3, b: 6, order: 0 }))).toEqual([6, 3]);
  });

  it("builds every wrong option from a named misconception, with unique values", () => {
    for (const [mode, target] of [
      [0, { first: 3, second: 8 }],
      [UPDATE, { start: 5, add: 3 }],
      [COPY, { first: 4, later: 9 }],
      [SWAP, { a: 2, b: 7, spare: 0 }],
      [SWAP, { a: 5, b: 1, spare: 1 }],
    ] as const) {
      const opts = options(mode as 0, target);
      expect(new Set(opts.map((o) => o.value)).size).toBe(opts.length);
      expect(opts.filter((o) => !o.kind)).toHaveLength(1);
    }
    expect(options(UPDATE, { start: 5, add: 3 }).map((o) => o.value)).toEqual([5, 8, 11, WORDS]);
  });

  it("names the line where a wrong model parts from the program", () => {
    expect(divergeLine(UPDATE, "once")).toBe(2);
    expect(divergeLine(COPY, "linked")).toBe(2);
    expect(divergeLine(SWAP, "unchanged", 1)).toBe(3);
    expect(divergeLine(0, undefined)).toBeNull();
  });

  it("cues a snap when the pointer runs an assignment and a tick otherwise", () => {
    const spec = valuesModules.find((l) => l.id === "py-variable-01")!.spec;
    expect(nameBox.cue!("step", 1, { step: 0 }, spec, 2)).toBe("snap");
    expect(nameBox.cue!("step", 3, { step: 2 }, spec, 2)).toBe("step");
    expect(nameBox.cue!("step", 1, { step: 2 }, spec, 2)).toBe("step");
    expect(nameBox.cue!("second", 4, {}, spec, 2)).toBe("place");
  });
});

describe("value-kinds", () => {
  it("adds numbers, joins text and refuses a mix", () => {
    expect(resultOf(0, 0)).toBe(SUM);
    expect(resultOf(1, 1)).toBe(JOIN);
    expect(resultOf(1, 0)).toBe(ERROR);
    expect(resultOf(0, 1)).toBe(ERROR);
  });

  it("names each wrong result", () => {
    expect(diagnose(SUM, JOIN)).toBe("numeric");
    expect(diagnose(ERROR, JOIN)).toBe("error");
    expect(diagnose(JOIN, ERROR)).toBe("joins");
    expect(diagnose(SUM, ERROR)).toBe("converts");
    expect(diagnose(JOIN, SUM)).toBe("text");
    expect(diagnose(JOIN, JOIN)).toBeUndefined();
  });
});

describe("chapter 1 lessons against their boards", () => {
  for (const lesson of valuesModules) {
    const def = DEFS[lesson.interactive]!;
    const { spec } = lesson;
    const s3 = spec.stage3Prediction;

    it(`${lesson.id}: the answer is one of the options and checks as correct`, () => {
      for (const target of [s3.target, spec.retentionHooks.reviewTarget]) {
        const controls = def.predictionControls(spec, target);
        const answer = def.solve(target, spec);
        for (const c of controls) if (c.choices) expect(c.choices).toContain(answer[c.variableName]!);
        expect(def.evaluate(answer, target, s3.tolerance, spec).correct).toBe(true);
      }
    });

    it(`${lesson.id}: every wrong option is diagnosed with copy the lesson provides`, () => {
      const kinds = new Set(Object.keys(s3.adaptiveFeedback.byKind ?? {}));
      for (const target of [s3.target, spec.retentionHooks.reviewTarget]) {
        const [control] = def.predictionControls(spec, target);
        const truth = def.solve(target, spec)[control!.variableName];
        for (const choice of control!.choices ?? []) {
          if (choice === truth) continue;
          const verdict = def.evaluate({ [control!.variableName]: choice }, target, s3.tolerance, spec);
          expect(verdict.correct).toBe(false);
          expect(kinds.has(verdict.kind!)).toBe(true);
        }
      }
    });

    it(`${lesson.id}: every practice item is solvable with whole values in range`, () => {
      for (const item of spec.practice?.items ?? []) {
        const target = item.target as Values;
        const answer = def.solve(target, spec);
        expect(def.evaluate(answer, target, s3.tolerance, spec).correct).toBe(true);
        for (const c of def.predictionControls(spec, target)) {
          const v = answer[c.variableName]!;
          expect(Number.isInteger(v)).toBe(true);
          if (c.choices) expect(c.choices).toContain(v);
          else expect(v >= c.min && v <= c.max).toBe(true);
        }
        for (const name of item.presetControls ?? []) expect(name in answer).toBe(true);
      }
    });

    it(`${lesson.id}: renders every stage without notation in stage 1`, () => {
      const anchor = render(def, spec, 1);
      expect(anchor).toContain("gb-anchoring");
      for (const stage of [2, 3, 4] as const) expect(render(def, spec, stage)).toContain("<svg");
      const solved = def.solve(s3.target, spec);
      expect(render(def, spec, 3, { values: solved, verdict: { correct: true, delta: 0 } })).toContain("<svg");
    });
  }
});
