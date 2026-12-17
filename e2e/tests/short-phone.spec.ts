import { expect, test, type Page } from "@playwright/test";
import { loadLearningContent } from "../../apps/api/src/content";

/**
 * Every published lesson and review check keeps its whole scene (prompt, board, answers, Check) on a
 * 360 x 640 phone. The API is stubbed with the real content, so each lesson opens straight at its gate.
 * The web font is blocked: the wider system font is the harder case (a learner whose font did not load),
 * and the result no longer depends on whether the font arrived before the measurement.
 */
const PHONE = { width: 360, height: 640 };
const lessons = loadLearningContent().flatMap((course) => {
  const open = new Set(course.chapters.filter((c) => c.status === "published").map((c) => c.id));
  return course.modules.filter((m) => m.status === "published" && open.has(m.chapterId));
});
type Lesson = (typeof lessons)[number];
const url = (m: Lesson) => `/tracks/${m.trackId}/chapters/${m.chapterId}/lessons/${m.id}`;

const progress = {
  userId: "u", stage: 3, predictionAttempts: 0, predictionCorrect: 0, completedAt: null,
  easeFactor: 2.5, interval: 0, repetitions: 0, nextReviewAt: null, lastReviewedAt: null,
};

/** Signed in, every lesson at its prediction gate; `due` picks the one check the review tab shows. */
async function stub(page: Page, due: { current?: Lesson } = {}) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize(PHONE);
  await page.route(/\.woff2(\?|$)/, (route) => route.abort());
  const reply = (path: string) => {
    if (path === "/auth/refresh") return { accessToken: "stub" };
    if (path === "/auth/me") return { id: "u", email: "u@example.com", displayName: "U", tier: "free", emailVerified: true, preferences: {} };
    if (path === "/api/learn/reviews/due") return { reviews: due.current ? [{ module: due.current, progress }] : [], nextReviewAt: null };
    const id = path.match(/^\/api\/learn\/modules\/([^/]+)$/)?.[1];
    if (id) return { module: { ...lessons.find((m) => m.id === id), progressStatus: "in_progress", progress } };
    return { onboardingCompleted: true, activeLearningTrackId: "mathematics", progress };
  };
  await page.route(/\/(api|auth)\/[^.]*$/, (route) => {
    const request = route.request();
    if (request.resourceType() === "document") return route.continue();
    const headers = {
      "access-control-allow-origin": request.headers().origin ?? "*",
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "content-type,authorization",
      "access-control-allow-methods": "*",
    };
    return route.fulfill({ status: 200, headers, json: reply(new URL(request.url()).pathname) });
  });
}

/** Where the scene ends, against where its sticky action has to sit; and any answer behind the action. */
const measure = (page: Page, action: string) =>
  page.evaluate((selector) => {
    const bar = document.querySelector(selector)!;
    const limit = innerHeight - (parseFloat(getComputedStyle(bar).bottom) || 0);
    const top = bar.getBoundingClientRect().top;
    const answers = [...document.querySelectorAll("[role=radio], input[type=range], .gb-rail")];
    return {
      below: Math.max(0, Math.round(bar.parentElement!.getBoundingClientRect().bottom + scrollY - limit)),
      sideways: document.documentElement.scrollWidth - innerWidth,
      hidden: answers.filter((el) => el.getBoundingClientRect().bottom > top + 1).length,
      // Asked for and refused: the scene really is drawn in the system font.
      figtree: [...document.fonts].find((f) => /Figtree/.test(f.family) && f.status !== "unloaded")?.status,
    };
  }, action);

/** Board labels printed too small to read. A rail's name may stay smaller where the board's edge would cut it. */
const tinyLabels = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<SVGTextElement>("svg[viewBox] text")]
      .filter((el) => !el.closest(".gb-rail") && el.getBoundingClientRect().width > 0)
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) * el.getScreenCTM()!.a < 9)
      .map((el) => el.textContent)
  );

const FITS = { below: 0, sideways: 0, hidden: 0, figtree: "error" };

test("every published prediction gate fits a short phone", async ({ page }) => {
  test.setTimeout(300_000);
  await stub(page);
  for (const lesson of lessons) {
    await page.goto(url(lesson));
    await expect(page.getByRole("button", { name: "Check my prediction" })).toBeVisible();
    await expect.poll(() => measure(page, "footer"), { message: lesson.id }).toEqual(FITS);
    await expect.poll(() => tinyLabels(page), { message: `${lesson.id}: board text under 9 px` }).toEqual([]);
  }
});

test("every published review check fits a short phone", async ({ page }) => {
  test.setTimeout(300_000);
  const due: { current?: Lesson } = {};
  await stub(page, due);
  for (const lesson of lessons) {
    due.current = lesson;
    await page.goto("/review");
    await expect(page.getByRole("button", { name: "Check my prediction" })).toBeVisible();
    await expect.poll(() => measure(page, "section > .sticky"), { message: lesson.id }).toEqual(FITS);
  }
});

test("with enlarged text Check stays on screen and every answer scrolls clear of it", async ({ page }) => {
  await stub(page);
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => (document.documentElement.style.fontSize = "200%")));
  await page.goto(url(lessons.find((m) => m.id === "math-binomial-square-01")!));
  const check = page.getByRole("button", { name: "Check my prediction" });
  await expect(check).toBeInViewport({ ratio: 1 });
  // A long word must not push the button out of its row: how far it would stick out depends on the
  // font, up to past the screen's edge, but it never may.
  for (const size of ["100%", "130%", "150%", "175%", "200%"]) {
    await page.evaluate((value) => (document.documentElement.style.fontSize = value), size);
    const out = await check.evaluate((button) => button.getBoundingClientRect().right - button.parentElement!.getBoundingClientRect().right);
    expect(out, `past its row at ${size}`).toBeLessThan(0.5);
    await expect(check).toBeInViewport({ ratio: 1 });
    // The stage's name stays clear of the sound button beside it.
    const gap = await page.evaluate(
      () => document.querySelector("header button:last-child")!.getBoundingClientRect().left - document.querySelector("header ol + span")!.getBoundingClientRect().right
    );
    expect(gap, `stage name at ${size}`).toBeGreaterThanOrEqual(0);
  }
  await page.getByRole("radio").first().focus();
  for (let i = 0; i < 4; i++) {
    const clear = await page.evaluate(
      () => document.activeElement!.getBoundingClientRect().bottom <= document.querySelector("footer")!.getBoundingClientRect().top + 1
    );
    expect(clear).toBe(true);
    await page.keyboard.press("ArrowRight");
    await page.locator('[role="radio"][aria-checked="true"]').focus();
  }
  await expect(check).toBeEnabled();
});
