import { expect, test, type Page } from "@playwright/test";
import { lessons, stub, url } from "./stub-api";

/**
 * On a short screen nothing may trap a finger: the study introduction keeps its buttons in reach, a long
 * answer scrolls, and a swipe over a lesson's board scrolls the page while its handles still drag.
 * Only real touches show this: the browser decides who gets the gesture, and Chrome ignores `touch-action`
 * on the parts of an SVG, so styles alone look right while the page steals the drag.
 */
test.use({ hasTouch: true, isMobile: true });

const LANDSCAPE = { width: 800, height: 360 };
/** Half of an upright phone's screen: too narrow for a board beside its words, so the lesson still scrolls. */
const SPLIT = { width: 400, height: 360 };
const PORTRAIT = { width: 390, height: 844 };

type Point = { x: number; y: number };

/** One finger: down at `from`, across to `to`, a rest, up. Without the rest it is a fling, and the browser drops the next tap. */
async function swipe(page: Page, from: Point, to: Point) {
  const client = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: Point[]) =>
    client.send("Input.dispatchTouchEvent", { type, touchPoints });
  await send("touchStart", [from]);
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    await send("touchMove", [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }]);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(120);
  await send("touchMove", [to]);
  await send("touchEnd", []);
  await client.detach();
}

const card = (id: string, front: string, back: string) => ({
  progress: {
    id: `p-${id}`, userId: "u", cardId: id, deckId: "d1", status: "review", version: 1, lastReviewedAt: null,
    dueDate: "2026-01-01T00:00:00.000Z", easeFactor: 2.5, interval: 6, repetitions: 2,
  },
  flashcard: { id, deckId: "d1", front, back, tags: [] },
});

async function openStudy(page: Page, { front = "one?", back = "one!", introSeen = false } = {}) {
  await stub(page);
  await page.route("**/api/study/decks/d1/due", (route) =>
    route.fulfill({
      json: [card("one", front, back)],
      headers: { "access-control-allow-origin": route.request().headers().origin ?? "*", "access-control-allow-credentials": "true" },
    })
  );
  if (introSeen) await page.addInitScript(() => localStorage.setItem("versado:study-onboard-seen", "true"));
}

for (const size of [LANDSCAPE, { width: 360, height: 640 }, PORTRAIT]) {
  test(`study introduction: every button and word is in reach at ${size.width} x ${size.height}`, async ({ page }) => {
    await openStudy(page);
    await page.setViewportSize(size);
    await page.goto("/study/d1");
    const skip = page.getByRole("button", { name: "Skip" });
    const next = page.getByRole("button", { name: "Next" });

    for (const lastWords of ["Tap the card to reveal", "Swipe up"]) {
      await expect(skip).toBeInViewport({ ratio: 1 });
      await expect(next).toBeInViewport({ ratio: 1 });
      const words = page.getByText(lastWords);
      for (let i = 0; i < 4; i++) await swipe(page, { x: size.width / 2, y: 150 }, { x: size.width / 2, y: 30 });
      await expect(words).toBeInViewport({ ratio: 1 });
      await next.tap();
    }
    await page.getByRole("button", { name: "Start Studying" }).tap();
    await expect(page.getByText("one?")).toBeVisible();
  });
}

test("study introduction: Skip leaves it on a short screen", async ({ page }) => {
  await openStudy(page);
  await page.setViewportSize(LANDSCAPE);
  await page.goto("/study/d1");
  await expect(page.getByRole("button", { name: "Skip" })).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Skip" }).tap();
  await expect(page.getByText("one?")).toBeVisible();
});

