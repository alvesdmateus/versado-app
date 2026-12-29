import { expect, test } from "@playwright/test";
import { lessons, stub, url } from "./stub-api";

/** The app's own motion setting must do what the device's does. Only a browser runs the styles behind it. */
const point = lessons.find((m) => m.interactive === "plane-point")!;
const KEY = "versado:motion";

/** Everything still moving, by class. A colour that fades is not movement: it also fades under the device's setting. */
const moving = () =>
  document
    .getAnimations()
    .filter((a) => !(a instanceof CSSTransition && /color|fill|stroke$/.test(a.transitionProperty)))
    .map((a) => ((a.effect as KeyframeEffect).target as Element | null)?.getAttribute("class") ?? "?");

test("the switch in Profile stops movement at once and stays on after a reload", async ({ page }) => {
  await stub(page, {}, 2);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/profile");
  const still = page.getByRole("switch", { name: "Reduce motion" });
  await expect(still).toHaveAttribute("aria-checked", "false");
  await still.click();
  await expect(still).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "still");

  // Before any of the app has loaded, built or from the dev server: the page's own first script reads it.
  await page.route(/\/assets\/.*\.js$|\/src\/main\.tsx/, (route) => route.abort());
  await page.reload({ waitUntil: "commit" });
  await expect(page.locator("#splash")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "still");
  expect(await page.evaluate(moving)).toEqual([]);
});

for (const chosen of [false, true]) {
  test(`a lesson with the setting ${chosen ? "on: still frames to step through, and shapes that arrive at once" : "off plays its opening and moves"}`, async ({ page }) => {
    await stub(page, {}, 1);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.addInitScript(([key, on]) => on && localStorage.setItem(key as string, "still"), [KEY, chosen] as const);
    // Never opened before, so the opening is new
    await page.route(/\/api\/learn\/modules\//, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ headers: { "access-control-allow-origin": route.request().headers().origin ?? "*", "access-control-allow-credentials": "true" }, json: { module: { ...point, progressStatus: "available", progress: null } } })
        : route.fallback()
    );
    await page.goto(url(point));
    const step = page.getByRole("button", { name: "Next step" });
    if (!chosen) {
      await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
      await expect(step).toHaveCount(0);
      return;
    }
    await expect(step).toBeVisible();
    // The guard against a second tap may ignore one, so step until the last frame, not a fixed number of times.
    await expect(async () => {
      if (await step.count()) await step.click({ timeout: 1000 });
      await expect(step).toHaveCount(0, { timeout: 500 });
    }).toPass({ timeout: 15_000 });
    const slider = page.getByRole("slider").first();
    const next = page.getByRole("button", { name: "Continue" });
    await expect(async () => {
      if (!(await slider.count())) await next.click({ timeout: 1000 });
      await expect(slider).toBeVisible({ timeout: 700 });
    }).toPass({ timeout: 15_000 });
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    expect(await page.evaluate(moving)).toEqual([]);
  });
}
