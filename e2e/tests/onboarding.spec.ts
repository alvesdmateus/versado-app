import { test, expect, type Page } from "@playwright/test";

test.use({ locale: "en-US" });

const track = {
  id: "mathematics", title: "Mathematics", domain: "mathematics",
  subtitle: "Algebra through geometry", colorToken: "blue",
  chapterCount: 2, moduleCount: 26, completedCount: 0,
  nextModuleId: "algebra-01",
};
const lesson = { id: "algebra-01", trackId: "mathematics", chapterId: "algebra" };
const lessonUrl = /\/tracks\/mathematics\/chapters\/algebra\/lessons\/algebra-01$/;

async function mockLearner(page: Page, completed = false) {
  const prefs = { onboardingCompleted: completed, soundFeedback: true, nativeLanguage: "en" };
  const writes: unknown[] = [];
  await page.route("**/auth/refresh", route => route.fulfill({ json: { accessToken: "test" } }));
  await page.route("**/auth/me", route => route.fulfill({
    json: { id: "ori-test", displayName: "Ari", tier: "free", emailVerified: true },
  }));
  await page.route("**/api/learn/tracks", route => route.fulfill({ json: { tracks: [track] } }));
  await page.route("**/api/learn/tracks/mathematics", route => route.fulfill({ json: { track, modules: [lesson], chapters: [] } }));
  await page.route("**/api/learn/reviews/due", route => route.fulfill({ json: { reviews: [] } }));
  await page.route("**/api/profile/preferences", route => {
    if (route.request().method() === "PATCH") {
      const patch = route.request().postDataJSON();
      writes.push(patch);
      Object.assign(prefs, patch);
    }
    return route.fulfill({ json: prefs });
  });
  return writes;
}

test("first run teaches a prediction, diagnoses misses and saves the track", async ({ page }) => {
  const writes = await mockLearner(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/onboarding$/);
  const ori = page.locator("svg.ori");
  await expect(ori).toHaveAttribute("data-mood", "wave");
  await expect(page.getByText(/I’m Ori/)).toBeVisible();
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await expect(button("Sound effects")).toHaveAttribute("aria-pressed", "true");
  await button("Try a quick lesson").click();
  await expect(button("Make a prediction")).toBeDisabled();
  const slider = page.getByRole("slider", { name: "Move Ori to 3" });
  await expect(ori).toHaveAttribute("data-mood", "idle");
  await slider.press("ArrowRight");
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("3");
  await button("Make a prediction").click();
  await expect(ori).toHaveAttribute("data-mood", "thinking");
  await expect(button("Check my prediction")).toBeDisabled();
  for (const [peg, hint] of [["4", "One jump short"], ["6", "One jump too far"]] as const) {
    await button(peg).click();
    await button("Check my prediction").click();
    await expect(page.getByText(hint)).toBeVisible();
    await expect(ori).toHaveAttribute("data-mood", "encouragement");
    await expect(button("Check my prediction")).toBeDisabled();
  }
  await button("5").click();
  await button("Check my prediction").click();
  await expect(page.getByText("3 + 2 = 5")).toBeVisible();
  await expect(ori).toHaveAttribute("data-mood", "celebration");
  await button("Choose a track").click();
  await expect(page).toHaveURL(/\/select-track$/);
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: /Mathematics/ }).click();
  await expect(page).toHaveURL(lessonUrl);
  expect(writes).toEqual([{ activeTrackId: "custom", activeLearningTrackId: "mathematics", onboardingCompleted: true }]);
});

test("a reload keeps the step, and skipping leads to the tracks", async ({ page }) => {
  const writes = await mockLearner(page);
  await page.goto("/onboarding");
  await page.getByText("Try a quick lesson").click();
  await page.reload();
  await expect(page.getByRole("slider")).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByText("Skip to tracks").click();
  await expect(page).toHaveURL(/\/select-track$/);
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter(k => k.startsWith("versado:guide")))).toEqual([]);
  await page.getByRole("button", { name: /Mathematics/ }).click();
  await expect(page).toHaveURL(lessonUrl);
  expect(writes).toHaveLength(1);
});

test("profile replay is optional and does not rewrite preferences", async ({ page }) => {
  const writes = await mockLearner(page, true);
  await page.goto("/profile");
  await page.getByText("Replay Ori’s guide").click();
  await page.getByText("Return to profile").click();
  await expect(page).toHaveURL(/\/profile$/);
  expect(writes).toHaveLength(0);
});

