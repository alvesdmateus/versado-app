import { expect, test, type Page } from "@playwright/test";
import { course, DAY, serve, SQUARE } from "./learn-server";

/**
 * The screens of the learning journey at every width it is used at, light and dark: nothing runs off the side,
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
];

/** What is wrong with the screen as it stands, in words; empty when nothing is. */
const faults = (page: Page, colours = true) =>
  page.evaluate((colours) => {
    const out: string[] = [];
    const name = (el: Element) => `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`;
    const seen = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest(".sr-only");
    };
    const wide = document.documentElement.scrollWidth - innerWidth;
    if (wide > 0) out.push(`the page is ${wide} px too wide`);

    for (const el of document.querySelectorAll<HTMLElement>("button, a[href], input, [role=switch], [role=radio]")) {
      if (!seen(el) || getComputedStyle(el).display === "inline") continue; // a link inside a sentence is as tall as its line
      const r = (el.closest("label") ?? el).getBoundingClientRect();
      // A target may reach past what is drawn (::before, or the row around it): press 21 px from its middle to find out.
      el.scrollIntoView({ block: "center", inline: "nearest" });
      const now = el.getBoundingClientRect();
      const [x, y] = [now.left + now.width / 2, now.top + now.height / 2];
      const hit = (dx: number, dy: number) => {
        const under = document.elementFromPoint(x + dx, y + dy);
        return !!under && (el.contains(under) || (!!el.closest("label") && el.closest("label")!.contains(under)));
      };
      const tall = r.height >= 43.5 || (hit(0, -21) && hit(0, 21));
      const broad = r.width >= 43.5 || (hit(-21, 0) && hit(21, 0));
      if (!tall || !broad) out.push(`${name(el)} is a ${Math.round(r.width)} x ${Math.round(r.height)} target`);
    }
    scrollTo(0, 0);

    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgba = (css: string): number[] => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = css;
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
      return [r!, g!, b!, a! / 255];
    };
    const over = (top: number[], under: number[]) => [0, 1, 2].map((i) => top[i]! * top[3]! + under[i]! * (1 - top[3]!)).concat(1);
    const behind = (el: Element | null): number[] => {
      if (!el) return rgba(getComputedStyle(document.body).backgroundColor);
      const own = rgba(getComputedStyle(el).backgroundColor);
      return own[3]! >= 0.99 ? own : over(own, behind(el.parentElement));
    };
    const light = (c: number[]) => {
      const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const checked = new Set<Element>();
    for (let node = words.nextNode(); node; node = words.nextNode()) {
      const el = node.parentElement!;
      if (!node.textContent!.trim() || checked.has(el) || !seen(el) || el.closest("svg, script, style")) continue;
      checked.add(el);
      const style = getComputedStyle(el);
      // A word that no longer fits its own box, unless it is meant to end in an ellipsis.
      const cut = style.overflowX !== "visible" && style.textOverflow !== "ellipsis" && style.webkitLineClamp === "none";
      if (cut && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) out.push(`${name(el)} is cut`);
      if (!colours || el.closest(":disabled, [aria-disabled=true]")) continue;
      const back = behind(el);
      const [a, b] = [light(over(rgba(style.color), back)), light(back)];
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const size = parseFloat(style.fontSize);
      const needed = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
      if (ratio < needed - 0.01) out.push(`${name(el)} has contrast ${ratio.toFixed(2)}`);
    }
    return [...new Set(out)];
  }, colours);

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
