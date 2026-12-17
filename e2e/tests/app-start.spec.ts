import { expect, test, type Page } from "@playwright/test";
import { CHAPTER_PATH, LESSON, LESSON_PATH, startProductionApp, type ProductionApp } from "./production-app";

/** Starting the app: the parts that only a production build has, because they need its service worker. */
let app: ProductionApp;

test.use({ locale: "en-US" });
test.beforeAll(async () => {
  test.setTimeout(300_000); // Builds the app.
  app = await startProductionApp();
});
test.afterAll(() => app?.close());
test.beforeEach(async ({ page }) => {
  app.deploy("1");
  app.session = "active";
  await page.emulateMedia({ reducedMotion: "reduce" });
});

/** The version of the page on screen. */
const version = (page: Page) => page.evaluate(() => document.documentElement.dataset.version);

/** Opens a page the way a returning learner does: with version 1 installed and answering. */
async function openInstalled(page: Page, path: string) {
  await page.goto(app.url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.goto(app.url + path);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
}

/** A new version goes online and the browser finds it. */
async function findUpdate(page: Page, next: string) {
  app.deploy(next);
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
  await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.ready).waiting))).toBe(true);
}

/** Counts page loads from now on. */
function countLoads(page: Page) {
  const loads = { count: 0 };
  page.on("load", () => loads.count++);
  return loads;
}

const offer = (page: Page) => page.getByText("A new version is available");
const refresh = (page: Page) => page.getByRole("button", { name: "Refresh" });

test.describe("a new version", () => {
  test("Refresh reloads the app once, into the version that was waiting", async ({ page }) => {
    await openInstalled(page, "/");
    await findUpdate(page, "2");
    await expect(offer(page)).toBeVisible();
    expect(await version(page)).toBe("1");

    const loads = countLoads(page);
    await refresh(page).click();
    await expect.poll(() => version(page).catch(() => null)).toBe("2");
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
    await page.waitForTimeout(1_000); // A second reload would come now.
    expect(loads.count).toBe(1);
    await expect(offer(page)).toBeHidden();
  });

  test("found during a lesson, is offered after it", async ({ page }) => {
    await openInstalled(page, LESSON_PATH);
    await expect(page.getByRole("button", { name: "Check my prediction" })).toBeVisible();
    const loads = countLoads(page);
    await findUpdate(page, "2");
    await page.waitForTimeout(500);
    await expect(offer(page)).toBeHidden();

    await page.getByRole("button", { name: "Close lesson" }).click();
    await expect(page).toHaveURL(app.url + CHAPTER_PATH);
    await expect(offer(page)).toBeVisible();
    expect(loads.count).toBe(0);
    await refresh(page).click();
    await expect.poll(() => version(page).catch(() => null)).toBe("2");
    await expect(page).toHaveURL(app.url + CHAPTER_PATH);
  });

  test("found during a review, is offered after it", async ({ page }) => {
    await openInstalled(page, "/review");
    await expect(page.getByRole("button", { name: "Check my prediction" })).toBeVisible();
    const loads = countLoads(page);
    await findUpdate(page, "2");
    await page.waitForTimeout(500);
    await expect(offer(page)).toBeHidden();

    await page.getByRole("button", { name: "Learn", exact: true }).click();
    await expect(offer(page)).toBeVisible();
    expect(loads.count).toBe(0);
  });

  test("taken in one tab, leaves a lesson open in another alone", async ({ page, context }) => {
    await openInstalled(page, "/");
    const lesson = await context.newPage();
    await lesson.emulateMedia({ reducedMotion: "reduce" });
    await lesson.goto(app.url + LESSON_PATH);
    await expect(lesson.getByRole("button", { name: "Check my prediction" })).toBeVisible();
    await findUpdate(page, "2");
    const loads = countLoads(lesson);

    await refresh(page).click();
    await expect.poll(() => version(page).catch(() => null)).toBe("2");
    await lesson.waitForTimeout(1_000);
    expect(loads.count).toBe(0);

    // Nothing is waiting any more, but this tab still runs the old version.
    await lesson.getByRole("button", { name: "Close lesson" }).click();
    await refresh(lesson).click();
    await expect.poll(() => version(lesson).catch(() => null)).toBe("2");
  });

  test("put off with the close button, stays away until the next start", async ({ page }) => {
    await openInstalled(page, "/");
    await findUpdate(page, "2");
    await page.getByRole("button", { name: "Not now" }).click();
    await expect(offer(page)).toBeHidden();
    await page.getByRole("button", { name: "Review", exact: false }).first().click();
    await page.getByRole("button", { name: "Learn", exact: true }).click();
    await expect(offer(page)).toBeHidden();
    await page.reload();
    await expect(offer(page)).toBeVisible();
  });
});