test("a long answer that fits in portrait scrolls by touch once the phone is turned", async ({ page }) => {
  await openStudy(page, {
    front: "A long question. ".repeat(24),
    back: "A long answer keeps going for a while. ".repeat(11),
    introSeen: true,
  });
  await page.setViewportSize(PORTRAIT);
  await page.goto("/study/d1");
  // A tap that comes right after a new card is ignored on purpose, so try until it turns
  await expect(async () => {
    const show = page.getByRole("button", { name: "Show answer" });
    if (await show.isVisible()) await show.tap();
    await expect(page.getByRole("group")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const answer = page.getByText("A long answer");
  const hidden = () => answer.evaluate((el) => el.scrollHeight - el.clientHeight);
  await expect.poll(hidden).toBe(0);

  await page.setViewportSize(LANDSCAPE);
  await expect.poll(hidden).toBeGreaterThan(0);
  await expect(answer).toHaveCSS("touch-action", "pan-y");
  await answer.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(100); // the browser takes the new layout to its touch thread
  const box = (await answer.boundingBox())!;
  const x = box.x + box.width / 2;
  await swipe(page, { x, y: box.y + 130 }, { x, y: box.y + 20 });
  expect(await answer.evaluate((el) => el.scrollTop)).toBeGreaterThan(40);
  // The finger scrolled; it did not rate the card
  await expect(page.getByRole("group")).toBeVisible();
});

/** One lesson per way a board takes the finger. */
const BOARDS = {
  "rails and a grip": "math-vector-01",
  "a curve to drag": "math-quad-shape-01",
  "a ring to drag": "math-trig-sincos-01",
  "tiles to drag": "math-factoring-01",
  "numbers in code": "py-update-01",
  "a breadboard": "el-strips-01",
};

const HELD = ".gb-rail:not([data-locked]), .gb-handle:not([role=button], [data-bb-tap])";
const scrolled = (page: Page) => page.evaluate(() => Math.round(scrollY));
const board = (page: Page) => page.locator("svg.select-none").first();

async function openLesson(page: Page, id: string, stage: number) {
  await stub(page, {}, stage);
  await page.setViewportSize(SPLIT);
  await page.goto(url(lessons.find((m) => m.id === id)!));
  await expect(page.locator("footer")).toBeVisible();
  await expect(board(page)).toBeVisible();
}

/** The middle one of the board's visible spots that no rail or handle is near, or of those on one `part` of it. */
const emptySpot = (page: Page, part = "svg.select-none") =>
  page.evaluate((part) => {
    const box = document.querySelector("svg.select-none")!.getBoundingClientRect();
    const free = (x: number, y: number) => {
      const el = document.elementFromPoint(x, y);
      return !!el?.closest(part) && !el.closest(".gb-rail, .gb-handle");
    };
    const spots: { x: number; y: number }[] = [];
    for (let y = Math.max(box.top, 0) + 12; y < innerHeight; y += 6)
      for (let x = box.left + 12; x < box.right - 12; x += 6)
        if ([-10, 0, 10].every((d) => free(x + d, y) && free(x, y + d))) spots.push({ x, y });
    return spots[Math.floor(spots.length / 2)]!;
  }, part);

for (const [kind, id] of Object.entries(BOARDS)) {
  test(`a board with ${kind}: its empty part scrolls the page, its handles still drag`, async ({ page }) => {
    await openLesson(page, id, 2);
    const drawing = () => board(page).innerHTML();

    const spot = await emptySpot(page);
    const start = await drawing();
    await swipe(page, spot, { x: spot.x, y: spot.y - 90 });
    expect(await scrolled(page)).toBeGreaterThan(50);
    expect(await drawing()).toBe(start);

    const held = board(page).locator(HELD);
    expect(await held.count()).toBeGreaterThan(0);
    for (let i = 0; i < (await held.count()); i++) {
      const grip = await held.nth(i).evaluate((el) => {
        el.scrollIntoView({ block: "center" });
        const box = el.getBoundingClientRect();
        for (let y = box.top + box.height / 2; y < box.bottom; y += 4)
          for (let x = box.left + 4; x < box.right; x += 4)
            // Well inside: a finger on the last pixel may land beside it
            if ([-5, 0, 5].every((d) => el.contains(document.elementFromPoint(x + d, y)) && el.contains(document.elementFromPoint(x, y + d)))) return { x, y };
        return null; // wholly under another handle
      });
      if (!grip) continue;
      const [before, at] = [await drawing(), await scrolled(page)];
      // Up and right, else down and left: a value already at its limit only moves one way
      let moved = false;
      for (const [dx, dy] of [[45, -60], [-45, 60]] as const) {
        await swipe(page, grip, { x: grip.x + dx, y: grip.y + dy });
        expect(await scrolled(page), `handle ${i} scrolled the page`).toBe(at);
        moved ||= (await drawing()) !== before;
        if (moved) break;
      }
      expect(moved, `handle ${i} did not move`).toBe(true);
    }
  });
}

/** Where a tap shades a side: the plane itself. The margin beside it takes no tap. */
const PLANE = 'svg.select-none rect[style*="pointer"]';

test("a side of a line is shaded by a tap, never by a swipe that scrolls", async ({ page }) => {
  await openLesson(page, "math-linear-inequality-01", 3);
  const picked = () => page.getByRole("radio").evaluateAll((all) => all.map((el) => el.getAttribute("aria-checked")).join());
  const start = await picked();
  const spot = await emptySpot(page, PLANE);
  await swipe(page, spot, { x: spot.x, y: spot.y - 90 });
  expect(await scrolled(page)).toBeGreaterThan(50);
  expect(await picked()).toBe(start);
  const side = await emptySpot(page, PLANE);
  await page.touchscreen.tap(side.x, side.y);
  await expect.poll(picked).not.toBe(start);
});
