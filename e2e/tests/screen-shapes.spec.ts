import { expect, test, type Page } from "@playwright/test";
import { lessons, stub, url, type Lesson } from "./stub-api";

/**
 * Every published lesson and review check in the shapes a window can take besides an upright phone: a phone on
 * its side, an upright tablet, a laptop. The window is resized with the lesson open, as when a phone is turned
 * or a window is split, so this also shows that the layout follows the room there is and keeps the scene.
 */
const SHAPES = [
  { name: "old phone on its side", width: 640, height: 360, beside: true, smallest: 8 }, // the marks on a battery, in a board of four pictures
  { name: "phone on its side", width: 844, height: 390, beside: true, smallest: 9 },
  { name: "upright tablet", width: 768, height: 1024, beside: false, smallest: 9 },
  { name: "laptop", width: 1280, height: 800, beside: true, smallest: 9 },
];

/** `smallest`: the board text, in pixels, that still counts as readable. */
const measure = (page: Page, smallest: number) =>
  page.evaluate((smallest) => {
    const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    const board = box("[data-board]");
    const action = box("[data-action]");
    const tabBar = document.querySelector("nav.fixed.bottom-0:not(.inset-y-0)")?.querySelector("ul")!.getBoundingClientRect().height ?? 0;
    const answers = [...document.querySelectorAll("[role=radio], input[type=range], .gb-rail")].map((el) => el.getBoundingClientRect());
    const labels = [...document.querySelectorAll<SVGTextElement>("[data-board] svg[viewBox] text")]
      .filter((el) => !el.closest(".gb-rail") && el.getBoundingClientRect().width > 0)
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) * el.getScreenCTM()!.a < smallest);
    return {
      beside: action.left >= board.right,
      boardCut: Math.max(0, Math.round(board.bottom - (innerHeight - tabBar))),
      actionCut: Math.max(0, Math.round(action.bottom - (innerHeight - tabBar))),
      answersCut: answers.filter(
        (r) => r.bottom > innerHeight - tabBar + 1 || (r.right > action.left && r.left < action.right && r.bottom > action.top + 1 && r.top < action.bottom)
      ).length,
      sideways: document.documentElement.scrollWidth - innerWidth,
      tiny: labels.map((el) => el.textContent),
    };
  }, smallest);

async function everyShape(page: Page, lesson: Lesson) {
  await expect(page.getByRole("button", { name: "Check my prediction" })).toBeVisible();
  for (const { name, width, height, beside, smallest } of SHAPES) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => measure(page, smallest), { message: `${lesson.id}, ${name}` })
      .toEqual({ beside, boardCut: 0, actionCut: 0, answersCut: 0, sideways: 0, tiny: [] });
  }
}

test("every published prediction gate fits every shape", async ({ page }) => {
  test.setTimeout(400_000);
  await stub(page);
  for (const lesson of lessons) {
    await page.goto(url(lesson));
    await everyShape(page, lesson);
  }
});

test("every published review check fits every shape", async ({ page }) => {
  test.setTimeout(400_000);
  const due: { current?: Lesson } = {};
  await stub(page, due);
  for (const lesson of lessons) {
    due.current = lesson;
    await page.goto("/review");
    await everyShape(page, lesson);
  }
});

test("turning the phone keeps the picked answer, and the button's place on a large screen", async ({ page }) => {
  await stub(page, {}, 2);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url(lessons.find((m) => m.id === "math-binomial-square-01")!));
  await expect(page.getByRole("slider").first()).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  const top = () => page.evaluate(() => Math.round(document.querySelector("[data-action]")!.getBoundingClientRect().top));
  const board = () => page.evaluate(() => Math.round(document.querySelector("[data-board]")!.getBoundingClientRect().width));
  await expect.poll(board).toBeGreaterThan(480);
  const wide = await board();
  // One control first, then both.
  await page.getByRole("slider").first().press("ArrowRight");
  await page.waitForTimeout(500); // a press right after the button changes is ignored on purpose (useTapGuard)
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("slider")).toHaveCount(2);
  const exploring = await top();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: "Check my prediction" })).toBeVisible();
  expect(await top()).toBe(exploring);
  expect(await board()).toBe(wide);

  await page.getByRole("radio").nth(1).click();
  for (const size of [{ width: 844, height: 390 }, { width: 390, height: 844 }, { width: 640, height: 360 }]) {
    await page.setViewportSize(size);
    await expect(page.getByRole("radio").nth(1)).toBeChecked();
    await expect(page.getByRole("button", { name: "Check my prediction" })).toBeInViewport({ ratio: 1 });
  }
});

test("a flashcard is read, turned and rated without scrolling on a phone on its side", async ({ page }) => {
  await stub(page);
  const card = {
    progress: {
      id: "p", userId: "u", cardId: "one", deckId: "d1", status: "review", version: 1, lastReviewedAt: null,
      dueDate: "2026-01-01T00:00:00.000Z", easeFactor: 2.5, interval: 6, repetitions: 2,
    },
    flashcard: { id: "one", deckId: "d1", front: "What does a slope of zero look like?", back: "A flat line. ".repeat(40), tags: [] },
  };
  await page.route("**/api/study/decks/d1/due", (route) =>
    route.fulfill({
      json: [card],
      headers: { "access-control-allow-origin": route.request().headers().origin ?? "*", "access-control-allow-credentials": "true" },
    })
  );
  await page.addInitScript(() => localStorage.setItem("versado:study-onboard-seen", "true"));
  for (const size of [{ width: 640, height: 360 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(size);
    await page.goto("/study/d1");
    const scrolls = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    await expect(page.getByRole("button", { name: "Show answer" })).toBeInViewport({ ratio: 1 });
    expect(await scrolls()).toBeLessThanOrEqual(0);
    await page.waitForTimeout(500); // a press right after a new card is ignored on purpose (useTapGuard)
    await page.getByRole("button", { name: "Show answer" }).click();
    for (const rating of ["Again", "Hard", "Good", "Easy"]) {
      await expect(page.getByRole("button", { name: new RegExp(rating) })).toBeInViewport({ ratio: 1 });
    }
    expect(await scrolls()).toBeLessThanOrEqual(0);
  }
});
