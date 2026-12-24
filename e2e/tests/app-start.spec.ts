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
  app.missing = null;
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
    for (const name of ["Refresh", "Not now"]) {
      const box = await page.getByRole("button", { name }).boundingBox();
      expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
    }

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

  test("taken in one tab, leaves a lesson open in another with its answer", async ({ page, context }) => {
    await openInstalled(page, "/");
    const lesson = await context.newPage();
    await lesson.emulateMedia({ reducedMotion: "reduce" });
    await lesson.goto(app.url + LESSON_PATH);
    const answer = lesson.getByRole("radio", { name: "13" });
    await answer.check({ force: true }); // The tile covers its radio.
    await findUpdate(page, "2");
    const loads = countLoads(lesson);

    await refresh(page).click();
    await expect.poll(() => version(page).catch(() => null)).toBe("2");
    await lesson.waitForTimeout(1_000);
    await expect(answer).toBeChecked();
    await lesson.getByRole("button", { name: "Check my prediction" }).click();
    await expect(lesson.getByRole("button", { name: "Check again" })).toBeVisible();
    expect(loads.count).toBe(0);

    // The chapter's file went with the old version, so leaving the lesson brings this tab to the new one.
    await lesson.getByRole("button", { name: "Close lesson" }).click();
    await expect.poll(() => version(lesson).catch(() => null)).toBe("2");
    await expect(lesson).toHaveURL(app.url + CHAPTER_PATH);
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

test("a page that crashes says so in the app's own words, and Reload opens the version that was waiting", async ({ page }) => {
  await openInstalled(page, "/");
  await findUpdate(page, "2");
  const course = /\/api\/learn\/tracks\/mathematics$/;
  await page.route(course, (route) => route.fulfill({ json: { track: null, modules: null, chapters: null } }));
  await page.goto(`${app.url}/tracks/mathematics`);
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
  await expect(page.getByText("Unexpected Application Error")).toBeHidden();
  expect(await version(page)).toBe("1");

  await page.unroute(course);
  const loads = countLoads(page);
  await page.getByRole("button", { name: "Reload app" }).click();
  await expect.poll(() => version(page).catch(() => null)).toBe("2");
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
  await expect(page).toHaveURL(`${app.url}/tracks/mathematics`);
  expect(loads.count).toBe(1);
});

test.describe("an old browser", () => {
  const notice = (page: Page) => page.getByRole("dialog");
  const goOn = (page: Page) => page.getByRole("button", { name: "Continue anyway" });

  /** Takes one feature away before the page starts, as if the browser never had it. */
  async function without(page: Page, feature: "color-mix" | "@property") {
    await page.addInitScript((missing) => {
      if (missing === "@property") Reflect.deleteProperty(window, "CSSPropertyRule");
      const supports = CSS.supports.bind(CSS) as (...query: string[]) => boolean;
      CSS.supports = (...query: string[]) => !query.join().includes(missing) && supports(...query);
    }, feature);
  }

  test("is never claimed of a current one", async ({ page }) => {
    for (const path of ["/", LESSON_PATH, "/review", "/try/square-of-a-sum"]) {
      await page.goto(app.url + path);
      await expect(page.getByRole("heading").first()).toBeVisible();
      await expect(page.locator("#old-browser")).toHaveCount(0);
    }
  });

  test("gets the message when the app itself cannot start", async ({ page }) => {
    app.missing = /^\/assets\//;
    await without(page, "@property");
    await page.goto(app.url);
    await expect(notice(page)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your browser needs an update" })).toBeFocused();
    await goOn(page).click();
    await expect(notice(page)).toHaveCount(0);
    await expect(page.locator("#splash")).toBeVisible();
  });

  test("can continue to a lesson, and is asked again after a week", async ({ page }) => {
    await page.clock.install();
    await without(page, "color-mix");
    await page.goto(app.url + LESSON_PATH);
    const check = page.getByRole("button", { name: "Check my prediction" });
    await expect(notice(page)).toBeVisible();
    await expect(page.locator("#splash")).toHaveCount(0); // The app has started underneath,
    await expect(check).toHaveCount(0); // where nobody can reach it by accident.

    await goOn(page).click();
    await expect(check).toBeVisible();
    await page.reload();
    await expect(check).toBeVisible();
    await expect(notice(page)).toHaveCount(0);

    await page.clock.setSystemTime(Date.now() + 8 * 24 * 60 * 60 * 1000);
    await page.reload();
    await expect(notice(page)).toBeVisible();
  });

  test("gets the message from the installed app without a connection", async ({ page, context }) => {
    await openInstalled(page, "/");
    await without(page, "color-mix");
    await context.setOffline(true);
    await page.goto(app.url + LESSON_PATH);
    await expect(notice(page)).toBeVisible();
  });

  const titles = {
    "en-US": "Your browser needs an update",
    "pt-BR": "Seu navegador precisa ser atualizado",
    "es-MX": "Tu navegador necesita una actualización",
    "de-DE": "Dein Browser braucht ein Update",
    "fr-FR": "Votre navigateur doit être mis à jour",
    "ja-JP": "Your browser needs an update",
  };
  for (const [locale, title] of Object.entries(titles)) {
    test.describe(locale, () => {
      test.use({ locale });
      test("reads the message in its language", async ({ page }) => {
        await without(page, "color-mix");
        await page.goto(app.url);
        await expect(page.getByRole("dialog", { name: title })).toBeVisible();
      });
    });
  }

  test("reads the language chosen in the app before the browser's own", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("i18nextLng", "de"));
    await without(page, "color-mix");
    await page.goto(app.url);
    await expect(page.getByRole("dialog", { name: titles["de-DE"] })).toBeVisible();
  });

  const updates = [
    ["Linux; Android 7.0", "Update Chrome", "https://play.google.com/store/apps/details?id=com.android.chrome"],
    ["iPhone; CPU iPhone OS 15_0 like Mac OS X", "Update iOS", "https://support.apple.com/118575"],
    ["Windows NT 10.0", "Update Chrome", "https://www.google.com/chrome/"],
  ] as const;
  for (const [system, name, href] of updates) {
    test.describe(system, () => {
      test.use({ userAgent: `Mozilla/5.0 (${system})` });
      test("is sent to the right update", async ({ page }) => {
        await without(page, "color-mix");
        await page.goto(app.url);
        await expect(page.getByRole("link", { name })).toHaveAttribute("href", href);
      });
    });
  }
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

test.describe("the background of the account pages", () => {
  const BACKDROP = /LatticeBackdrop/;
  const still = (page: Page) => page.locator(".lattice-still");

  test.beforeEach(async ({ page }) => {
    app.session = "ended";
    await page.emulateMedia({ reducedMotion: "no-preference" });
  });

  /** The forms, each used to its end. */
  const forms = {
    "sign-in": async (page: Page) => {
      await page.goto(`${app.url}/auth/login`);
      await page.getByLabel("Email").fill("u@example.com");
      await page.getByPlaceholder("Enter your password").fill("Password1");
      await page.getByRole("button", { name: "Sign In", exact: true }).click();
      await expect(page).toHaveURL(`${app.url}/`);
    },
    "sign-up": async (page: Page) => {
      await page.goto(`${app.url}/auth/register`);
      await page.getByLabel("Display name").fill("Alex");
      await page.getByLabel("Email").fill("u@example.com");
      await page.getByLabel("Password", { exact: true }).fill("Sample-pass-1");
      await page.getByLabel("Confirm password").fill("Sample-pass-1");
      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: "Create account" }).click();
      await expect(page).toHaveURL(`${app.url}/onboarding`);
    },
    "asking for a new password": async (page: Page) => {
      await page.goto(`${app.url}/auth/forgot-password`);
      await page.getByLabel("Email").fill("u@example.com");
      await page.locator("form button[type=submit]").click();
      await expect(page.getByText("u@example.com")).toBeVisible();
    },
    "setting a new password": async (page: Page) => {
      await page.goto(`${app.url}/auth/reset-password?token=abc`);
      for (const field of await page.locator("input[type=password]").all()) await field.fill("Sample-pass-2");
      await page.locator("form button[type=submit]").click();
      await expect(page.getByText("Password Reset!")).toBeVisible();
    },
  };

  for (const [name, use] of Object.entries(forms)) {
    test(`its download fails: ${name} works on a plain ground`, async ({ page }) => {
      app.missing = BACKDROP;
      const asked = page.waitForResponse((r) => BACKDROP.test(r.url()) && r.status() === 404);
      await Promise.all([asked, use(page)]);
    });
  }

  test("a phone with little memory gets a picture and never downloads the animation", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "deviceMemory", { value: 2 }));
    const requests: string[] = [];
    page.on("request", (r) => requests.push(r.url()));
    await page.goto(`${app.url}/auth/login`, { waitUntil: "networkidle" });
    await expect(still(page)).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    // The service worker stores files for later; what matters is what this page ran.
    expect(await page.evaluate(() => performance.getEntriesByType("resource").map((r) => r.name).join())).not.toMatch(BACKDROP);
    expect(requests.some((url) => url.includes("lattice-still"))).toBe(true);
  });

  test("slow frames stop the animation on the picture it has", async ({ page }) => {
    await page.addInitScript(() => {
      const frames = { asked: 0 };
      Object.assign(window, { frames });
      window.requestAnimationFrame = (draw) => (frames.asked++, window.setTimeout(() => draw(performance.now()), 60));
      window.cancelAnimationFrame = (id) => window.clearTimeout(id);
    });
    await page.goto(`${app.url}/auth/login`);
    await expect(page.locator("canvas")).toBeVisible();
    const asked = () => page.evaluate(() => (window as unknown as { frames: { asked: number } }).frames.asked);
    await expect.poll(async () => {
      const before = await asked();
      await page.waitForTimeout(500);
      return (await asked()) - before;
    }, { timeout: 15_000 }).toBe(0);
    await expect(page.locator("canvas")).toBeVisible();
    // Touching the form draws nothing either.
    await page.getByLabel("Email").click();
    await page.mouse.move(100, 100);
    await page.mouse.move(200, 300);
    expect(await asked()).toBeLessThan(120);
  });
});

