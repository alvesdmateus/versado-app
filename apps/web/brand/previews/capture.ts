import { chromium } from "@playwright/test";

/**
 * Redraws the public pages' pictures from the real boards. With the dev server running:
 *   bun brand/previews/capture.ts http://localhost:5173
 * Set BROWSER_CHANNEL=chrome (or msedge) to use an installed browser instead of Playwright's own.
 */
const base = process.argv[2] ?? "http://localhost:5173";
const out = new URL("../../public/images/", import.meta.url);

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce" });

async function shoot(shot: string, theme: "light" | "dark") {
  await page.goto(`${base}/brand/previews/index.html?shot=${shot}&theme=${theme}`);
  const target = page.locator("#shot");
  await target.waitFor();
  await page.evaluate(() => document.fonts.ready);
  return target.screenshot();
}

for (const shot of ["home", "square-of-a-sum"]) await Bun.write(new URL(`previews/${shot}.png`, out), await shoot(shot, "light"));

// WebP, because these load inside the page: the browser itself converts them.
for (const shot of ["mathematics", "programming", "electronics", "artificial-intelligence"]) {
  for (const theme of ["light", "dark"] as const) {
    const png = (await shoot(shot, theme)).toString("base64");
    const webp = await page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const canvas = new OffscreenCanvas(image.width, image.height);
      canvas.getContext("2d")!.drawImage(image, 0, 0);
      const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.9 });
      return [...new Uint8Array(await blob.arrayBuffer())];
    }, png);
    await Bun.write(new URL(`landing/${shot}-${theme}.webp`, out), new Uint8Array(webp));
  }
}

await browser.close();
