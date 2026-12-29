import { expect, test, type Page } from "@playwright/test";
import { serve, SQUARE } from "./learn-server";
import { url } from "./stub-api";

/** A lesson opens out of its picture in the chapter, and Back folds it away again. */
const chapter = url(SQUARE).split("/lessons/")[0]!;
const start = (page: Page) => page.getByRole("button", { name: /^(Start|Continue)$/ });
const board = (page: Page) => page.locator("[data-board]");
const row = (page: Page) => page.getByRole("button", { name: new RegExp(`^${SQUARE.title}`) });

/** Notes every transition the page starts, what moves in it, and every loading screen. */
async function watch(page: Page) {
  await page.addInitScript(() => {
    const seen = { transitions: [] as { name: string; ms: number; from: number; to: number }[], loading: 0 };
    Object.assign(window, { seen });
    const native = document.startViewTransition?.bind(document);
    if (native)
      document.startViewTransition = ((update: () => Promise<void>) => {
        const transition = native(update);
        const width = (frame?: Keyframe) => parseFloat(String(frame?.width ?? 0));
        transition.ready.then(
          () => {
            for (const animation of document.getAnimations()) {
              const effect = animation.effect as KeyframeEffect;
              if (!effect.pseudoElement?.startsWith("::view-transition-group")) continue;
              const frames = effect.getKeyframes();
              const end = parseFloat(getComputedStyle(document.documentElement, effect.pseudoElement).width);
              seen.transitions.push({ name: effect.pseudoElement, ms: Number(effect.getTiming().duration), from: width(frames[0]), to: end });
            }
          },
          () => {}
        );
        return transition;
      }) as typeof document.startViewTransition;
    new MutationObserver(() => {
      if (document.querySelector('[role="status"] .animate-spin')) seen.loading++;
    }).observe(document, { childList: true, subtree: true });
  });
}
type Seen = { transitions: { name: string; ms: number; from: number; to: number }[]; loading: number };
const seen = (page: Page) => page.evaluate(() => (window as unknown as { seen: Seen }).seen);
const forget = (page: Page) => page.evaluate(() => Object.assign((window as unknown as { seen: Seen }).seen, { transitions: [], loading: 0 }));
const settled = (page: Page) =>
  expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => (a.effect as KeyframeEffect).pseudoElement?.startsWith("::view")).length)).toBe(0);

async function openChapter(page: Page, motion: "no-preference" | "reduce") {
  await watch(page);
  await serve(page);
  await page.emulateMedia({ reducedMotion: motion });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(chapter);
  await start(page).waitFor();
  await page.waitForLoadState("networkidle"); // The lesson player has come down by now.
  await forget(page);
}

test("the picture grows into the board without a loading screen, and Back folds it away", async ({ page }) => {
  await openChapter(page, "no-preference");
  const asked: string[] = [];
  page.on("request", (r) => /\/modules\/[^/]+$/.test(r.url()) && asked.push(r.url()));

  await start(page).click();
  await expect(board(page)).toBeVisible();
  await settled(page);
  let was = await seen(page);
  expect(was.loading).toBe(0);
  expect(was.transitions).toHaveLength(1);
  expect(was.transitions[0]).toMatchObject({ name: "::view-transition-group(lesson-board)", ms: 280 });
  expect(asked).toEqual([]);

  await forget(page);
  await page.getByRole("button", { name: "Close lesson" }).click();
  await expect(row(page)).toBeFocused();
  await settled(page);
  was = await seen(page);
  expect(was.loading).toBe(0);
  expect(was.transitions.map((t) => t.name)).toEqual(["::view-transition-group(lesson-board)"]);
  expect(new URL(page.url()).pathname).toBe(chapter);
});

test("Back in the middle of it ends on the chapter, once", async ({ page }) => {
  await openChapter(page, "no-preference");
  const entries = () => page.evaluate(() => (window as unknown as { navigation: { currentEntry: { index: number } } }).navigation.currentEntry.index);
  const before = await entries();
  await start(page).click({ noWaitAfter: true });
  await page.evaluate(() => new Promise((next) => setTimeout(next, 60)));
  await page.evaluate(() => history.back());
  await expect(row(page)).toBeFocused();
  await settled(page);
  await expect(page.locator(".gb-lesson-board")).toHaveCount(1);
  await expect(board(page)).toHaveCount(0);
  expect(await entries()).toBe(before);
  // Nothing invisible is left on top: the next tap works.
  await start(page).click();
  await expect(board(page)).toBeVisible();
});

test("without movement the lesson is simply there, and so is the chapter on Back", async ({ page }) => {
  await openChapter(page, "reduce");
  await start(page).click();
  await expect(board(page)).toBeVisible();
  await page.goBack();
  await expect(row(page)).toBeFocused();
  expect(await seen(page)).toEqual({ transitions: [], loading: 0 });
});

test("from the keyboard, and turned on its side in between", async ({ page }) => {
  await openChapter(page, "no-preference");
  await start(page).focus();
  await page.keyboard.press("Enter");
  await expect(board(page)).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Close lesson" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(row(page)).toBeFocused();
  await expect(row(page)).toBeInViewport();
  await settled(page);
});

test("a lesson opened by its address asks the server, and nothing moves", async ({ page }) => {
  await watch(page);
  await serve(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(url(SQUARE));
  await expect(board(page)).toBeVisible();
  expect((await seen(page)).transitions).toEqual([]);
  await page.getByRole("button", { name: "Close lesson" }).click();
  await expect(row(page)).toBeFocused();
  expect((await seen(page)).transitions).toEqual([]);
});
