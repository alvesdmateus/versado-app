import { expect, test, type Page } from "@playwright/test";
import { loadLearningContent } from "../../apps/api/src/content";

/**
 * One Ori on every learning screen, in a real browser: he stands clear of the board and every control, his
 * answer fits in each language, and the choice in Profile holds. The API is stubbed with the real content.
 */
const [math] = loadLearningContent();
const lesson = math!.modules[0]!;
const chapter = math!.chapters[0]!;
const chapterUrl = `/tracks/${math!.track.id}/chapters/${chapter.id}`;
const lessonUrl = `${chapterUrl}/lessons/${lesson.id}`;
/** "Ask Ori what to do here", as each language says it. */
const ASK = {
  en: "Ask Ori what to do here", pt: "Perguntar ao Ori o que fazer aqui", es: "Preguntar a Ori qué hacer aquí",
  de: "Ori fragen, was hier zu tun ist", fr: "Demander à Ori quoi faire ici",
};

async function stub(page: Page, { language = "en", stage = 2, companion = undefined as string | undefined } = {}) {
  const prefs: Record<string, unknown> = { onboardingCompleted: true, activeLearningTrackId: math!.track.id, nativeLanguage: language, oriCompanion: companion };
  const saves: { path: string; body: unknown }[] = [];
  const answers = { failSaves: false };
  const progress = {
    userId: "u", moduleId: lesson.id, stage, predictionAttempts: 0, predictionCorrect: 0, completedAt: null,
    easeFactor: 2.5, interval: 0, repetitions: 0, nextReviewAt: null, lastReviewedAt: null,
  };
  const modules = math!.modules.map((m, i) => ({ ...m, progressStatus: i ? "locked" : "in_progress", progress: i ? null : progress }));
  const chapters = math!.chapters.map((c) => ({ ...c, moduleCount: modules.filter((m) => m.chapterId === c.id).length, completedCount: 0, modules: modules.filter((m) => m.chapterId === c.id) }));
  const track = { ...math!.track, chapterCount: chapters.length, moduleCount: modules.length, completedCount: 0, nextModuleId: lesson.id };
  await page.addInitScript((lng) => localStorage.setItem("i18nextLng", lng), language);
  await page.route(/\/(api|auth)\/[^.]*$/, async (route) => {
    const request = route.request();
    if (request.resourceType() === "document") return route.continue();
    const path = new URL(request.url()).pathname;
    const headers = {
      "access-control-allow-origin": request.headers().origin ?? "*",
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "content-type,authorization",
      "access-control-allow-methods": "*",
    };
    if (["PATCH", "POST"].includes(request.method()) && path.startsWith("/api/")) {
      const body = request.postDataJSON();
      saves.push({ path, body });
      if (answers.failSaves) return route.fulfill({ status: 500, headers, json: { message: "boom" } });
      if (path === "/api/profile/preferences") Object.assign(prefs, body);
    }
    const reply = () => {
      if (path === "/auth/refresh") return { accessToken: "stub" };
      if (path === "/auth/me") return { id: "u", email: "u@example.com", displayName: "U", tier: "free", emailVerified: true };
      if (path === "/api/profile/preferences") return prefs;
      if (path === "/api/learn/reviews/due") return { reviews: [{ module: lesson, progress }], nextReviewAt: null };
      if (path === "/api/learn/tracks") return { tracks: [track] };
      if (path.startsWith("/api/learn/tracks/")) return { track, chapters, modules };
      if (path === `/api/learn/modules/${lesson.id}`) return { module: modules[0] };
      return { progress };
    };
    return route.fulfill({ status: 200, headers, json: reply() });
  });
  return { saves, answers };
}

const bird = (page: Page) => page.locator("svg.ori");

/** Controls and boards that Ori, or what he says, lies over. */
const covered = (page: Page) =>
  page.evaluate(() => {
    const ori = [...document.querySelectorAll(".ori-companion, .ori-says")];
    const rest = [...document.querySelectorAll("button, a, input, select, [role=slider], [role=radio], svg[viewBox]")].filter(
      (el) => !el.closest(".ori-companion, .sr-only") && !el.matches("[aria-hidden] *, header svg") // The words and mark of a header are his to cover.
    );
    const hits = [];
    for (const a of ori.map((el) => el.getBoundingClientRect()))
      for (const el of rest) {
        const b = el.getBoundingClientRect();
        const over = Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
        if (b.width && over) hits.push(el.getAttribute("aria-label") ?? el.outerHTML.slice(0, 80));
      }
    return hits;
  });

