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

const SCREENS: { name: string; url: string; ready: string; before?: (server: Server) => Promise<void> }[] = [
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
    await open(page);
    await page.setViewportSize(SIZES[1]!);
    const steps: { name: string; shown: boolean; inView: boolean }[] = [];
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press("Tab");
      const step = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body || (el as HTMLElement).dataset.visited) return null;
        (el as HTMLElement).dataset.visited = "yes";
        const ring = (e: Element | null) => {
          if (!e) return false;
          const s = getComputedStyle(e);
          return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2) || s.boxShadow !== "none";
        };
        const r = el.getBoundingClientRect();
        return {
          name: `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`,
          // The ring may be drawn on the thumb or the box around the control instead.
          shown: ring(el) || ring(el.parentElement) || [...el.querySelectorAll("*")].some(ring) || el.matches("input[type=range]"),
          inView: r.bottom > 0 && r.top < innerHeight,
        };
      });
      if (!step) break;
      steps.push(step);
    }
    expect(steps.length).toBeGreaterThan(1);
    expect(steps.filter((s) => !s.shown || !s.inView)).toEqual([]);
  });
}
