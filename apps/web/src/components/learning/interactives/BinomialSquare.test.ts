import { beforeAll, describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ModuleSpec, ModuleStage } from "@versado/core";
import i18n from "@/i18n";
import { SAMPLE_LESSON } from "@/lib/sample-lesson";
import { bandColor, INK, QUANTITY } from "../bands";
import { binomialSquare } from "./BinomialSquare";
import type { BoardProps, Values } from "./types";

const spec = SAMPLE_LESSON.spec as ModuleSpec;
const goal = spec.stage3Prediction.target;

const render = (stage: ModuleStage, props: Partial<BoardProps> = {}) =>
  renderToStaticMarkup(
    createElement(binomialSquare.Board, { spec, stage, values: binomialSquare.initialValues(spec, stage, goal), target: goal, verdict: null, anchorT: 1, changed: null, ...props })
  );
const answer = (total: number, target: Values = goal) =>
  render(3, { target, values: { ...target, total }, verdict: binomialSquare.evaluate({ ...target, total }, target, 0, spec) });
/** The four pieces in drawing order: a², the two strips, b². */
const pieces = (html: string) => [...html.matchAll(/<rect[^>]*stroke="([^"]*)"[^>]*>/g)].map((m) => ({ stroke: m[1], dashed: m[0].includes("stroke-dasharray") }));
const missing = (html: string) => html.match(/>[^<]*missing[^<]*</g) ?? [];

beforeAll(() => i18n.changeLanguage("en"));

describe("binomialSquare colour roles", () => {
  it("gives a and b one band each, and what they make together ink, at every stage", () => {
    const roles = [QUANTITY.first, QUANTITY.product, QUANTITY.product, QUANTITY.second].map(bandColor);
    for (const stage of [1, 2, 3, 4] as const) expect(pieces(render(stage)).map((p) => p.stroke)).toEqual(roles);
  });

  it("colours the controls and the formula's symbols like the pieces they name", () => {
    expect(spec.stage2Exploration.controls.map((c) => c.colorToken)).toEqual([QUANTITY.first, QUANTITY.second]);
    expect(spec.stage4Formalization.colorMapping.map((m) => m.colorToken)).toEqual([QUANTITY.first, QUANTITY.product, QUANTITY.second]);
    expect(bandColor("ink")).toBe(INK);
  });

  it("marks a left-out strip with dashes and words, never with red", () => {
    for (const [total, strips] of [[13, 2], [19, 1], [10, 0], [25, 0]] as const) {
      const html = answer(total);
      expect(pieces(html).filter((p) => p.dashed)).toHaveLength(strips);
      expect(missing(html)).toHaveLength(strips);
      expect(html).not.toContain(bandColor("red"));
    }
  });

  it("shows and says the four areas while exploring, down to the narrowest strip", () => {
    for (const [b, areas] of [[1, [36, 6, 6, 1]], [5, [36, 30, 30, 25]]] as const) {
      const html = render(2, { values: { a: 6, b } });
      const drawn = [...html.matchAll(/<text[^>]*>(\d+)<\/text>/g)].map((m) => Number(m[1]));
      expect(drawn.slice(0, 4)).toEqual([...areas]);
      expect(html).toContain(`Areas ${areas[0]}, ${areas[1]}, ${areas[2]} and ${areas[3]}`);
    }
  });

  it("adds the four pieces up only once the answer is right, then names them ab and ab", () => {
    expect(answer(25)).toContain("9 + 6 + 6 + 4 = 25");
    for (const html of [render(3), answer(13), answer(19)]) {
      expect(html).not.toContain("9 + 6 + 6 + 4");
      expect(html).not.toContain("Areas 9");
    }
    expect(render(4)).toContain("a² + ab + ab + b² = 25");
  });

  it("turns the words along a strip that is too narrow to read across", () => {
    expect(answer(13)).not.toContain("rotate(-90");
    expect(answer(40, { a: 6, b: 2 }).match(/rotate\(-90/g)).toHaveLength(1);
  });
});
