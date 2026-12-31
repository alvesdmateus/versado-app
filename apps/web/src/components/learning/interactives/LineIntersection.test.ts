import { beforeAll, describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ModuleSpec } from "@versado/core";
import i18n from "@/i18n";
import { getInteractive } from "./index";
import { HEADING, lineIntersection, STUB_X } from "./LineIntersection";
import type { BoardProps, Values } from "./types";

// Runtime import keeps API content outside the web TypeScript rootDir.
const contentPath = "../../../../../api/src/content/mathematics";
const { algebraModules } = (await import(contentPath)) as { algebraModules: { id: string; spec: ModuleSpec }[] };
const spec = algebraModules.find((m) => m.id === "math-equation-intersection-01")!.spec;
const targets = [spec.stage3Prediction.target, spec.retentionHooks.reviewTarget];

const board = getInteractive("line-intersection")!.Board;
const render = (target: Values, props: Partial<BoardProps> = {}) =>
  renderToStaticMarkup(
    createElement(board, {
      spec, stage: 3, target, values: lineIntersection.initialValues(spec, 3, target), verdict: null, anchorT: 1, changed: null,
      input: { controls: lineIntersection.predictionControls(spec, target), onChange() {} }, ...props,
    })
  );

type Line = { x1: number; y1: number; x2: number; y2: number; color: string };
/** Every blue or emerald stroke on the board: the two lines of the equation. */
const lines = (html: string): Line[] =>
  [...html.matchAll(/<line [^>]*>/g)]
    .map(([tag]) => {
      const n = (name: string) => Number(tag.match(new RegExp(` ${name}="([^"]+)"`))?.[1]);
      return { x1: n("x1"), y1: n("y1"), x2: n("x2"), y2: n("y2"), color: tag.match(/stroke="var\(--color-band-(blue|emerald)\)"/)?.[1] ?? "" };
    })
    .filter((l) => l.color);
const highest = (ls: Line[], color: string) => Math.min(...ls.filter((l) => l.color === color).flatMap((l) => [l.y1, l.y2]));

beforeAll(() => i18n.changeLanguage("en"));

describe("lineIntersection", () => {
  it("stops both lines short of the crossing until the learner commits, in the lesson and its review", () => {
    for (const target of targets) {
      const answer = lineIntersection.solve(target).x!;
      expect(STUB_X + HEADING).toBeLessThan(answer);
      const hidden = lines(render(target));
      // Board heights grow downward: the climbing stub ends below the flat line.
      expect(highest(hidden, "blue")).toBeGreaterThan(highest(hidden, "emerald"));
      for (const verdict of [{ correct: true, delta: 0 }, { correct: false, delta: 1 }]) {
        const shown = lines(render(target, { values: { x: answer + verdict.delta }, verdict }));
        expect(highest(shown, "blue")).toBeLessThan(highest(shown, "emerald"));
      }
    }
  });

  it("leaves enough to work the crossing out: the start, and the climb of one step", () => {
    for (const target of targets) {
      const html = render(target);
      expect(html).toContain(`>+${target.m}</text>`);
      expect(html).toContain(`>${target.c}</text>`);
    }
  });

  it("never writes or says the crossing before the check", () => {
    for (const target of targets) {
      const answer = lineIntersection.solve(target).x!;
      const hidden = render(target);
      const crossing = `(${answer}, ${target.c})`;
      expect(hidden).not.toContain(crossing);
      expect(hidden).not.toMatch(new RegExp(`${answer} across`));
      expect(render(target, { values: { x: answer }, verdict: { correct: true, delta: 0 } })).toContain(crossing);
    }
  });

  it("keeps the whole lines while exploring", () => {
    const html = render({}, { stage: 2, values: { c: 5 }, input: undefined });
    expect(html).not.toContain('data-lines="stubs"');
    expect(html).toContain("(2, 5)");
  });

  it("keeps the marker's own label off the peg the climbing line starts from", () => {
    const html = render(targets[0]!);
    const start = html.match(/<circle cx="([\d.]+)" cy="[\d.]+" r="5" fill="var\(--color-band-blue\)"/)![1];
    const label = html.match(/<text[^>]* x="([\d.]+)"[^>]*>x = 0</)![1];
    expect(Number(label)).toBeGreaterThan(Number(start) + 5);
  });
});