test.describe("opening without a connection", () => {
  const offline = (page: Page) => page.getByRole("heading", { name: "You’re offline" });
  const lessonIsOpen = (page: Page) => expect(page.getByRole("button", { name: "Check my prediction" })).toBeVisible();

  test("a learner's lesson says so, then opens when the connection returns", async ({ page, context }) => {
    await openInstalled(page, "/");
    await context.setOffline(true);
    await page.goto(app.url + LESSON_PATH);
    await expect(offline(page)).toBeVisible();
    await expect(page.getByLabel("Email")).toBeHidden();
    await expect(page).toHaveURL(app.url + LESSON_PATH);

    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByText("Still no connection")).toBeVisible();
    await context.setOffline(false);
    await lessonIsOpen(page);
    await expect(page).toHaveURL(app.url + LESSON_PATH);
  });

  test("Retry opens the lesson once the server answers again", async ({ page }) => {
    test.slow(); // With a network but no answer, the app asks four times before it gives up.
    await openInstalled(page, "/");
    app.session = "down";
    await page.goto(app.url + LESSON_PATH);
    const retry = page.getByRole("button", { name: "Retry" });
    await expect(retry).toBeVisible({ timeout: 15_000 });
    app.session = "active";
    await retry.click();
    await lessonIsOpen(page);
  });

  test("a visitor who never signed in still sees the landing page", async ({ page, context }) => {
    app.session = "ended";
    await page.goto(app.url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
    await expect(offline(page)).toBeHidden();
  });

  test("the very first visit is covered too, without opening the app a second time", async ({ page, context }) => {
    await page.goto(app.url);
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    await context.setOffline(true);
    expect(await page.evaluate(async () => (await fetch("/favicon.svg", { cache: "no-store" })).ok)).toBe(true);
  });

  test("files next to the app keep their own answer", async ({ page }) => {
    await openInstalled(page, "/");
    await page.goto(`${app.url}/robots.txt`);
    await expect(page.locator("body")).toContainText("Sitemap:");
  });
});

test.describe("a session that ended", () => {
  async function signIn(page: Page) {
    await page.getByLabel("Email").fill("u@example.com");
    await page.getByPlaceholder("Enter your password").fill("Password1");
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
  }

  test("asks for sign-in, then returns to the same lesson", async ({ page }) => {
    app.session = "ended";
    await page.goto(app.url + LESSON_PATH);
    await expect(page).toHaveURL(/\/auth\/login/);
    await page.reload(); // The address carries the way back, so a reload keeps it.
    await signIn(page);
    await expect(page).toHaveURL(app.url + LESSON_PATH);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(LESSON_PATH).toContain(LESSON.id);
  });

  for (const next of ["//evil.example/x", "https://evil.example/x", "%2F%2Fevil.example%2Fx", "/%5Cevil.example", "/%09/evil.example", "javascript:alert(1)"]) {
    test(`never leaves the app for ${next}`, async ({ page }) => {
      app.session = "ended";
      await page.goto(`${app.url}/auth/login?next=${next}`);
      await signIn(page);
      await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
      expect(page.url()).toBe(`${app.url}/`);
    });
  }
});
