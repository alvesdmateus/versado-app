import { expect, test } from "@playwright/test";
import { LearningService, createMemoryLearningRepositories, createModuleProgress } from "../../packages/core/src/learning";
import { loadLearningContent } from "../../apps/api/src/content";
import { lessons, stub, url } from "./stub-api";

/** Closing a lesson low in a long chapter brings its row back; opening the chapter otherwise starts at the top. */
test("a closed lesson returns to its own row, with focus", async ({ page }) => {
  const course = loadLearningContent()[0]!;
  const chapter = course.chapters[0]!;
  const inChapter = lessons.filter((m) => m.chapterId === chapter.id);
  const lesson = inChapter[inChapter.length - 2]!;
  const service = new LearningService(
    createMemoryLearningRepositories({
      tracks: [course.track],
      chapters: course.chapters,
      modules: course.modules,
      progress: inChapter.map((m) => ({ ...createModuleProgress("u", m.id), stage: 4 as const, completedAt: new Date() })),
    })
  );
  const [tracks, track] = [await service.listTracks("u"), await service.getTrack("u", course.track.id)];
  await stub(page);
  await page.route(/\/api\/learn\/tracks/, (route) =>
    route.fulfill({
      json: route.request().url().endsWith("/tracks") ? { tracks } : track,
      headers: { "access-control-allow-origin": route.request().headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": "content-type,authorization" },
    })
  );
  const row = page.getByRole("button", { name: new RegExp(`^${lesson.title}`) });

  await page.goto(url(lesson).split("/lessons/")[0]!);
  await expect(row).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(0);

  for (const leave of ["button", "back"] as const) {
    await row.click();
    await page.getByRole("listitem").filter({ has: row }).getByRole("button", { name: "Replay" }).click();
    await page.waitForURL("**/lessons/**");
    await expect(page.locator("svg[viewBox] text").first()).toBeVisible();
    if (leave === "back") await page.goBack();
    else await page.getByRole("button", { name: "Close lesson" }).click();
    await expect(row).toBeFocused();
    await expect(row).toBeInViewport({ ratio: 1 });
  }
});
