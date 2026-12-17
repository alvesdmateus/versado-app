import { expect, test, type Page } from "@playwright/test";

const price = (id: string, unitAmount: number, interval: string, intervalCount = 1) => ({
  id, currency: "brl", unitAmount, recurring: { interval, intervalCount },
});
const prices = [price("price_year", 24990, "year"), price("price_quarter", 7990, "month", 3), price("price_month", 2990, "month")];

/** The API and Stripe, answered here: these tests never reach a payment service. */
async function mockBilling(page: Page) {
  const state = { tier: "free", status: "active", confirms: [] as string[], checkouts: [] as unknown[], prices, fail: false, grantOnConfirm: false };
  // By address, not "**/api/**": the dev server also serves the sample lesson's source from apps/api/.
  await page.route(/\/\/localhost:3000\/api\//, (route) => route.fulfill({ json: {} }));
  await page.route("**/auth/refresh", (route) => route.fulfill({ json: { accessToken: "local" } }));
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      json: { id: "learner", displayName: "Alex", email: "alex@example.com", emailVerified: true, tier: state.tier },
    })
  );
  await page.route("**/api/profile/preferences", (route) =>
    route.fulfill({ json: { onboardingCompleted: true, nativeLanguage: "en", reminderTimes: [], dailyGoal: 10 } })
  );
  await page.route("**/api/learn/reviews/due", (route) => route.fulfill({ json: { reviews: [] } }));
  await page.route("**/api/learn/tracks", (route) => route.fulfill({ json: { tracks: [] } }));
  await page.route("**/api/billing/prices", (route) => route.fulfill({ json: { prices: state.prices } }));
  await page.route("**/api/billing/subscription", (route) =>
    route.fulfill({ json: { subscription: { status: state.status, currentPeriodEnd: "2030-01-01", cancelAtPeriodEnd: false } } })
  );
  await page.route("**/api/billing/confirm", (route) => {
    state.confirms.push(route.request().postDataJSON().sessionId);
    if (state.grantOnConfirm) state.tier = "fluent";
    return route.fulfill({ json: { success: true } });
  });
  await page.route("**/api/billing/checkout", (route) => {
    state.checkouts.push(route.request().postDataJSON());
    if (state.fail) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: { url: "https://checkout.stripe.test/session" } });
  });
  await page.route("**/api/billing/portal", (route) => route.fulfill({ json: { url: "https://checkout.stripe.test/portal" } }));
  await page.route("https://checkout.stripe.test/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>Hosted checkout</h1>" })
  );
  return state;
}

test("a free learner can choose a plan, retry and pick up after leaving Stripe", async ({ page }) => {
  const state = await mockBilling(page);
  await page.goto("/profile");
  await page.getByRole("link", { name: /See plans/ }).click();
  await expect(page.getByRole("radio")).toHaveCount(3);
  await expect(page.getByRole("radio", { name: /Monthly/ })).toBeChecked();
  await page.getByText("Save 30%").click();
  await expect(page.getByText("Renews yearly.", { exact: false })).toBeVisible();

  state.fail = true;
  await page.getByRole("button", { name: "Continue to checkout" }).click();
  await expect(page.getByRole("alert")).toContainText("Stripe");
  state.fail = false;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("Hosted checkout")).toBeVisible();

  await page.goBack({ waitUntil: "commit" }); // a page restored from the back cache fires no load event
  const question = page.getByRole("dialog", { name: "Are you sure?" });
  await expect(question).toContainText("Unlimited daily reviews");
  await question.getByRole("button", { name: "Go Fluent" }).click();
  await expect(question).toHaveCount(0);
  await expect(page.getByRole("radio", { name: /Yearly/ })).toBeChecked();
  await page.getByRole("button", { name: "Resume checkout" }).click();
  await expect(page.getByText("Hosted checkout")).toBeVisible();
  expect(state.checkouts).toEqual([
    { priceId: "price_year", resume: false },
    { priceId: "price_year", resume: true },
    { priceId: "price_year", resume: true },
  ]);
});

test("leaving the plans asks once, and one tap leaves", async ({ page }) => {
  await mockBilling(page);
  await page.goto("/fluent");
  await expect(page.getByRole("radio").first()).toBeVisible();
  const profile = page.getByRole("navigation").getByText("Profile");
  const question = page.getByRole("dialog", { name: "Are you sure?" });

  await profile.click();
  await expect(question).toBeVisible();
  await expect(page).toHaveURL(/\/fluent$/);
  await page.getByRole("button", { name: "Continue without Fluent" }).click();
  await expect(page).toHaveURL(/\/profile$/);

  await page.getByRole("link", { name: /See plans/ }).click();
  await expect(page.getByRole("radio").first()).toBeVisible();
  await profile.click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(question).toHaveCount(0);
});

test("Stripe's cancel link asks too, and leaving goes back to the app", async ({ page }) => {
  await mockBilling(page);
  await page.goto("/billing?canceled=true&price=price_year");
  await expect(page.getByRole("dialog", { name: "Are you sure?" })).toBeVisible();
  await page.getByRole("button", { name: "Continue without Fluent" }).click();
  await expect(page).toHaveURL(/\/profile$/);
});

test("the scenes move only when the learner moves them", async ({ page }) => {
  await mockBilling(page);
  await page.goto("/billing");
  const scenes = page.getByRole("region", { name: "What Fluent includes" });
  await expect(scenes.getByText("Unlimited daily reviews")).toBeInViewport();
  await scenes.getByRole("button", { name: "Offline mode & sync" }).click();
  await expect(scenes.getByText("Offline mode & sync")).toBeInViewport();
  await expect(scenes.getByRole("button", { name: "Offline mode & sync" })).toHaveAttribute("aria-current", "true");
});

test("plans that fail to load can be asked for again", async ({ page }) => {
  const state = await mockBilling(page);
  state.prices = [];
  await page.goto("/billing?canceled=true&price=price_year");
  await page.getByRole("button", { name: "Go Fluent" }).click();
  await expect(page.getByRole("alert")).toContainText("load plans");
  state.prices = prices;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("radio", { name: /Yearly/ })).toBeChecked();
});

test("coming back from a payment confirms it and welcomes the learner", async ({ page }) => {
  const state = await mockBilling(page);
  state.grantOnConfirm = true;
  await page.goto("/billing?success=true&session_id=cs_test_1");
  await expect(page.getByText(/Welcome to Fluent/)).toBeVisible();
  await page.getByRole("link", { name: "Start learning" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(state.confirms[0]).toBe("cs_test_1");
});

test("a success address alone never shows Fluent", async ({ page }) => {
  await mockBilling(page);
  await page.goto("/billing?success=true");
  await expect(page.getByText("Checking your subscription")).toBeVisible();
  await expect(page.getByRole("button", { name: "Check again" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Manage Billing")).toHaveCount(0);
});

test("a failed renewal leads to Stripe, and Back leaves the button ready", async ({ page }) => {
  const state = await mockBilling(page);
  state.tier = "fluent";
  state.status = "past_due";
  await page.goto("/billing");
  await expect(page.getByRole("heading", { name: "Your payment didn’t go through" })).toBeVisible();
  await page.getByRole("button", { name: "Update payment details" }).click();
  await expect(page.getByText("Hosted checkout")).toBeVisible();

  state.tier = "free"; // The third retry failed meanwhile.
  await page.goBack({ waitUntil: "commit" });
  await expect(page.getByRole("heading", { name: "Fluent has ended" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Update payment details" })).toBeEnabled();
});
