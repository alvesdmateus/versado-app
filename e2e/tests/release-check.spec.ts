import { expect, test, type Page } from "@playwright/test";
import { course, DAY, serve, SQUARE } from "./learn-server";
import { faults } from "./screen-faults";
import { url } from "./stub-api";

/**
 * The identity guide's release checks on the pilot lesson (docs/release-check.md holds the results): the lesson
 * says everything without sound, movement, colour, dragging or Ori, in the longest languages on the smallest
 * phone, and its five release questions are answered on screen.
 */
const { stage2Exploration, stage3Prediction, stage4Formalization, retentionHooks } = SQUARE.spec;
const SMALL = { width: 320, height: 640 };
const chapterUrl = url(SQUARE).split("/lessons/")[0]!;
const prompt = (page: Page) => page.getByRole("heading", { level: 2 });
const answer = (page: Page, n: number) => page.getByRole("radio", { name: String(n), exact: true });
/** The one primary action, whatever it is called in this language. */
const next = (page: Page) => page.locator("[data-action] button:last-of-type");
/** Looked for among what shows: unseen copies of it keep the board's height the same in every stage. */
const FORMULA = /\(a \+ b\)² =/;

/** Everything by key, by someone who read the button first. */
async function press(page: Page) {
  await expect(next(page)).toBeEnabled();
  await page.waitForTimeout(500);
  await next(page).focus();
  await page.keyboard.press("Enter");
}
async function pick(page: Page, n: number) {
  await answer(page, n).focus();
  await page.keyboard.press("Space");
  await expect(answer(page, n)).toBeChecked();
}
async function open(page: Page, language = "en", preferences = {}) {
  await page.addInitScript((lng) => localStorage.setItem("i18nextLng", lng), language);
  const server = await serve(page); // Movement is off.
  await page.route(/\/sfx\//, (route) => route.abort()); // No sound ever arrives.
  await page.route(/\/api\/profile\/preferences$/, (route) =>
    route.fulfill({
      headers: { "access-control-allow-origin": route.request().headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": "content-type,authorization" },
      json: { onboardingCompleted: true, activeLearningTrackId: course.track.id, nativeLanguage: language, ...preferences },
    })
  );
  await page.setViewportSize(SMALL);
  return server;
}

for (const language of ["de", "fr", "pt", "es"]) {
  test(`${language}: by keyboard on a 320 px phone, without sound files, movement or Ori`, async ({ page }) => {
    const broken: string[] = [];
    page.on("pageerror", (err) => broken.push(err.message));
    await open(page, language, { oriCompanion: "hidden" });
    await page.goto(url(SQUARE));
    const fits = (scene: string) => expect.poll(() => faults(page, false), { message: scene }).toEqual([]);
    /** What a screen reader finds in the board. */
    const board = page.locator("[data-board]").getByRole("img").or(page.locator("[data-board]").getByRole("group")).first();

    await expect(prompt(page)).toHaveText(SQUARE.spec.stage1Anchoring.caption);
    // Each text is read in its own language: the app's in the learner's, the lesson's in English.
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    await expect(prompt(page)).toHaveAttribute("lang", "en");
    await expect(page.locator("svg.ori")).toHaveCount(0);
    await fits("watching");
    while (!(await page.getByRole("slider").count())) await press(page);

    await expect(prompt(page)).toHaveText(stage2Exploration.first!.prompt);
    await expect(board).toHaveAccessibleName(/6.*3.*36, 18, 18 .* 9/);
    await page.getByRole("slider").focus();
    await page.keyboard.press("ArrowUp");
    await expect(board).toHaveAccessibleName(/6.*4.*36, 24, 24 .* 16/); // The change, in words.
    await fits("exploring");
    await press(page);
    await press(page);

    await expect(prompt(page)).toHaveText(stage3Prediction.challengePrompt);
    await fits("predicting");
    await pick(page, 13);
    await press(page);
    await expect(prompt(page)).toHaveText(stage3Prediction.adaptiveFeedback.onCommonMisconception);
    await expect(prompt(page)).toHaveAttribute("aria-live", "polite");
    await expect(page.getByRole("paragraph").filter({ hasText: /13.*−12/ })).toHaveCount(1); // How far off, in words.
    await fits("a miss");
    await pick(page, 25);
    await press(page);
    await expect(prompt(page)).toHaveText(stage3Prediction.adaptiveFeedback.onSuccess);
    await expect(board).toHaveAccessibleName(/9, 6, 6 .* 4/);
    await press(page);
    await expect(prompt(page)).toHaveText(stage4Formalization.caption);
    await expect(page.getByRole("figure")).toContainText("2ab — ");
    await fits("the formula");
    expect(broken).toEqual([]);
  });
}

test("course: the next object is on the cover", async ({ page }) => {
  await open(page);
  await page.goto(`/tracks/${course.track.id}`);
  await expect(page.locator(`[data-thumbnail="${SQUARE.id}"]`)).toBeVisible();
});

test("chapter: what is finished and what opens next, without colour", async ({ page }) => {
  await open(page);
  await page.goto(chapterUrl);
  const rows = page.getByRole("listitem");
  await expect(rows.nth(0)).toContainText("Complete");
  await expect(rows.nth(1)).toContainText("Current");
  await expect(rows.nth(1).locator("[aria-current=step]")).toHaveCount(1);
  await expect(rows.nth(2)).toContainText("locked", { ignoreCase: true });
});

test("lesson: one variable to move, its effect in the same view", async ({ page }) => {
  const server = await open(page);
  await server.repos.progress.save({ userId: "u", moduleId: SQUARE.id, stage: 2, predictionAttempts: 0, predictionCorrect: 0, completedAt: null, easeFactor: 2.5, interval: 0, repetitions: 0, nextReviewAt: null, lastReviewedAt: null });
  await page.goto(url(SQUARE));
  await expect(page.getByRole("slider")).toHaveCount(1);
  await expect(page.getByRole("slider")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("[data-board]")).toBeInViewport({ ratio: 1 });
  await expect(prompt(page)).toBeInViewport({ ratio: 1 });
});

test("feedback: the board explains the mistake, and no formula is there yet", async ({ page }) => {
  const server = await open(page);
  await server.repos.progress.save({ userId: "u", moduleId: SQUARE.id, stage: 3, predictionAttempts: 0, predictionCorrect: 0, completedAt: null, easeFactor: 2.5, interval: 0, repetitions: 0, nextReviewAt: null, lastReviewedAt: null });
  await page.goto(url(SQUARE));
  await pick(page, 13);
  await press(page);
  await expect(page.locator("[data-board]").getByText("6 missing")).toHaveCount(2);
  await expect(page.getByText(FORMULA).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole("figure")).toHaveCount(0);
});

test("review: answered from memory, before any hint or solution", async ({ page }) => {
  const server = await open(page);
  await server.repos.progress.save({
    userId: "u", moduleId: SQUARE.id, stage: 4, predictionAttempts: 1, predictionCorrect: 1, completedAt: new Date(Date.now() - 2 * DAY),
    easeFactor: 2.5, interval: 1, repetitions: 1, nextReviewAt: new Date(Date.now() - DAY), lastReviewedAt: null,
  });
  await page.goto("/review");
  await expect(prompt(page)).toHaveText(retentionHooks.spacedReviewPrompt);
  const { a, b } = retentionHooks.reviewTarget as { a: number; b: number };
  const board = page.locator("svg[viewBox]").filter({ visible: true });
  for (const solution of [a * a, a * b, b * b, (a + b) ** 2].filter((n) => n !== a && n !== b)) await expect(board.getByText(String(solution), { exact: true })).toHaveCount(0);
  await expect(page.getByText(FORMULA).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole("figure")).toHaveCount(0);
  await expect(answer(page, (a + b) ** 2)).toBeVisible();
});
