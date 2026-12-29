import { expect, test, type Page } from "@playwright/test";
import { lessons, stub, url } from "./stub-api";

/**
 * Practice where the learner puts pieces into blanks: values in a line of code, lines in a program.
 * Real touches, because the piece travels over the board while the browser would rather scroll the page.
 */
test.use({ hasTouch: true, isMobile: true });

const slot = (page: Page, name: string) => page.locator(`[data-slot="${name}"]`);
/** The lesson keeps unseen copies of every tray to measure their height: only the one on screen counts. */
const piece = (page: Page, text: string) => page.locator(".gb-piece:visible", { hasText: new RegExp(`^${text}$`) });
const middle = async (el: ReturnType<Page["locator"]>) => {
  const box = (await el.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  const client = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { x: number; y: number }[]) =>
    client.send("Input.dispatchTouchEvent", { type, touchPoints });
  await send("touchStart", [from]);
  for (let i = 1; i <= 10; i++) {
    await send("touchMove", [{ x: from.x + ((to.x - from.x) * i) / 10, y: from.y + ((to.y - from.y) * i) / 10 }]);
    await page.waitForTimeout(16);
  }
  // Set the piece down: a finger lifted at full speed is a flick, and Chromium spends the next tap on stopping it.
  await page.waitForTimeout(100);
  await send("touchEnd", []);
  await client.detach();
}

/** The main button ignores taps for 400 ms after its action changes (`useTapGuard`), and a test is faster than a finger. */
async function tapMain(page: Page, name: string) {
  const button = page.getByRole("button", { name });
  await expect(button).toBeEnabled();
  await page.waitForTimeout(500);
  await button.tap();
}

/** Opens a lesson's practice at its first item the learner answers. */
async function openPractice(page: Page, id: string) {
  await stub(page, {}, 4);
  await page.goto(url(lessons.find((m) => m.id === id)!));
  await tapMain(page, "Practice");
  const next = page.getByRole("button", { name: /^(Next step|Continue)$/ });
  await expect(async () => {
    if (await next.isEnabled({ timeout: 300 }).catch(() => false)) await next.tap();
    await expect(page.locator(".gb-piece:visible").first()).toBeVisible({ timeout: 300 });
  }).toPass();
}

test("a value is dragged into its blank, taken back with a tap, and run", async ({ page }) => {
  await openPractice(page, "py-variable-01");
  const check = page.getByRole("button", { name: "Check" });
  // Line 1 is set by the task: only line 2 is a blank.
  await expect(page.locator("[data-slot]")).toHaveCount(1);
  await expect(check).toBeDisabled();
  await expect(check).toBeInViewport({ ratio: 1 });

  await drag(page, await middle(piece(page, "12")), await middle(slot(page, "second")));
  await expect(page.getByRole("button", { name: "12, placed in Line 2 value" })).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(check).toBeEnabled();
  await tapMain(page, "Check");
  await expect(page.getByRole("button", { name: "Check again" })).toBeVisible();

  await page.touchscreen.tap(...(Object.values(await middle(slot(page, "second"))) as [number, number]));
  await expect(page.getByRole("button", { name: "12", exact: true })).toBeVisible();
  await piece(page, "5").tap();
  await tapMain(page, "Check");
  await expect(page.getByRole("button", { name: "Next exercise" })).toBeVisible();
});

test("a piece dropped away from every blank goes back to the tray", async ({ page }) => {
  await openPractice(page, "py-variable-01");
  const from = await middle(piece(page, "5"));
  await drag(page, from, { x: from.x, y: from.y + 60 });
  await expect(page.getByRole("button", { name: "5", exact: true })).toHaveAttribute("aria-pressed", "false");
});

test("the lines of a swap are put in order", async ({ page }) => {
  await openPractice(page, "py-swap-01");
  await expect(page.locator("[data-slot]")).toHaveCount(2);
  // b = t first: t is still empty, so Python stops there.
  for (const line of ["b = t", "a = b"]) await piece(page, line).tap();
  await tapMain(page, "Check");
  await expect(page.getByText("reads t while it is still empty").locator("visible=true")).toBeVisible();
  await expect(page.getByText("NameError")).toBeVisible();

  for (const line of ["b = t", "a = b"]) await piece(page, line).tap();
  await drag(page, await middle(piece(page, "t = a")), await middle(slot(page, "line3")));
  await piece(page, "a = b").tap();
  await tapMain(page, "Check");
  await expect(page.getByRole("button", { name: "Finish" })).toBeVisible();
});

test("the keyboard places and takes back pieces", async ({ page }) => {
  await openPractice(page, "py-variable-01");
  await piece(page, "5").focus();
  await page.keyboard.press("Enter");
  await expect(piece(page, "5")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Space");
  await expect(piece(page, "5")).toHaveAttribute("aria-pressed", "false");
});
