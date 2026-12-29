import { expect, test } from "@playwright/test";
import { LearningService, createMemoryLearningRepositories } from "../../packages/core/src/learning";
import { loadLearningContent } from "../../apps/api/src/content";
import { lessons, stub, url } from "./stub-api";

/** A page that could not load says so, and opens by itself when the device gets its connection back. */
const course = loadLearningContent()[0]!;
const lesson = lessons.find((m) => m.trackId === course.track.id)!;
const service = new LearningService(
  createMemoryLearningRepositories({ tracks: [course.track], chapters: course.chapters, modules: course.modules, progress: [] })
);

for (const [name, path, failed, arrived] of [
  ["the course", `/tracks/${course.track.id}`, "We couldn't load your track", course.track.title],
  ["the chapter", url(lesson).split("/lessons/")[0]!, "We couldn't load your track", course.chapters[0]!.title],
  ["a lesson", url(lesson), "We couldn't load this module", lesson.title],
] as const) {
  test(`${name} opens without a tap when the connection returns`, async ({ page, context }) => {
    let down = true;
    await stub(page);
    await page.route(/\/api\/learn\/tracks/, async (route) =>
      route.fulfill({
        json: route.request().url().endsWith("/tracks") ? { tracks: await service.listTracks("u") } : await service.getTrack("u", course.track.id),
        headers: { "access-control-allow-origin": route.request().headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": "content-type,authorization" },
      })
    );
    await page.route(/\/api\/learn\//, (route) => (down ? route.abort("internetdisconnected") : route.fallback()));

    await page.goto(path);
    const said = page.getByRole("alert").filter({ hasText: failed });
    await expect(said).toBeVisible();
    await context.setOffline(true);
    await expect(said).toBeVisible();
    down = false;
    await context.setOffline(false);
    await expect(page.getByRole("heading", { level: 1, name: arrived })).toBeVisible();
    await expect(said).toHaveCount(0);
  });
}

test("the course opens by itself when its request fails just after the connection returned", async ({ page, context }) => {
  await stub(page);
  let fail = () => {};
  let back = false;
  const failed = new Promise<void>((go) => (fail = () => ((back = true), go())));
  let asked = 0;
  await page.route(/\/api\/learn\/tracks/, async (route) => {
    asked++;
    if (!back) {
      await failed;
      return route.abort("internetdisconnected");
    }
    return route.fulfill({
      json: route.request().url().endsWith("/tracks") ? { tracks: await service.listTracks("u") } : await service.getTrack("u", course.track.id),
      headers: { "access-control-allow-origin": route.request().headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": "content-type,authorization" },
    });
  });
  await page.goto(`/tracks/${course.track.id}`);
  await expect.poll(() => asked).toBeGreaterThan(0);
  await context.setOffline(true);
  await context.setOffline(false);
  fail();
  await expect(page.getByRole("heading", { level: 1, name: course.track.title })).toBeVisible();
});
