import { expect, test, type Page } from "@playwright/test";
import { lessons, stub, url } from "./stub-api";

/**
 * The gate where the learner wires the circuit and Power commits it. Real touches, because a wire is drawn
 * over a board the browser would rather scroll or zoom. No published lesson asks for a build yet, so the
 * lessons are served here with such a target.
 */
test.use({ hasTouch: true, isMobile: true });

const SHOTS = process.env.CIRCUIT_SHOTS;
const byMode = (mode: number) => lessons.find((m) => m.interactive === "breadboard" && m.spec.stage2Exploration.fixed?.mode === mode)!;

type Attempt = { correct: boolean; number: number };

/** Opens a lesson at a gate that asks for a build; answers with the attempts the page sends. */
async function openGate(page: Page, mode: number, prompt: string): Promise<Attempt[]> {
  const lesson = byMode(mode);
  const { stage3Prediction: s3 } = lesson.spec;
  const asked = {
    ...lesson,
    spec: {
      ...lesson.spec,
      stage3Prediction: {
        ...s3,
        challengePrompt: prompt,
        target: { build: 2, lit: 1 },
        adaptiveFeedback: { ...s3.adaptiveFeedback, byKind: { ...s3.adaptiveFeedback.byKind, row: "Rows are not joined. Use the leg's column.", gap: "The centre gap keeps the two halves apart.", burnt: "Too much current burnt the LED." } },
      },
    },
  };
  await stub(page);
  const progress = { userId: "u", stage: 3, predictionAttempts: 0, predictionCorrect: 0, completedAt: null, easeFactor: 2.5, interval: 0, repetitions: 0, nextReviewAt: null, lastReviewedAt: null };
  // Added after the stub's own routes, so it answers first.
  await page.route(new RegExp(`/api/learn/modules/${lesson.id}$`), (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          json: { module: { ...asked, progressStatus: "in_progress", progress } },
          headers: { "access-control-allow-origin": route.request().headers().origin ?? "*", "access-control-allow-credentials": "true" },
        })
      : route.fallback(),
  );
  const attempts: Attempt[] = [];
  page.on("request", (r) => {
    if (r.method() !== "POST" || !r.url().endsWith("/progress")) return;
    const attempt = (r.postDataJSON() as { predictionAttempt?: Attempt }).predictionAttempt;
    if (attempt) attempts.push(attempt);
  });
  await page.goto(url(lesson));
  await expect(page.getByRole("heading", { name: prompt })).toBeVisible();
  await expect(page.locator("[data-workbench]")).toBeVisible();
  return attempts;
}

/** Where a hole or a battery terminal is on the screen (positions of `breadboard/geometry.ts`, 20 units a hole). */
async function spot(page: Page, hole: string, rails = false) {
  const row = "abcdefghij".indexOf(hole[0]!);
  const at =
    hole === "+" ? { x: 64, y: 36 } : hole === "-" ? { x: 64, y: 84 } : { x: 96 + (Number(hole.slice(1)) - 1) * 20, y: 24 + ((rails ? 3 : 0) + row + (row > 4 ? 1 : 0)) * 20 };
  return page.locator("[data-workbench] .bb-board > g").evaluate((g, p) => {
    const m = (g as SVGGElement).getScreenCTM()!;
    return { x: p.x * m.a + m.e, y: p.y * m.d + m.f };
  }, at);
}

type Point = { x: number; y: number };
async function drag(page: Page, from: Point, to: Point, lift = true) {
  const client = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: Point[]) => client.send("Input.dispatchTouchEvent", { type, touchPoints });
  await send("touchStart", [from]);
  for (let i = 1; i <= 8; i++) await send("touchMove", [{ x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 }]);
  if (lift) await send("touchEnd", []);
  await client.detach();
}
const tap = async (page: Page, hole: string, off: Point = { x: 0, y: 0 }) => {
  const p = await spot(page, hole);
  await page.touchscreen.tap(p.x + off.x, p.y + off.y);
};

/** The main button ignores presses for 400 ms after its action changes (`useTapGuard`). */
async function tapMain(page: Page, name: string) {
  const button = page.getByRole("button", { name, exact: true });
  await expect(button).toBeEnabled();
  await page.waitForTimeout(500);
  await button.tap();
}