test("touch, reduced motion, sound and language", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL, locale: "en-US", hasTouch: true, reducedMotion: "reduce",
    colorScheme: "dark", viewport: { width: 320, height: 568 },
  });
  const page = await context.newPage();
  // Counts the cues that actually play.
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const root = document.documentElement;
      root.dataset.cues = String(Number(root.dataset.cues ?? 0) + 1);
      return start.apply(this, args);
    };
  });
  const writes = await mockLearner(page);
  await page.goto("/onboarding");
  const sound = page.getByRole("button", { name: "Sound effects" });
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  await sound.tap();
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  await page.getByText("Try a quick lesson").tap();
  const box = (await page.getByRole("slider").boundingBox())!;
  await page.touchscreen.tap(box.x + box.width * 2.5 / 6, box.y + box.height - 22);
  await expect(page.getByRole("slider")).toHaveValue("3");
  expect(await page.locator("html").getAttribute("data-cues")).toBeNull();
  await sound.tap();
  await expect(page.locator("html")).toHaveAttribute("data-cues", /[1-9]/);
  for (const locale of ["es", "fr", "de", "pt"]) {
    await page.getByRole("combobox").selectOption(locale);
    await expect(page.locator("main")).toHaveAttribute("lang", locale);
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(320);
  }
  expect(await page.locator(".ori").evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  expect(writes).toEqual([
    { soundFeedback: false }, { soundFeedback: true },
    { nativeLanguage: "es" }, { nativeLanguage: "fr" }, { nativeLanguage: "de" }, { nativeLanguage: "pt" },
  ]);
  await context.close();
});

const settled = (page: Page) => page.locator(".ori-rider").evaluate(el =>
  Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished.catch(() => {}))));

test("Ori is still while the learner is choosing", async ({ page }) => {
  await mockLearner(page);
  await page.goto("/onboarding");
  await page.getByText("Try a quick lesson").click();
  await page.getByRole("slider").fill("3");
  // The jump the learner just made finishes first; what matters is that nothing new starts.
  await settled(page);
  await page.getByText("Make a prediction").click();
  const moving = () => page.locator(".ori-rider").evaluate(el =>
    el.getAnimations({ subtree: true }).map(a => (a as CSSAnimation).animationName));
  expect(await moving()).toEqual([]);
  await page.getByRole("button", { name: "4", exact: true }).click();
  expect(await moving()).toEqual([]);
  // Listened for, not looked at: on a busy machine the nod is over before the next look.
  await page.evaluate(() => addEventListener("animationstart", (e) => (document.documentElement.dataset.moved = e.animationName + " " + (document.documentElement.dataset.moved ?? ""))));
  await page.getByText("Check my prediction").click();
  await expect(page.locator("html")).toHaveAttribute("data-moved", /ori-nod/);
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`Ori flies the jump the learner makes and lands in a pose that says how it went (motion: ${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await mockLearner(page);
    await page.goto("/onboarding");
    await page.getByText("Try a quick lesson").click();
    const ori = page.locator("svg.ori");
    await expect(ori).toHaveAttribute("data-mood", "idle");
    // Every pose he takes from here on: a jump is too short to catch by looking.
    await page.evaluate(() => {
      const poses: string[] = ((window as unknown as { poses: string[] }).poses = []);
      new MutationObserver(() => {
        const mood = document.querySelector("svg.ori")?.getAttribute("data-mood");
        if (mood && mood !== poses.at(-1)) poses.push(mood);
      }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-mood"] });
    });
    const poses = () => page.evaluate(() => (window as unknown as { poses: string[] }).poses.splice(0));
    const flight = reducedMotion === "reduce" ? [] : ["travel"];
    await page.getByRole("slider").fill("3");
    await expect(ori).toHaveAttribute("data-mood", "discovery");
    expect(await poses()).toEqual([...flight, "discovery"]);
    await page.getByText("Make a prediction").click();
    await page.getByRole("button", { name: "5", exact: true }).click();
    await page.getByText("Check my prediction").click();
    await expect(ori).toHaveAttribute("data-mood", "celebration");
    expect(await poses()).toEqual(["thinking", ...flight, "celebration"]);
  });
}
