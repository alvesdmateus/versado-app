import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLearningContent } from "../../../../api/src/content";
import { LessonThumbnail } from "./LessonThumbnail";
import { GRID_STEPS, MAX_PEGS, THUMBNAILS, type GridPoint, type ThumbnailSpec } from "./thumbnails";

const algebra = loadLearningContent()
  .flatMap((course) => course.modules)
  .filter((m) => m.chapterId === "math-algebra" && m.status === "published");

/** Every point a drawing names, without the bends: those only steer a curve. */
const points = (spec: ThumbnailSpec): GridPoint[] => [
  ...[...(spec.fills ?? []), ...(spec.guides ?? []), ...(spec.bands ?? [])].flatMap((shape) => shape.points),
  ...(spec.curves ?? []).flatMap((c) => [c.from, c.to]),
  ...(spec.pegs ?? []),
];

describe("lesson thumbnails", () => {
  it("draws every published Algebra lesson, and only lessons that exist", () => {
    const ids = new Set(loadLearningContent().flatMap((course) => course.modules.map((m) => m.id)));
    expect(algebra.length).toBeGreaterThan(0);
    expect(algebra.filter((m) => !THUMBNAILS[m.id]).map((m) => m.id)).toEqual([]);
    expect(Object.keys(THUMBNAILS).filter((id) => !ids.has(id))).toEqual([]);
  });

  for (const [id, spec] of Object.entries(THUMBNAILS)) {
    it(`${id} stays on the grid`, () => {
      for (const [x, y] of points(spec)) {
        expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
        expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
        expect(Math.max(x, y)).toBeLessThanOrEqual(GRID_STEPS);
      }
      // A curve's bend may lie outside; what is drawn may not.
      for (const { from, bend, to } of spec.curves ?? []) {
        for (let t = 0; t <= 1; t += 0.05) {
          for (const axis of [0, 1] as const) {
            const v = (1 - t) ** 2 * from[axis] + 2 * t * (1 - t) * bend[axis] + t ** 2 * to[axis];
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(GRID_STEPS);
          }
        }
      }
      const pegs = spec.pegs ?? [];
      expect(pegs.length).toBeLessThanOrEqual(MAX_PEGS);
      expect(new Set(pegs.map(String)).size).toBe(pegs.length);
    });
  }

  it("gives no two lessons the same picture", () => {
    const drawn = Object.keys(THUMBNAILS).map((id) => renderToStaticMarkup(<LessonThumbnail moduleId={id} />).replace(id, ""));
    expect(new Set(drawn).size).toBe(drawn.length);
  });

  it("is a silent picture without text, also for a lesson it does not know", () => {
    for (const id of [...Object.keys(THUMBNAILS), "nothing-here-01", "constructor"]) {
      const html = renderToStaticMarkup(<LessonThumbnail moduleId={id} />);
      expect(html).toContain('aria-hidden="true"');
      expect(html).not.toMatch(/<(text|title|animate)/);
    }
    expect(renderToStaticMarkup(<LessonThumbnail moduleId="constructor" />)).toContain('data-thumbnail="none"');
  });
});
