import { expect, test, type Page } from "@playwright/test";
import { course, DAY, serve, SQUARE } from "./learn-server";
import { faults } from "./screen-faults";

/**
 * The screens of the learning journey, and the pages anyone can read, at every width, light and dark: nothing runs off the side,
 * no word is cut, every control is a 44 px target, text stands out from what is behind it, and the
 * keyboard always shows where it is. The lesson boards have their own checks (screen-shapes, short-phone).
 */
const SIZES = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
  { width: 844, height: 390 }, // a phone on its side
];

const path = `/tracks/${course.track.id}`;
const chapter = `${path}/chapters/${SQUARE.chapterId}`;
const lesson = `${chapter}/lessons/${SQUARE.id}`;
type Server = Awaited<ReturnType<typeof serve>>;

/** Puts the square lesson at a stage, as if the learner had come back to it. */
const at = (stage: 1 | 2 | 3 | 4) => (server: Server) =>
  server.repos.progress.save({
    userId: "u", moduleId: SQUARE.id, stage, predictionAttempts: stage === 4 ? 1 : 0, predictionCorrect: stage === 4 ? 1 : 0, completedAt: null,
    easeFactor: 2.5, interval: 0, repetitions: 0, nextReviewAt: null, lastReviewedAt: null,
  });
const due = async (server: Server) => {
  await at(4)(server);
  const row = (await server.stored())!;
  await server.repos.progress.save({ ...row, completedAt: new Date(Date.now() - 2 * DAY), nextReviewAt: new Date(Date.now() - DAY) });
};

/** Lessons in every state the understanding page tells apart, in two chapters. */
const checks = async ({ repos }: Server) => {
  const day = (n: number) => new Date(Date.now() + n * DAY);
  const lessons = course.modules.filter((m) => m.status === "published");
  const rows = [
    { repetitions: 3, interval: 15, lastReviewedAt: day(-2), nextReviewAt: day(13) },
    { repetitions: 0, interval: 1, lastReviewedAt: day(-3), nextReviewAt: day(-2), easeFactor: 1.7 },
    { repetitions: 0, interval: 1, lastReviewedAt: day(0), nextReviewAt: day(1), easeFactor: 1.7 },
    { repetitions: 1, interval: 1, lastReviewedAt: day(-1), nextReviewAt: day(-0.1) },
    { nextReviewAt: day(1) },
    { stage: 2 as const, completedAt: null },
  ];
  const row = {
    userId: "u", stage: 4 as const, predictionAttempts: 1, predictionCorrect: 1, completedAt: day(-20),
    easeFactor: 2.5, interval: 0, repetitions: 0, nextReviewAt: null, lastReviewedAt: null,
  };
  const other = lessons.find((m) => m.chapterId !== lessons[0]!.chapterId)!;
  for (const [i, over] of rows.entries()) await repos.progress.save({ ...row, ...over, moduleId: lessons[i]!.id });
  await repos.progress.save({ ...row, ...rows[1]!, moduleId: other.id });
};

const SCREENS: { name: string; url: string; ready: string; before?: (server: Server) => Promise<void>; then?: (page: Page) => Promise<void> }[] = [
  { name: "Learn", url: "/", ready: course.track.title },
  { name: "course", url: path, ready: course.track.title },
  { name: "chapter", url: chapter, ready: SQUARE.title },
  { name: "lesson, watching", url: lesson, ready: SQUARE.spec.stage1Anchoring.caption, before: at(1) },
  { name: "lesson, exploring", url: lesson, ready: SQUARE.spec.stage2Exploration.first!.prompt, before: at(2) },
  { name: "lesson, predicting", url: lesson, ready: SQUARE.spec.stage3Prediction.challengePrompt, before: at(3) },
  { name: "lesson, written down", url: lesson, ready: SQUARE.spec.stage4Formalization.caption, before: at(4) },
  { name: "review", url: "/review", ready: SQUARE.spec.retentionHooks.spacedReviewPrompt, before: due },
  { name: "review, nothing due", url: "/review", ready: "Nothing due" },
  { name: "profile", url: "/profile", ready: "Reduce motion" },
  {
    name: "understanding", url: "/profile/understanding", ready: "Your understanding", before: checks,
    then: async (page) => {
      for (const chapter of await page.locator("button[aria-expanded]").all()) await chapter.click();
    },
  },
  { name: "understanding, nothing opened", url: "/profile/understanding", ready: "Nothing to score yet", before: async (server) => void (server.learner = "new") },
  { name: "privacy", url: "/privacy", ready: "Your rights" },
  { name: "terms", url: "/terms", ready: "Terms of Service" },
];

