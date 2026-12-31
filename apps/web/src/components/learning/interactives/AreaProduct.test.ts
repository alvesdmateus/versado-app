import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { areaProduct } from "./AreaProduct";
import type { ModuleSpec } from "@versado/core";

const spec = {} as ModuleSpec; // Not read by solve or evaluate.
const judge = (a: number, b: number) => areaProduct.evaluate({ a, b }, { area: 30 }, 0, spec);

describe("a rectangle with both sides free", () => {
  it("accepts every rectangle of the area, whichever way round", () => {
    for (const [a, b] of [[5, 6], [6, 5], [10, 3]] as const) expect(judge(a, b).correct).toBe(true);
  });
  it("counts the tiles over or under the goal", () => {
    expect(judge(6, 6)).toMatchObject({ correct: false, delta: 6 });
    expect(judge(4, 7)).toMatchObject({ correct: false, delta: -2 });
  });
  it("is solved by one that fits the board", () => {
    const { a, b } = areaProduct.solve({ area: 30 }, spec);
    expect(a! * b!).toBe(30);
    expect(b!).toBeLessThanOrEqual(8);
  });
});

describe("too many tiles", () => {
  const draw = (a: number, b: number, area: number) =>
    renderToStaticMarkup(
      createElement(areaProduct.Board, { spec, stage: 3, values: { a, b }, target: { area }, verdict: areaProduct.evaluate({ a, b }, { area }, 0, spec), anchorT: 1, changed: null })
    );
  const counted = (html: string) => html.match(/data-tile/g)?.length;

  it("draws only the goal's tiles solid and outlines the rest as one dashed shape", () => {
    for (const [a, b, area] of [[6, 6, 24], [7, 5, 30], [7, 6, 30], [9, 4, 28]] as const) {
      const html = draw(a, b, area);
      expect(counted(html)).toBe(area);
      expect(html).toMatch(/<path data-extra="true"[^>]*stroke-dasharray/);
    }
  });
  it("outlines nothing when the count is right or short", () => {
    expect(draw(6, 5, 30)).not.toContain("data-extra");
    expect(draw(5, 5, 30)).not.toContain("data-extra");
  });
});