test.describe("Ori's drawing, a file of its own", () => {
  const FILE = /\/assets\/OriCompanion-/;
  const ori = (page: Page) => page.locator("svg.ori");
  const check = (page: Page) => page.getByRole("button", { name: "Check my prediction" });

  /** Where everything that can be pressed or read in the lesson stands, except Ori himself. */
  const layout = (page: Page) =>
    page.locator("button:not(:has(svg.ori)), h1, h2, [role=progressbar], input").evaluateAll((all) =>
      all.map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return [element.tagName, x, y, width, height].join(" ");
      })
    );

  test("arrives late without moving the lesson or its answer", async ({ page }) => {
    let send = () => {};
    const held = new Promise<void>((done) => (send = done));
    await page.route(FILE, async (route) => {
      await held;
      await route.continue();
    });
    const asked = page.waitForRequest(FILE);
    await page.goto(app.url + LESSON_PATH);
    await expect(check(page)).toBeVisible();
    await asked;
    await page.getByRole("radio", { name: "13" }).check({ force: true }); // The tile covers its radio.
    await expect(ori(page)).toHaveCount(0);
    const before = await layout(page);
    expect(before.length).toBeGreaterThan(3);

    send();
    await expect(ori(page)).toBeVisible();
    expect(await layout(page)).toEqual(before);
    await expect(page.getByRole("radio", { name: "13" })).toBeChecked();
  });

  test.describe("with no copy on the device", () => {
    test.use({ serviceWorkers: "block" });

    test("that fails leaves the lesson whole, and he is back with the next start", async ({ page }) => {
      await page.goto(app.url + LESSON_PATH);
      await expect(ori(page)).toBeVisible();
      const whole = await layout(page);

      const errors: Error[] = [];
      page.on("pageerror", (error) => errors.push(error));
      app.missing = FILE;
      const refused = page.waitForResponse((answer) => FILE.test(answer.url()) && answer.status() === 404);
      await page.reload();
      await refused;
      await expect(check(page)).toBeVisible();
      const loads = countLoads(page);
      await expect.poll(() => layout(page)).toEqual(whole);
      await page.waitForTimeout(2_000); // A reload for a missing file would come now.
      await page.getByRole("radio", { name: "13" }).check({ force: true });
      await check(page).click();
      await expect(page.getByRole("button", { name: "Check again" })).toBeVisible();
      await expect(ori(page)).toHaveCount(0);
      expect(loads.count).toBe(0);
      expect(errors).toEqual([]);

      await page.getByRole("button", { name: "Close lesson" }).click();
      await expect(page).toHaveURL(app.url + CHAPTER_PATH);
      app.missing = null;
      await page.reload();
      await expect(ori(page)).toBeVisible();
    });

    test("that fails does not keep the first-run guide from opening", async ({ page }) => {
      app.missing = FILE;
      await newLearner(page);
      await page.goto(app.url);
      await page.getByRole("button", { name: "Try a quick lesson" }).click();
      await expect(page.getByRole("slider", { name: "Move Ori to 3" })).toBeVisible();
      await expect(ori(page)).toHaveCount(0);
    });
  });

  test("is there when the first-run guide opens", async ({ page }) => {
    await newLearner(page);
    await page.goto(app.url);
    await expect(page.getByText(/I’m Ori/)).toBeVisible();
    expect(await ori(page).count()).toBe(1); // At once: the guide waits for him.
  });

  test("is on the device after the first visit, for a guide opened with no connection", async ({ page, context }) => {
    await openInstalled(page, "/");
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
    await context.setOffline(true);
    // The router's own way in: a page opened from scratch offline cannot know who is learning.
    await page.evaluate(() => {
      history.pushState(null, "", "/onboarding");
      dispatchEvent(new PopStateEvent("popstate"));
    });
    await expect(page.getByText(/I’m Ori/)).toBeVisible();
    await expect(ori(page)).toBeVisible();
  });

  /** Someone who has not seen the guide yet. */
  async function newLearner(page: Page) {
    await page.route("**/api/profile/preferences", (route) => route.fulfill({ json: { onboardingCompleted: false, nativeLanguage: "en" } }));
  }
});