test("one Ori follows the learner from the guide to Review, and asking him saves nothing", async ({ page }) => {
  const { saves } = await stub(page);
  await page.goto("/onboarding?replay=1");
  await expect(bird(page)).toHaveAttribute("data-mood", "wave");
  await page.getByRole("button", { name: "Return to profile" }).click();
  await expect(page).toHaveURL(/profile$/);
  await expect(bird(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Learn", exact: true }).click();
  await expect(bird(page)).toHaveCount(1);
  const ask = page.getByRole("button", { name: ASK.en });
  await ask.click();
  await expect(page.locator(".ori-says")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(new RegExp(`${lessonUrl}$`));
  await expect(bird(page)).toHaveCount(1);
  await expect(page.locator(".ori-says")).toHaveCount(0);
  const before = saves.length;
  await ask.click();
  await expect(page.locator(".ori-says")).toBeVisible();
  await page.getByRole("button", { name: "Close lesson" }).click();
  await expect(page).toHaveURL(new RegExp(`${chapterUrl}$`));
  await expect(bird(page)).toHaveCount(1);
  await expect(page.locator(".ori-says")).toHaveCount(0);
  expect(saves.length).toBe(before);
  await page.getByRole("button", { name: /^Review/ }).first().click();
  await expect(page).toHaveURL(/review$/);
  await expect(bird(page)).toHaveCount(1);
  await expect(bird(page)).toHaveAttribute("data-mood", "thinking");
  await expect(ask).toBeDisabled();
});

for (const [language, name] of Object.entries(ASK)) {
  test(`he never covers a board or control, and his answer fits (${language})`, async ({ page }) => {
    await stub(page, { language });
    for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 640, height: 360 }]) {
      await page.setViewportSize(viewport);
      for (const url of ["/", chapterUrl, lessonUrl]) {
        await page.goto(url);
        const ask = page.getByRole("button", { name, exact: true });
        await expect(ask).toBeEnabled();
        await ask.focus();
        await page.keyboard.press("Enter");
        const says = page.locator(".ori-says");
        await expect(says).toBeVisible();
        expect(await covered(page), `${url} at ${viewport.width}`).toEqual([]);
        expect(await says.evaluate((el) => el.scrollHeight - el.clientHeight), `${url}: ${await says.textContent()}`).toBeLessThanOrEqual(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      }
      await page.goto("/review");
      await expect(page.getByRole("button", { name, exact: true })).toBeDisabled();
      expect(await covered(page), "/review").toEqual([]);
    }
  });
}

test("Profile: a failed choice goes back and can be retried; Hidden holds after a reload and leaves the lesson usable", async ({ page }) => {
  const { answers } = await stub(page);
  await page.goto("/profile");
  const pick = (name: string) => page.getByRole("radio", { name });
  await expect(pick("Full companion")).toBeChecked();
  answers.failSaves = true;
  await pick("Full companion").press("ArrowDown");
  await expect(page.getByText("Not saved.")).toBeVisible();
  await expect(pick("Full companion")).toBeChecked();
  answers.failSaves = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(pick("Hints only")).toBeChecked();
  await pick("Hidden").check();
  await expect(pick("Hidden")).toBeChecked();
  await page.goto(lessonUrl);
  await expect(page.getByRole("button", { name: "Sound effects" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Close lesson" })).toBeEnabled();
  await expect(bird(page)).toHaveCount(0);
});

test("reduced motion: the pose changes and nothing moves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await stub(page);
  await page.goto("/");
  const ask = page.getByRole("button", { name: ASK.en });
  await expect(bird(page)).toHaveAttribute("data-mood", "idle");
  await ask.click();
  await expect(bird(page)).toHaveAttribute("data-mood", "pointing");
  expect(await ask.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
});
