import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ModuleSpec, ModuleStage } from "@versado/core";
import { diagnose, differenceOfSquares } from "./DifferenceOfSquares";
import { getInteractive } from "./index";
import type { BoardProps, Values } from "./types";

// Runtime import keeps API source outside the web compiler's rootDir.
const contentPath = "../../../../../api/src/content/mathematics";
const { algebraModules } = (await import(contentPath)) as { algebraModules: { id: string; interactive: string; status: string; spec: ModuleSpec }[] };
const lesson = algebraModules.find((m) => m.id === "math-difference-of-squares-01")!;
const spec = lesson.spec;
const goal = spec.stage3Prediction.target;
const targets: Values[] = [goal, spec.retentionHooks.reviewTarget, ...spec.practice!.items.map((i) => i.target)];

const render = (stage: ModuleStage, props: Partial<BoardProps> = {}) =>
  renderToStaticMarkup(
    createElement(differenceOfSquares.Board, {
      spec,
      stage,
      values: differenceOfSquares.initialValues(spec, stage, goal),
      target: goal,
      verdict: null,
      anchorT: 1,
      changed: null,
      ...props,
    })
  );
/** Everything written on the board, in drawing order. */
const tags = (html: string) => [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);

describe("differenceOfSquares", () => {
  it("is the registered board of the published lesson", () => {
    expect(lesson.status).toBe("published");
    expect(getInteractive(lesson.interactive)?.evaluate).toBe(differenceOfSquares.evaluate);
  });

  it("solves every target inside the range its rails can reach", () => {
    for (const t of targets) {
      const [long, short] = differenceOfSquares.predictionControls(spec, t);
      const s = differenceOfSquares.solve(t);
      expect(s.long! * s.short!).toBe(t.a! ** 2 - t.b! ** 2);
      expect(s.long).toBeWithin(long!.min, long!.max + 1);
      expect(s.short).toBeWithin(short!.min, short!.max + 1);
      expect(differenceOfSquares.evaluate(s, t, 0)).toEqual({ correct: true, delta: 0 });
    }
  });

  it("keeps every exploration pair on the board, with something left to rebuild", () => {
    const [a, b] = spec.stage2Exploration.controls;
    const longest = differenceOfSquares.predictionControls(spec, goal)[0]!.max;
    expect(b!.max).toBeLessThan(a!.min);
    expect(a!.max + b!.max).toBeLessThanOrEqual(longest);
  });

  it("names the misconceptions, can reach each one at the gate, and writes copy for it", () => {
    const { a, b } = goal as { a: number; b: number };
    const named = {
      squared: { long: a - b, short: a - b },
      uncut: { long: a + b, short: a },
      unglued: { long: a, short: a - b },
      unturned: { long: 2 * a - b, short: a - b },
    };
    const [long, short] = differenceOfSquares.predictionControls(spec, goal);
    for (const [kind, v] of Object.entries(named)) {
      expect(differenceOfSquares.evaluate(v, goal, 0).kind).toBe(kind as never);
      expect(v.long).toBeLessThanOrEqual(long!.max);
      expect(v.short).toBeLessThanOrEqual(short!.max);
      expect(spec.stage3Prediction.adaptiveFeedback.byKind?.[kind]).toBeString();
    }
    expect(differenceOfSquares.evaluate({ long: 8, short: 4 }, goal, 0)).toEqual({ correct: false, delta: -2 });
  });

  it("never names the right answer as a mistake", () => {
    for (let a = 5; a <= 9; a++) for (let b = 1; b <= 4; b++) expect(diagnose(a + b, a - b, a, b)).toBeUndefined();
  });

  it("never starts the prediction on the answer", () => {
    for (const t of targets)
      expect(differenceOfSquares.evaluate(differenceOfSquares.initialValues(spec, 3, t), t, 0).correct).toBe(false);
  });

  it("keeps the gate honest: only the two squares and the learner's frame are measured", () => {
    const html = render(3, { values: { ...goal, long: 5, short: 2 } });
    expect(tags(html)).toEqual(["7", "3", "5 × 2"]);
    expect(html).toContain('data-strip="home"');
  });

  it("shows on a miss which area differs and what the sides were", () => {
    const values = { ...goal, long: 7, short: 4 };
    const html = render(3, { values, verdict: differenceOfSquares.evaluate(values, goal, 0) });
    expect(html).toContain("data-miss");
    expect(tags(html)).toContain("7 × 4 → 10 × 4");
  });

  it("writes nothing in Stage 1", () => {
    expect(tags(render(1))).toEqual([]);
  });

  it("writes every symbol of the formula on the shape it names", () => {
    const shown = tags(render(4));
    for (const { symbol } of spec.stage4Formalization.colorMapping) {
      expect(shown).toContain(symbol);
      expect(spec.stage4Formalization.formalExpression).toContain(symbol);
    }
  });

  it("guides from the square with its corner to the docked rectangle", () => {
    const target = spec.practice!.items[0]!.target;
    const at = (guide: number) => render(3, { target, guide, values: target });
    expect(at(0)).toContain('data-strip="home"');
    expect(at(0.6)).toContain('data-strip="moving"');
    expect(at(1)).toContain('data-strip="docked"');
    expect(tags(at(0))).toEqual(["6", "2"]);
    expect(tags(at(1))).toEqual(["6", "2", "2", "4"]);
  });
});
