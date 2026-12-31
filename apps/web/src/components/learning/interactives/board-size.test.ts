import { beforeAll, describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { LearningModule, ModuleStage } from "@versado/core";
import i18n from "@/i18n";
import { getInteractive } from "./index";

// Runtime import keeps API content outside the web TypeScript rootDir.
const contentPath = "../../../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => { modules: LearningModule[] }[] };
const lessons = loadLearningContent()
  .flatMap((course) => course.modules)
  .filter((m) => m.chapterId === "math-algebra" || m.chapterId === "math-calculus" || m.chapterId!.startsWith("ai-"));

/** Height over width of the board as drawn: at one width on screen, this is its height. */
const shape = ({ interactive, spec }: LearningModule, stage: ModuleStage, target = spec.stage3Prediction.target) => {
  const def = getInteractive(interactive)!;
  const html = renderToStaticMarkup(
    createElement(def.Board, { spec, stage, target, values: def.initialValues(spec, stage, target), verdict: null, anchorT: 1, changed: null })
  );
  const [, , w, h] = html.match(/viewBox="([^"]+)"/)![1]!.split(" ").map(Number);
  return h! / w!;
};

beforeAll(() => i18n.changeLanguage("en"));

describe("board size", () => {
  it("covers both chapters", () => expect(lessons.length).toBeGreaterThan(15));

  for (const lesson of lessons)
    it(`${lesson.id} keeps one board size through its stages and practice`, () => {
      const first = shape(lesson, 1);
      for (const stage of [2, 3, 4] as const) expect(shape(lesson, stage)).toBeCloseTo(first, 3);
      for (const item of lesson.spec.practice?.items ?? []) expect(shape(lesson, 3, item.target)).toBeCloseTo(first, 3);
    });
});
