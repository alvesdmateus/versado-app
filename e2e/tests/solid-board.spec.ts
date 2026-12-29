import { expect, test, type Page } from "@playwright/test";
import { SOLID_SPEC } from "../../apps/web/src/components/learning/interactives/solid/sample";
import { lessons, stub } from "./stub-api";

/**
 * The box of cubes (VI 5.1), in the lesson player. No course has a lesson with it yet, so the API stub serves the
 * reference box as one. Real touches, because a finger on the solid turns it while the page would rather scroll.
 */
test.use({ hasTouch: true, isMobile: true });

const LESSON = { ...lessons[0]!, id: "solid-sample", title: "Cubes in a box", interactive: "solid-board", spec: SOLID_SPEC };
const progress = {
  userId: "u", predictionAttempts: 0, predictionCorrect: 0, completedAt: null,
  easeFactor: 2.5, interval: 0, repetitions: 0, nextReviewAt: null, lastReviewedAt: null,
};

async function open(page: Page, stage: 1 | 2 | 3, { width = 390, height = 844, dark = false } = {}) {
  await stub(page);
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: dark ? "dark" : "light" });
  await page.route("**/api/learn/modules/solid-sample", (route) =>
    route.fulfill({
      headers: { "access-control-allow-origin": route.request().headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": "content-type,authorization" },
      json: { module: { ...LESSON, progressStatus: "in_progress", progress: { ...progress, stage } } },
    })
  );
  await page.goto(`/tracks/${LESSON.trackId}/chapters/${LESSON.chapterId}/lessons/solid-sample`);
  await expect(page.locator("[data-board] [data-solid]")).toBeVisible();
}

const orbit = (page: Page) => page.getByRole("slider", { name: "Turn the box" });
const said = (page: Page) => page.locator("[data-board] p.sr-only");
const label = (page: Page, text: string) => page.locator("[data-board] svg text", { hasText: text });
const shape = (page: Page) => page.locator("[data-turn]").getAttribute("d");

/** Every measure is whole on the board, and no two of them touch. */
async function expectLabelsClear(page: Page) {
  const problems = await page.evaluate(() => {
    const board = document.querySelector("[data-board] svg")!.getBoundingClientRect();
    const boxes = [...document.querySelectorAll("[data-board] svg text")].map((t) => ({ text: t.textContent, box: t.getBoundingClientRect() }));
    const out = boxes.filter(({ box: b }) => b.left < board.left || b.right > board.right || b.top < board.top || b.bottom > board.bottom);
    const touching = boxes.filter(({ box: a }, i) =>
      boxes.some(({ box: b }, j) => j > i && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
    );
    return [...out, ...touching].map((x) => x.text);
  });
  expect(problems).toEqual([]);
}

async function pull(page: Page, dx: number, dy = 0) {
  const box = (await page.locator("[data-turn]").boundingBox())!;
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const client = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { x: number; y: number }[]) =>
    client.send("Input.dispatchTouchEvent", { type, touchPoints });
  await send("touchStart", [from]);
  for (let i = 1; i <= 8; i++) await send("touchMove", [{ x: from.x + (dx * i) / 8, y: from.y + (dy * i) / 8 }]);
  await send("touchEnd", []);
  await client.detach();
}

test("taps go above, back to the corner, turn, and reset", async ({ page }) => {
  await open(page, 2);
  const start = await shape(page);
  await expect(said(page).filter({ hasText: "3 layers, each 3 by 2 cubes" })).toHaveCount(1);
  await expect(page.locator("[data-layer-lines]")).toHaveAttribute("data-layer-lines", "2");

  await page.getByText("Top", { exact: true }).tap();
  await expect(said(page).filter({ hasText: "3 by 2 squares. The height is hidden." })).toHaveCount(1);
  await expect(label(page, "3")).toHaveCount(1); // Width stays, height goes: from above it has no edge.
  await expect(orbit(page)).toBeDisabled();

  await page.getByText("Angled", { exact: true }).tap();
  expect(await shape(page)).toBe(start);
  await page.getByRole("button", { name: "Turn left" }).tap();
  await expect(orbit(page)).toHaveValue("46");
  expect(await shape(page)).not.toBe(start);
  await page.getByRole("button", { name: "Reset" }).tap();
  await expect(orbit(page)).toHaveValue("35");
  expect(await shape(page)).toBe(start);
});