const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SHOTS}/${name}-${theme}.png` });
  }
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
};
const parts = (page: Page) => page.locator("[data-workbench] p.sr-only", { hasText: /^LED, long leg/ });

test("a loop is wired by touch, powered, mended where it went wrong, and powered again", async ({ page }) => {
  const attempts = await openGate(page, 0, "Wire the loop, then press Power.");
  const power = page.getByRole("button", { name: "Power", exact: true });
  await expect(power).toBeDisabled();
  await expect(power).toBeInViewport({ ratio: 1 });
  await shot(page, "1-bare");

  // Dragged from terminal to hole, then tapped end by end.
  await drag(page, await spot(page, "+"), await spot(page, "c3"));
  await expect(parts(page)).toContainText("wire from battery + to c3");
  await tap(page, "-");
  await shot(page, "2-wire-in-hand");
  await tap(page, "a6");
  await expect(parts(page)).toContainText("wire from battery − to a6");
  await expect(page.locator("[data-fault]")).toHaveCount(0);

  await tapMain(page, "Power");
  await expect(page.getByRole("heading", { name: "Rows are not joined. Use the leg's column." })).toBeVisible();
  await expect(page.locator('[data-fault="row"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Power again" })).toBeDisabled();
  await shot(page, "3-row");

  // The end is taken from beside it, a fingertip away, and carried to the right column.
  const end = await spot(page, "a6");
  await drag(page, { x: end.x + 6, y: end.y - 14 }, await spot(page, "d4"));
  await expect(parts(page)).toContainText("wire from battery − to d4");
  await expect(page.locator("[data-fault]")).toHaveCount(0);
  await tapMain(page, "Power");
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
  await expect(page.getByText("LED lit").first()).toBeAttached();
  await shot(page, "4-lit");
  expect(attempts).toEqual([{ correct: false, number: 1 }, { correct: true, number: 2 }]);

  await tapMain(page, "Continue");
  await expect(page.getByRole("heading", { name: byMode(0).spec.stage4Formalization.caption })).toBeVisible();
  await shot(page, "5-formula");
});

test("a loop is wired and powered with the keyboard alone", async ({ page }) => {
  const attempts = await openGate(page, 0, "Wire the loop, then press Power.");
  const board = page.getByRole("application");
  const press = async (...keys: string[]) => {
    for (const key of keys) await page.keyboard.press(key);
  };
  for (let i = 0; i < 12 && !(await board.evaluate((b) => b === document.activeElement)); i++) await press("Tab");
  await expect(board).toBeFocused();
  await press("Home", "ArrowLeft", "ArrowUp", "Enter", "ArrowRight", "ArrowRight", "ArrowRight", "Enter");
  await expect(parts(page)).toContainText("wire from battery + to b3");
  await press("Home", "ArrowLeft", "ArrowDown", "Enter");
  await shot(page, "6-keyboard");
  await press("ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "Enter");
  await expect(parts(page)).toContainText("wire from battery − to d4");
  const power = page.getByRole("button", { name: "Power", exact: true });
  for (let i = 0; i < 8 && !(await power.evaluate((b) => b === document.activeElement)); i++) await press("Tab");
  await expect(power).toBeFocused();
  await page.waitForTimeout(500);
  await press("Enter");
  await expect(page.getByRole("button", { name: "Continue" })).toBeFocused();
  expect(attempts).toEqual([{ correct: true, number: 1 }]);
});

test("a wire burns the LED, the bin takes it away, and a resistor saves the LED", async ({ page }) => {
  const attempts = await openGate(page, 4, "Close the loop without burning the LED.");
  await shot(page, "7-protect-bare");
  await page.getByRole("button", { name: "Wire" }).tap();
  await drag(page, await spot(page, "c2", true), await spot(page, "c5", true));
  // Straight after a drag, a press still counts: the bench must not leave the browser flinging.
  await tapMain(page, "Power");
  await expect(page.locator('[data-fault="burnt"]')).toBeVisible();
  await shot(page, "8-burnt");

  const end = await spot(page, "c5", true);
  await page.touchscreen.tap(end.x, end.y);
  await page.getByRole("button", { name: "Remove" }).tap();
  await expect(page.locator("[data-fault]")).toHaveCount(0);
  await page.getByRole("button", { name: "Wire" }).tap();
  // A tap puts the resistor on the board; a second tap says where.
  await page.getByRole("button", { name: "Resistor" }).tap();
  await expect(page.locator("[data-chosen]")).toBeVisible();
  await shot(page, "9-resistor-in-hand");
  const place = await spot(page, "c2", true);
  await page.touchscreen.tap(place.x, place.y);
  await expect(parts(page)).toContainText("from c2 to c5");
  await tapMain(page, "Power");
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
  await shot(page, "10-saved");
  expect(attempts).toEqual([{ correct: false, number: 1 }, { correct: true, number: 2 }]);
});

for (const size of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
  test(`every control of the bench takes a finger, and all of it fits at ${size.width} x ${size.height}`, async ({ page }) => {
    await openGate(page, 4, "Close the loop without burning the LED.");
    await page.setViewportSize(size);
    await page.waitForTimeout(300);
    const boxes = await page.locator("[data-workbench] .bb-btn .bb-btn-face, [data-action] button").evaluateAll((els) =>
      els.map((e) => {
        const { width, height, bottom } = e.getBoundingClientRect();
        return { name: e.closest("[aria-label]")?.getAttribute("aria-label") ?? e.textContent, width, height, bottom };
      }),
    );
    expect(boxes.length).toBeGreaterThanOrEqual(6);
    for (const { name, width, height, bottom } of boxes) {
      expect(Math.min(width, height), `${name} is a finger wide`).toBeGreaterThanOrEqual(44);
      expect(bottom, `${name} is on the screen`).toBeLessThanOrEqual(size.height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(size.height);
  });
}
