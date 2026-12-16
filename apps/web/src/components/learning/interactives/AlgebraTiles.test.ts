import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ModuleSpec, ModuleStage } from "@versado/core";
import { algebraTiles, fitTiles, stripSlot, tileSlot } from "./AlgebraTiles";
import { getInteractive } from "./index";
import type { BoardProps, Values } from "./types";

// Runtime import keeps API source outside the web compiler's rootDir.
const contentPath = "../../../../../api/src/content/mathematics";
const { algebraModules } = (await import(contentPath)) as { algebraModules: { id: string; interactive: string; status: string; spec: ModuleSpec }[] };
const lesson = algebraModules.find((m) => m.id === "math-factoring-01")!;
const spec = lesson.spec;
const goal = spec.stage3Prediction.target;
const targets: Values[] = [goal, spec.retentionHooks.reviewTarget, ...spec.practice!.items.map((i) => i.target)];

const render = (stage: ModuleStage, props: Partial<BoardProps> = {}) =>
  renderToStaticMarkup(
    createElement(algebraTiles.Board, {
      spec,
      stage,
      values: algebraTiles.initialValues(spec, stage, goal),
      target: goal,
      verdict: null,
      anchorT: 1,
      changed: null,
      ...props,
    })
  );
/** Everything written on the board, in drawing order. */
const tags = (html: string) => [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);

describe("algebraTiles", () => {
  it("is the registered board of the published factoring lesson", () => {
    expect(lesson.status).toBe("published");
    expect(getInteractive(lesson.interactive)?.evaluate).toBe(algebraTiles.evaluate);
  });

  it("solves every target inside the range its rails can reach, in either order", () => {
    const [p, q] = algebraTiles.predictionControls(spec, goal);
    for (const t of targets) {
      const s = algebraTiles.solve(t);
      expect(s.p).toBeWithin(p!.min, p!.max + 1);
      expect(s.q).toBeWithin(q!.min, q!.max + 1);
      expect(algebraTiles.evaluate(s, t, 0)).toEqual({ correct: true, delta: 0 });
      expect(algebraTiles.evaluate({ p: s.q!, q: s.p! }, t, 0).correct).toBe(true);
    }
  });

  it("names the misconceptions and writes copy for each", () => {
    const kind = (v: Values, t: Values) => algebraTiles.evaluate(v, t, 0).kind;
    expect(kind({ p: 1, q: 5 }, goal)).toBe("swapped");
    expect(kind({ p: 1, q: 4 }, goal)).toBe("stripsOnly");
    expect(kind({ p: 2, q: 2 }, { p: 1, q: 4 })).toBe("tilesOnly");
    expect(algebraTiles.evaluate({ p: 4, q: 3 }, goal, 0)).toEqual({ correct: false, delta: 6 });
    for (const k of ["swapped", "stripsOnly", "tilesOnly"]) expect(spec.stage3Prediction.adaptiveFeedback.byKind?.[k]).toBeString();
    // "The corner fits" needs a target another pair also multiplies to: the autonomous item has one.
    expect(spec.practice!.items.at(-1)!.target).toEqual({ p: 1, q: 4 });
  });

  it("never starts the prediction on the answer", () => {
    for (const t of targets) expect(algebraTiles.evaluate(algebraTiles.initialValues(spec, 3, t), t, 0).correct).toBe(false);
  });

  it("lays p strips on the right, q on top, and p·q tiles in the corner without overlap", () => {
    const p = 2;
    const q = 3;
    const boxes = [...Array.from({ length: p + q }, (_, i) => stripSlot(i, p)), ...Array.from({ length: p * q }, (_, i) => tileSlot(i, p))];
    const area = boxes.reduce((sum, b) => sum + b.w * b.h, 0);
    const unit = stripSlot(0, p).w;
    const x = stripSlot(0, p).h;
    expect(area).toBe((x + p * unit) * (x + q * unit) - x * x);
    for (const [i, a] of boxes.entries())
      for (const b of boxes.slice(i + 1)) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
  });

  it("counts places left empty and tiles left over", () => {
    expect(fitTiles(1, 5, 5, 6)).toEqual({ strips: { placed: 5, gap: 1 }, tiles: { placed: 5, gap: -1 } });
    const values = { p: 1, q: 5 };
    const shown = tags(render(3, { values, verdict: algebraTiles.evaluate(values, goal, 0) }));
    expect(shown).toContain("−1");
    expect(shown).toContain("+1");
  });

  it("keeps the gate honest: the frame never says what it would need before the check", () => {
    // The pile's 5 and 6 are the question; a 4-by-3 frame's own 7 strips and 12 tiles stay unsaid.
    expect(tags(render(3, { values: { p: 4, q: 3 } }))).toEqual(["x", "4", "x", "3", "5", "6"]);
  });

  it("hides no number in Stage 1 markup that could spoil the gate", () => {
    expect(tags(render(1))).toEqual([]);
  });

  it("writes every symbol of the formula on the shape it names", () => {
    const shown = tags(render(4));
    for (const { symbol } of spec.stage4Formalization.colorMapping) {
      expect(shown).toContain(symbol);
      expect(spec.stage4Formalization.formalExpression).toContain(symbol);
    }
  });

  it("guides through whole tiles only, ending on the laid rectangle", () => {
    const target = spec.practice!.items[0]!.target;
    for (const guide of [0, 0.1, 0.33, 0.6, 0.9, 1]) {
      const html = render(3, { target, guide, values: { p: 1 + guide, q: 1 + 3 * guide } });
      expect(tags(html).every((s) => !s!.includes("."))).toBe(true);
    }
    expect(tags(render(3, { target, guide: 1 }))).toEqual(["x", "2", "x", "4", "6", "8"]);
  });
});