for (const screen of SCREENS) {
  const open = async (page: Page) => {
    const server = await serve(page);
    await screen.before?.(server);
    await page.goto(screen.url);
    // The lesson keeps every prompt's height reserved with hidden copies, so its text alone is not proof.
    await expect(page.getByRole("heading", { name: screen.ready }).or(page.getByText(screen.ready)).filter({ visible: true }).first()).toBeVisible();
    await screen.then?.(page);
  };

  test(`${screen.name}: fits, reads and can be pressed at every size, light and dark`, async ({ page }) => {
    await open(page);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      for (const size of SIZES) {
        await page.setViewportSize(size);
        await expect.poll(() => faults(page), { message: `${colorScheme}, ${size.width} x ${size.height}` }).toEqual([]);
      }
    }
  });

  test(`${screen.name}: nothing is cut when text is twice as large`, async ({ page }) => {
    await open(page);
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    for (const size of SIZES.slice(0, 2)) {
      await page.setViewportSize(size);
      await expect.poll(() => faults(page, false), { message: `${size.width} x ${size.height}` }).toEqual([]);
    }
  });

  test(`${screen.name}: the keyboard reaches every control and shows where it is`, async ({ page }) => {
    test.setTimeout(90_000);
    await open(page);
    await page.setViewportSize(SIZES[1]!);
    await page.waitForLoadState("networkidle"); // Settings that arrive late bring more controls.
    // Every control in sight, named once; a group of radios is one stop, whichever of them is picked.
    const all = await page.evaluate(() => {
      const names: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [role=slider], [role=switch], [role=radio]")) {
        const r = el.getBoundingClientRect();
        if (el.matches(":disabled, [aria-disabled=true], [inert] *") || r.width <= 1 || !el.checkVisibility({ visibilityProperty: true })) continue;
        const group = el.matches("[role=radio], input[type=radio]") ? el.closest("[role=radiogroup], fieldset") ?? el.parentElement! : null;
        el.dataset.stop = group ? (group.dataset.group ??= `group ${names.length}`) : `${names.length} ${el.tagName} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`;
        if (!names.includes(el.dataset.stop)) names.push(el.dataset.stop);
      }
      return names;
    });
    const reached = new Set<string>();
    const unseen: string[] = [];
    for (let i = 0; i < all.length + 15 && reached.size < all.length; i++) {
      await page.keyboard.press("Tab");
      const box = await page.evaluate(async () => {
        const el = document.activeElement as HTMLElement;
        // The page may scroll to the control first: wait until it lies still.
        for (let y = NaN, still = 0; still < 3; ) {
          await new Promise((next) => setTimeout(next, 50));
          const now = el.getBoundingClientRect().y;
          still = now === y ? still + 1 : 0;
          y = now;
        }
        const r = el.getBoundingClientRect();
        return { stop: el.dataset.stop, x: r.x - 8, y: r.y - 8, width: r.width + 16, height: r.height + 16 };
      });
      if (!box.stop || reached.has(box.stop)) continue;
      reached.add(box.stop);
      // Compare pictures with and without the focus: a ring may be drawn on the control, its thumb or the box around it.
      const [x, y] = [Math.max(0, box.x), Math.max(0, box.y)];
      const clip = { x, y, width: Math.min(SIZES[1]!.width, box.x + box.width) - x, height: Math.min(SIZES[1]!.height, box.y + box.height) - y };
      if (clip.width <= 0 || clip.height <= 0) {
        unseen.push(`${box.stop} is off the screen`);
        continue;
      }
      const picture = async () => (await page.waitForTimeout(200), page.screenshot({ clip }));
      const focused = await picture();
      await page.evaluate(() => (document.activeElement as HTMLElement).blur()); // Tab goes on from here all the same.
      if (focused.equals(await picture())) unseen.push(`${box.stop} at ${Math.round(box.x)}, ${Math.round(box.y)}`);
    }
    expect(all.length).toBeGreaterThan(1);
    expect(all.filter((name) => !reached.has(name)), "not reached").toEqual([]);
    expect(unseen, "focus not shown").toEqual([]);
  });
}