test("the keyboard does all of it", async ({ page }) => {
  await open(page, 2);
  const angled = page.getByRole("radio", { name: "Angled" });
  await angled.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: "Top" })).toBeChecked();
  await page.keyboard.press("ArrowRight");
  await expect(angled).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Reset" })).toBeFocused();
  await orbit(page).focus();
  // The track runs right to left: the right arrow moves thumb and front corner right, to a smaller orbit.
  await page.keyboard.press("ArrowRight");
  await expect(orbit(page)).toHaveValue("34");
  await page.keyboard.press("Home");
  await expect(orbit(page)).toHaveValue("12");
  await page.keyboard.press("End");
  await expect(orbit(page)).toHaveValue("78");
  await page.getByRole("button", { name: "Reset" }).focus();
  await page.keyboard.press("Enter");
  await expect(orbit(page)).toHaveValue("35");
});

test("a finger on the solid turns it, stops at the limits, and leaves the page where it was", async ({ page }) => {
  await open(page, 2);
  await pull(page, 30, 40);
  const turned = Number(await orbit(page).inputValue());
  expect(turned).toBeLessThan(35);
  await pull(page, 300);
  await expect(orbit(page)).toHaveValue("12");
  await pull(page, -380);
  await expect(orbit(page)).toHaveValue("78");
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("the view never moves by itself", async ({ page }) => {
  await open(page, 2);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const start = await shape(page);
  await page.waitForTimeout(1500);
  expect(await shape(page)).toBe(start);
  // With motion on, the turn settles exactly on its new place.
  await page.getByRole("button", { name: "Turn left" }).tap();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Reset" }).tap();
  await expect.poll(() => shape(page)).toBe(start);
});

for (const width of [320, 390])
  for (const dark of [false, true])
    test(`the measures can be read at both limits, ${width} px, ${dark ? "dark" : "light"}`, async ({ page }) => {
      await open(page, 2, { width, dark });
      const shot = async (name: string) => {
        await expectLabelsClear(page);
        if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${width}-${dark ? "dark" : "light"}-${name}.png` });
      };
      await shot("angled");
      await orbit(page).press("Home");
      await shot("orbit-12");
      await orbit(page).press("End");
      await shot("orbit-78");
      await page.getByText("Top", { exact: true }).tap();
      await shot("top");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });

test("a prediction keeps its answer: not drawn, not said, not changed by looking", async ({ page }) => {
  await open(page, 3, { width: 360, height: 640 });
  const check = page.getByRole("button", { name: "Check" });
  await expect(check).toBeInViewport({ ratio: 1 });
  const board = () => page.locator("[data-board]").evaluate((el) => `${el.textContent} ${[...el.querySelectorAll("[aria-label]")].filter((e) => e.tagName !== "svg").map((e) => e.getAttribute("aria-label")).join(" ")}`);
  for (const view of ["Top", "Angled"]) {
    await page.getByText(view, { exact: true }).tap();
    expect(await board()).not.toContain("18");
  }
  await page.getByRole("radio", { name: "6", exact: true }).tap();
  await page.getByText("Top", { exact: true }).tap();
  await page.getByRole("button", { name: "Reset" }).tap();
  await expect(page.getByRole("radio", { name: "6", exact: true })).toBeChecked();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/gate-360.png` });

  await page.waitForTimeout(500);
  await check.tap();
  await expect(page.locator("[data-missed='2']")).toBeVisible();
  await expect(label(page, "12 missing")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/miss-360.png` });

  await page.getByRole("radio", { name: "18", exact: true }).tap();
  await page.waitForTimeout(500);
  await check.tap();
  await expect(label(page, "6 + 6 + 6 = 18")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/right-360.png` });
});

test("until the turning view arrives, one still picture carries the measures", async ({ page }) => {
  let blocked = true;
  await page.route(/SolidBoard/, (route) => (blocked ? route.abort() : route.continue()));
  await stub(page);
  const opened = open(page, 3).catch(() => {});
  const still = page.locator("[data-board] [data-solid-still]");
  await expect(still).toBeVisible();
  for (const text of ["3", "2"]) await expect(label(page, text).first()).toBeVisible();
  await expect(page.getByRole("radio", { name: "18", exact: true })).toBeEnabled();
  await expect(page.getByText("The view you can turn did not load.")).toBeVisible({ timeout: 10_000 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/still-390.png` });
  blocked = false;
  await opened;
});
