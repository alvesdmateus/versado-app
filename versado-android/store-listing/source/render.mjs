// Step 2 of 2: renders every store graphic and app icon from its source. See ../README.md.
//   node render.mjs          feature graphics, phone screenshots and the store icon
//   node render.mjs --icons  also the PWA and Android launcher icons, from apps/web/brand/
import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const REPO = "../../../";
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

async function frame(url, width, height, out) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(url);
  await page.evaluate(() => window.__ready);
  const loaded = await page.evaluate(() => [...document.fonts].some((f) => f.family.includes("Figtree") && f.status === "loaded"));
  if (!loaded && !url.includes("large.html")) throw new Error("Figtree did not load; the headline would fall back to a system font");
  await page.screenshot({ path: at(out) }); // opaque page → 24-bit PNG, no alpha
  await page.close();
  console.log(out);
}

/** SVG → PNG at `size`, drawn on a canvas so the file is always 32-bit RGBA. */
async function icon(svg, size, out) {
  const page = await browser.newPage();
  const src = `data:image/svg+xml;base64,${readFileSync(at(REPO + "apps/web/brand/" + svg)).toString("base64")}`;
  const data = await page.evaluate(async ([src, size]) => {
    const img = new Image(size, size);
    img.src = src;
    await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: size, height: size });
    c.getContext("2d").drawImage(img, 0, 0, size, size);
    return c.toDataURL("image/png").split(",")[1];
  }, [src, size]);
  writeFileSync(at(out), Buffer.from(data, "base64"));
  await page.close();
  console.log(out);
}

/** 16:9 or 9:16, the two shapes Google takes for large screens. */
const LARGE = [["tablet-7", 1440, 2560], ["tablet-10", 1800, 3200], ["chromebook", 2560, 1440]];
const FOLDER = { en: "en-US", pt: "pt-BR" };
for (const lang of ["en", "pt"]) {
  await frame(new URL(`feature.html?lang=${lang}`, import.meta.url).href, 1024, 500, `../${FOLDER[lang]}/feature-graphic.png`);
  for (let n = 1; n <= 5; n++) {
    await frame(new URL(`phone.html?lang=${lang}&n=${n}`, import.meta.url).href, 1080, 1920, `../${FOLDER[lang]}/phone-${n}.png`);
    for (const [device, w, h] of LARGE)
      await frame(new URL(`large.html?device=${device}&lang=${lang}&n=${n}`, import.meta.url).href, w, h, `../${FOLDER[lang]}/${device}-${n}.png`);
  }
}
await icon("versado-icon-square.svg", 512, "../../store_icon.png");

if (process.argv.includes("--icons")) {
  const pub = REPO + "apps/web/public/", res = "../../app/src/main/res/";
  await icon("versado-icon.svg", 192, pub + "pwa-192x192.png");
  await icon("versado-icon.svg", 512, pub + "pwa-512x512.png");
  await icon("versado-icon-square.svg", 512, pub + "pwa-maskable-512x512.png");
  await icon("versado-icon-square.svg", 180, pub + "apple-touch-icon-180x180.png");
  const DENSITY = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(DENSITY)) {
    await icon("versado-icon.svg", 48 * k, `${res}mipmap-${d}/ic_launcher.png`);
    await icon("versado-icon-square.svg", Math.round(82 * k), `${res}mipmap-${d}/ic_maskable.png`);
  }
}
await browser.close();
