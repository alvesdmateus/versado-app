import { expect, test, type Locator, type Page } from "@playwright/test";
import { lessons, stub, url } from "./stub-api";

/**
 * How a board answers a finger: the grip grows and settles, shapes keep up and stop exactly on their value,
 * and the band that changed thickens once. Only a browser runs these styles, so only a browser can check them.
 */
const point = lessons.find((m) => m.interactive === "plane-point")!;
const slope = lessons.find((m) => m.interactive === "slope-intercept")!;

async function open(page: Page, lesson = point, motion: "no-preference" | "reduce" = "no-preference") {
  await stub(page, {}, 2);
  await page.emulateMedia({ reducedMotion: motion });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url(lesson));
  await page.getByRole("slider").first().waitFor();
}

const scale = (grip: Locator) =>
  grip.evaluate((el) => {
    const t = getComputedStyle(el).transform;
    return t === "none" ? 1 : new DOMMatrix(t).a;
  });

async function middle(target: Locator) {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Every value a CSS property takes from now until `ms` later, one per frame. */
const sample = (page: Page, selector: string, property: string, ms: number) =>
  page.evaluateHandle(
    ({ selector, property, ms }) => {
      const seen: number[] = [];
      const done = new Promise<number[]>((resolve) => {
        const start = performance.now();
        const frame = () => {
          const el = document.querySelector(selector);
          if (el) seen.push(parseFloat(getComputedStyle(el).getPropertyValue(property)));
          if (performance.now() - start < ms) requestAnimationFrame(frame);
          else resolve(seen);
        };
        frame();
      });
      return { done };
    },
    { selector, property, ms }
  );

test("a held grip grows to 125%, settles on release, and a new press takes over at once", async ({ page }) => {
  await open(page);
  const grip = page.locator(".gb-rail-thumb").first();
  const at = await middle(grip);

  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await expect.poll(() => scale(grip)).toBeCloseTo(1.25, 3);

  // Let go and press again before it has settled: it must end held, not finish the old settle.
  await page.mouse.up();
  await page.mouse.down();
  await page.waitForTimeout(400);
  expect(await scale(grip)).toBeCloseTo(1.25, 3);

  await page.mouse.up();
  await page.waitForTimeout(400);
  expect(await scale(grip)).toBe(1);
});

test("keyboard focus grows the grip too, and leaving it lets go", async ({ page }) => {
  await open(page);
  const rail = page.getByRole("slider").first();
  const grip = page.locator(".gb-rail-thumb").first();
  await page.keyboard.press("Tab");
  await rail.focus();
  await expect.poll(() => scale(grip)).toBeCloseTo(1.25, 3);
  await rail.evaluate((el) => (el as unknown as HTMLElement).blur());
  await expect.poll(() => scale(grip)).toBe(1);
});

test("a shape stops on its exact value without passing it, also at the ends", async ({ page }) => {
  await open(page);
  const rail = page.getByRole("slider").first();
  const dot = 'circle.gb-snap[r="7.5"]';
  await page.keyboard.press("Tab");
  await rail.focus();
  for (const [key, bound] of [["End", "aria-valuemax"], ["Home", "aria-valuemin"]] as const) {
    const before = await page.locator(dot).evaluate((el) => parseFloat(getComputedStyle(el).cx));
    const run = await sample(page, dot, "cx", 500);
    await page.keyboard.press(key);
    const seen = await run.evaluate((r) => r.done);
    const goal = Number(await page.locator(dot).getAttribute("cx"));
    expect(await rail.getAttribute("aria-valuenow")).toBe(await rail.getAttribute(bound));
    expect(seen.at(-1)).toBeCloseTo(goal, 2);
    const [low, high] = [Math.min(before, goal), Math.max(before, goal)];
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(low - 0.01);
    expect(Math.max(...seen)).toBeLessThanOrEqual(high + 0.01);
  }
});

test("while a control is held, shapes follow with no delay", async ({ page }) => {
  await open(page);
  const grip = page.locator(".gb-rail-thumb").first();
  const dot = page.locator('circle.gb-snap[r="7.5"]');
  const at = await middle(grip);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 60, at.y);
  const { drawn, goal } = await dot.evaluate((el) => ({ drawn: parseFloat(getComputedStyle(el).cx), goal: Number(el.getAttribute("cx")) }));
  expect(drawn).toBeCloseTo(goal, 3);
  await page.mouse.up();
});

const STEP = '.gb-pulse line[stroke*="emerald"]';
for (const motion of ["no-preference", "reduce"] as const) {
  test(`the changed band ${motion === "reduce" ? "stays still under reduced motion" : "thickens once by 3px and comes back"}`, async ({ page }) => {
    await open(page, slope, motion);
    const own = Number(await page.locator(STEP).getAttribute("stroke-width"));
    await page.getByRole("slider").first().focus();
    await page.waitForTimeout(400);
    const run = await sample(page, STEP, "stroke-width", 700);
    await page.keyboard.press("ArrowRight");
    const seen = await run.evaluate((r) => r.done);
    const peak = Math.max(...seen);
    if (motion === "reduce") expect(peak).toBe(own);
    else {
      expect(peak).toBeGreaterThan(own + 1.5);
      expect(peak).toBeLessThanOrEqual(own + 3.01);
    }
    expect(seen.at(-1)).toBeCloseTo(own, 3);
  });
}
