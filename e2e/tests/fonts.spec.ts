import { test, expect } from "@playwright/test";

/** Fonts come from Versado itself: a first visit needs no other site, and text is in Figtree from the start. */
test("the first screen loads its font from Versado only", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  // Signed out, whether or not the API runs.
  await page.route(/\/auth\/refresh$/, (route) =>
    route.fulfill({
      status: 401,
      headers: { "access-control-allow-origin": "http://localhost:5173", "access-control-allow-credentials": "true" },
      json: { error: "signed out" },
    })
  );
  await page.goto("/login");
  await expect(page.getByRole("button").first()).toBeVisible();
  // The accented letters of the five languages, in every weight.
  await page.evaluate(async () => {
    for (const weight of [400, 500, 600, 700, 800]) {
      const p = document.body.appendChild(document.createElement("p"));
      p.style.fontWeight = String(weight);
      p.textContent = "áàâãçéèêëíîïñóôõöúùûüÿßæœ ÁÀÂÃÇÉÊÍÑÓÔÕÖÚÜŒ ¿¡«»„“”’–…€";
    }
    document.body.getBoundingClientRect();
    await document.fonts.ready;
  });

  expect(asked.filter((url) => /fonts\.(googleapis|gstatic)\.com/.test(url))).toEqual([]);
  const fonts = new Set(asked.filter((url) => /\.woff2(\?|$)/.test(url)).map((url) => url.split("?")[0]));
  expect([...fonts]).toEqual([expect.stringMatching(/^http:\/\/localhost:5173\/.*\/figtree-latin\.woff2$/)]);
});
