import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ModuleSpec, ModuleStage } from "@versado/core";
import { getInteractive } from "./index";
import { lineRegion, lineText, pegs, relation, sign, testPoints } from "./LineRegion";
import type { BoardProps, Values } from "./types";

// Runtime import keeps API source outside the web compiler's rootDir.
const contentPath = "../../../../../api/src/content/mathematics";
const { algebraModules } = (await import(contentPath)) as { algebraModules: { id: string; interactive: string; status: string; spec: ModuleSpec }[] };
const lesson = algebraModules.find((m) => m.id === "math-linear-inequality-01")!;
const spec = lesson.spec;
const goal = spec.stage3Prediction.target;
const review = spec.retentionHooks.reviewTarget;
const items = spec.practice!.items;
const targets: Values[] = [goal, review, ...items.map((i) => i.target)];

const render = (stage: ModuleStage, props: Partial<BoardProps> = {}) =>
  renderToStaticMarkup(
    createElement(lineRegion.Board, {
      spec,
      stage,
      values: lineRegion.initialValues(spec, stage, goal),
      target: goal,
      verdict: null,
      anchorT: 1,
      changed: null,
      ...props,
    })
  );
const tags = (html: string) => [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const checked = (values: Values, target = goal) => render(3, { values, target, verdict: lineRegion.evaluate(values, target, 0) });

describe("lineRegion", () => {
  it("is the registered board of the published inequality lesson", () => {
    expect(lesson.status).toBe("published");
    expect(getInteractive(lesson.interactive)?.evaluate).toBe(lineRegion.evaluate);
  });

  it("compares a point with the line at its own x", () => {
    expect(relation(-2, 3, 1, 1)).toBe("above");
    expect(relation(2, 1, 1, 1)).toBe("below");
    expect(relation(1, 2, 1, 1)).toBe("level");
  });

  it("asks for two labelled choices and starts with neither made", () => {
    const controls = lineRegion.predictionControls(spec, goal);
    expect(controls.map((c) => [c.variableName, c.choices])).toEqual([
      ["side", [1, -1]],
      ["edge", [0, 1]],
    ]);
    for (const c of controls) for (const v of c.choices!) expect(c.choiceLabels?.[v]).toBeString();
    expect(lineRegion.initialValues(spec, 3, goal)).toEqual({});
  });

  it("solves every target and writes the sign its wording uses", () => {
    for (const t of targets) expect(lineRegion.evaluate(lineRegion.solve(t), t, 0)).toEqual({ correct: true, delta: 0 });
    expect(spec.stage4Formalization.formalExpression).toBe(`y ${sign(goal.side!, goal.edge)} ${lineText(goal.m!, goal.c!)}`);
    for (const { prompt, target } of items) expect(prompt).toContain(`y ${sign(target.side!, target.edge)} ${lineText(target.m!, target.c!)}`);
  });

  it("names left-right reading only where it leads to the wrong side", () => {
    expect(lineRegion.evaluate({ side: 1, edge: 0 }, goal, 0).kind).toBe("leftRight");
    expect(lineRegion.evaluate({ side: -1, edge: 1 }, review, 0).kind).toBe("leftRight");
    // On a falling line "less is left" picks the right side, so a miss there is something else.
    expect(lineRegion.evaluate({ side: -1, edge: 0 }, items[2]!.target, 0).kind).toBeUndefined();
  });

  it("names a wrong decision about the line once the side is right", () => {
    expect(lineRegion.evaluate({ side: -1, edge: 1 }, goal, 0).kind).toBe("edgeIn");
    expect(lineRegion.evaluate({ side: 1, edge: 0 }, review, 0).kind).toBe("edgeOut");
    for (const k of ["leftRight", "edgeIn", "edgeOut"]) expect(spec.stage3Prediction.adaptiveFeedback.byKind?.[k]).toBeString();
  });

  it("finds three test points on either side of every line, all on the board and on that side", () => {
    for (const t of targets)
      for (const side of [1, -1] as const) {
        const points = testPoints(t.m!, t.c!, side);
        expect(points).toHaveLength(3);
        for (const p of points) expect(relation(p.x, p.y, t.m!, t.c!)).toBe(side > 0 ? "above" : "below");
      }
  });

  it("shows inclusion without colour: solid with filled pegs, or dashed with hollow ones", () => {
    const part = (html: string) => html.slice(html.indexOf("data-edge"));
    const out = part(render(3, { values: { side: -1, edge: 0 } }));
    const within = part(render(3, { values: { side: -1, edge: 1 } }));
    expect(out).toStartWith('data-edge="out"><line');
    expect(out.slice(0, out.indexOf("</line>"))).toContain('stroke-dasharray="9 8"');
    expect(within.slice(0, within.indexOf("</line>"))).not.toContain("stroke-dasharray");
    expect(out).toContain('fill="var(--color-gb-ground)" stroke="var(--color-band-blue)"');
    expect(within).toContain('fill="var(--color-band-blue)" stroke="var(--color-band-blue)"');
    expect(pegs(goal.m!, goal.c!, "level").length).toBeGreaterThan(1);
  });

  it("shades nothing before a side is picked and no test point before the check", () => {
    expect(render(3)).not.toContain("data-region");
    const picked = render(3, { values: { side: 1 } });
    expect(picked).toContain('data-region="above"');
    expect(picked).toContain('data-edge="open"');
    expect(picked).not.toContain("gb-march");
  });

  it("draws the evidence of a miss: gaps on the wrong side, rings on the line", () => {
    expect(checked({ side: 1, edge: 0 }).match(/gb-march/g)).toHaveLength(3);
    const rings = checked({ side: -1, edge: 1 });
    expect(rings.match(/gb-march/g)).toHaveLength(pegs(goal.m!, goal.c!, "level").length);
    expect(checked({ side: -1, edge: 0 })).not.toContain("gb-march");
  });

  it("keeps the two heights at the ends of the gap while exploring", () => {
    expect(tags(render(2)).filter((s) => ["-1", "3"].includes(s!)).length).toBeGreaterThanOrEqual(2);
  });

  it("writes every symbol of the formula on the board", () => {
    const shown = tags(render(4)).map((s) => s!.replace("&lt;", "<"));
    for (const { symbol } of spec.stage4Formalization.colorMapping) {
      expect(shown).toContain(symbol);
      expect(spec.stage4Formalization.formalExpression).toContain(symbol);
    }
  });

  it("guides from the line to one comparison, its side, and the line itself", () => {
    const target = items[0]!.target;
    const at = (guide: number) => render(3, { target, guide, values: lineRegion.solve(target) });
    expect(at(0.1)).not.toContain("data-region");
    expect(at(0.7)).toContain('data-region="above"');
    expect(at(0.7)).toContain('data-edge="open"');
    expect(at(1)).toContain('data-edge="in"');
  });
});
