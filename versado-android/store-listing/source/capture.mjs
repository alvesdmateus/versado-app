// Step 1 of 2: photographs the running app as the demo learner into shots/<device>/<lang>-<n>-<name>.png.
//   node capture.mjs                    every device
//   node capture.mjs phone tablet-10    only these
// Every screen is the real app in a state a learner can reach; nothing is mocked. See ../README.md.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { DATABASE_URL, API_URL, DEMO, seedDemo } from "./demo-account.mjs";

const require = createRequire(new URL("../../../apps/api/package.json", import.meta.url));
const postgres = require("postgres");
const WEB_URL = process.env.WEB_URL ?? "http://localhost:5191";
const OUT = fileURLToPath(new URL("./shots/", import.meta.url));
const EXPLORE = "math-quad-vertex-01";
const PREDICT = "py-update-01";
const FORMALIZE = "math-binomial-square-01";

/** CSS size and scale of each device type Google Play shows. `hub` trims the hub so no heading is cut by the bar. */
const DEVICES = {
  // Taller than 700 px: below that the app switches to its short-phone layout.
  phone: { width: 390, height: 702, hub: 688, scale: 3, touch: true },
  "tablet-7": { width: 600, height: 960, scale: 2.1, touch: true },
  "tablet-10": { width: 768, height: 1024, scale: 2.2, touch: true },
  chromebook: { width: 1120, height: 768, scale: 2, touch: false },
};
const wanted = process.argv.slice(2);
for (const d of wanted) if (!DEVICES[d]) throw new Error(`unknown device ${d}; use ${Object.keys(DEVICES).join(", ")}`);

const sql = postgres(DATABASE_URL, { max: 1 });
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

/** Reopens a finished lesson at a stage, the way a learner resumes one left half way. */
const resumeAt = (userId, lesson, stage) => sql`
  update module_progress set stage = ${stage}, completed_at = null, next_review_at = null, prediction_correct = ${stage > 3 ? 1 : 0}
  where user_id = ${userId} and module_id = ${lesson}`;

/** Drags an axis rail's thumb until it reads `goal`; leaves the pointer down when `hold` is set. */
async function drag(page, axis, goal, hold = false) {
  const rail = page.locator(`[role="slider"][aria-orientation="${axis === "y" ? "vertical" : "horizontal"}"]`).first();
  const thumb = await rail.locator("circle").last().boundingBox();
  let x = thumb.x + thumb.width / 2, y = thumb.y + thumb.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  const now = async () => Number(await rail.getAttribute("aria-valuenow"));
  const [min, max] = await Promise.all(["aria-valuemin", "aria-valuemax"].map(async (a) => Number(await rail.getAttribute(a))));
  const line = await rail.locator('line[stroke="transparent"]').boundingBox();
  const pxPerUnit = (axis === "y" ? line.height : line.width) / (max - min);
  for (let i = 0; i < 20 && (await now()) !== goal; i++) {
    const delta = (goal - (await now())) * pxPerUnit;
    if (axis === "y") y -= delta; else x += delta;
    await page.mouse.move(x, y, { steps: 4 });
    await page.waitForTimeout(80);
  }
  if ((await now()) !== goal) throw new Error(`rail stopped at ${await now()}, wanted ${goal}`);
  if (!hold) await page.mouse.up();
}

try {
  for (const [device, size] of Object.entries(DEVICES).filter(([d]) => !wanted.length || wanted.includes(d))) for (const lang of ["en", "pt"]) {
    mkdirSync(`${OUT}${device}`, { recursive: true });
    const { userId } = await seedDemo();
    await sql`update users set preferences = preferences || ${sql.json({ nativeLanguage: lang })} where id = ${userId}`;
    const ctx = await browser.newContext({
      viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.scale, isMobile: size.touch, hasTouch: size.touch,
      colorScheme: "light", locale: lang === "pt" ? "pt-BR" : "en-US",
    });
    await ctx.addInitScript((l) => localStorage.setItem("i18nextLng", l), lang);
    const login = await ctx.request.post(`${API_URL}/auth/login`, { data: { email: DEMO.email, password: DEMO.password } });
    if (!login.ok()) throw new Error(`login: ${login.status()}`);
    const page = await ctx.newPage();
    const open = async (path, ready) => {
      await page.goto(WEB_URL + path, { waitUntil: "domcontentloaded", timeout: 180000 }); // a cold dev server is slow
      await page.locator(ready).first().waitFor({ timeout: 180000 });
      await page.waitForTimeout(1500); // springs settle, fonts load
    };
    const shot = async (name) => {
      await page.screenshot({ path: `${OUT}${device}/${lang}-${name}.png` });
      console.log(`${device}/${lang}-${name}`);
    };

    if (size.hub) await page.setViewportSize({ width: size.width, height: size.hub });
    await open("/", "h3");
    await shot("1-hub");
    await page.setViewportSize({ width: size.width, height: size.height });

    await open("/review", '[role="slider"]');
    await drag(page, "y", 5);
    await page.waitForTimeout(500);
    await shot("5-review");

    await resumeAt(userId, EXPLORE, 2);
    await open(`/learn/${EXPLORE}`, '[role="slider"]');
    await drag(page, "x", 1);
    await drag(page, "y", 2, true);
    await page.waitForTimeout(400);
    await shot("2-explore");
    await page.mouse.up();

    await resumeAt(userId, PREDICT, 3);
    await open(`/learn/${PREDICT}`, '[role="radio"]');
    await page.getByRole("radio", { name: "11" }).click();
    await page.waitForTimeout(500);
    await shot("3-predict");

    await resumeAt(userId, FORMALIZE, 4);
    await open(`/learn/${FORMALIZE}`, "h1"); // the splash and the spinner have no heading
    await shot("4-formalize");
    await ctx.close();
  }
} finally {
  await browser.close();
  await sql.end();
}
