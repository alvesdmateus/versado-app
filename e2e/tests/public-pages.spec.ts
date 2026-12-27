import { expect, test, type Page } from "@playwright/test";

/** The pages a visitor opens from a shared link. The API never answers here: neither page may wait for it. */
const LESSON = "/try/square-of-a-sum";
const SIZES = { "390 x 844": [390, 844], "360 x 640": [360, 640], desktop: [1440, 900] } as const;

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route(/\/\/localhost:3000\//, () => {});
});

/** Moves the keyboard to a control by its name, the way someone without a mouse gets there. */
async function tabTo(page: Page, role: "button" | "link" | "radio" | "slider", name: string) {
  const control = page.getByRole(role, { name, exact: true }).first();
  for (let i = 0; i < 30; i++) {
    if (await control.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`The keyboard never reached ${role} "${name}"`);
}

for (const [name, [width, height]] of Object.entries(SIZES)) {
  test(`the landing page shows its line, its board and the way in on one screen at ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    for (const part of [
      page.getByRole("heading", { level: 1 }),
      // The four pieces: the plane may crop empty pegs around them.
      ...[0, 1, 2, 3].map((i) => page.locator("main svg[role=img]").first().locator("rect").nth(i)),
      page.getByRole("slider").last(),
      page.getByRole("link", { name: "Play the lesson" }).first(),
      page.getByRole("link", { name: "Sign in" }).first(),
    ]) {
      await expect(part).toBeInViewport({ ratio: 1 });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}

test("a visitor plays the whole lesson with the keyboard and signs up into the first run", async ({ page }) => {
  test.slow(); // A whole lesson, one key at a time: a busy machine needs more than the usual 30 s.
  const counts: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/visits")) counts.push(`${request.method()} ${request.postData()}`);
  });
  await page.goto("/");
  await tabTo(page, "slider", "a");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("Always four pieces. Why?").last()).toBeVisible();
  await tabTo(page, "link", "Play the lesson");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(LESSON);

  // A press right after the button changed its action is taken for a double tap: read it first.
  const pressPrimary = async () => {
    await page.waitForTimeout(450);
    await page.keyboard.press("Enter");
  };

  const prompt = page.getByRole("heading", { level: 2 });
  await tabTo(page, "button", "Next step");
  while (await page.getByRole("button", { name: "Next step" }).isVisible()) await pressPrimary();
  await pressPrimary(); // Continue keeps the focus.
  await tabTo(page, "slider", "b"); // One side alone first, then both.
  await expect(page.getByRole("slider", { name: "a", exact: true })).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await tabTo(page, "button", "Continue");
  await pressPrimary();
  await tabTo(page, "slider", "a");
  await page.keyboard.press("ArrowRight");
  await tabTo(page, "button", "Continue");
  await pressPrimary();

  await tabTo(page, "radio", "10");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight"); // 13: both strips forgotten
  await expect(page.getByRole("radio", { name: "13" })).toBeChecked();
  await tabTo(page, "button", "Check my prediction");
  await pressPrimary();
  await expect(prompt).toHaveText("The dashed strips are the pieces your answer left out.");
  await page.keyboard.press("Shift+Tab"); // Explore again
  await page.keyboard.press("Shift+Tab"); // The answer picked
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "25" })).toBeChecked();
  await tabTo(page, "button", "Check my prediction");
  await pressPrimary();
  await pressPrimary(); // Continue
  await expect(page.getByRole("figure").getByLabel("(a + b)² = a² + 2ab + b²")).toBeVisible();
  await pressPrimary(); // Finish module

  await tabTo(page, "link", "Create an account");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/auth/register");
  // Three counts went out, and the lesson did not wait for their answers.
  await expect.poll(() => counts).toEqual(["POST sample_started", "POST sample_finished", "POST sample_signup_opened"]);

  // The API is awake by now: the new account goes on to Ori's first run, and the sample counts for nothing there.
  const learner = { id: "new", displayName: "Alex", email: "alex@example.com", tier: "free", emailVerified: false };
  await page.route("**/auth/register", (route) =>
    route.request().method() === "POST" ? route.fulfill({ json: { accessToken: "local", user: learner } }) : route.fallback()
  );
  await page.getByLabel("Display name").fill("Alex");
  await page.getByLabel("Email").fill("alex@example.com");
  await page.getByLabel("Password", { exact: true }).fill("Sample-pass-1");
  await page.getByLabel("Confirm password").fill("Sample-pass-1");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/onboarding");
  await expect(page.getByText(/I’m Ori/)).toBeVisible();
});
