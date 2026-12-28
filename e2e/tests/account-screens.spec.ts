import { expect, test } from "@playwright/test";
import { registerUser } from "./helpers";
import { faults } from "./screen-faults";

/**
 * The screens around the lessons (sign-in, flashcards, Profile, Fluent, the first run) with the real API and a
 * learner who has decks: at phone, tablet and desktop width, light and dark, nothing runs off the side, no
 * word is cut, every control is a 44 px target and text stands out. German has the longest words. The learning screens are in every-screen.
 */
const API = "http://localhost:3000";
const WIDTHS = [320, 768, 1440];

for (const language of ["en", "de"]) {
  test(`the screens around the lessons hold at every width, light and dark (${language})`, async ({ page, request }) => {
    test.setTimeout(150_000);
    const user = await registerUser(request, { displayName: "Ana Souza" });
    const headers = { Authorization: `Bearer ${user.accessToken}` };
    const post = async (path: string, data: object) => {
      const reply = await request.post(API + path, { headers, data });
      expect(reply.ok(), path).toBe(true);
      return reply.json();
    };
    await request.patch(`${API}/api/profile/preferences`, { headers, data: { onboardingCompleted: true, activeLearningTrackId: "mathematics", nativeLanguage: language } });
    const deck = await post("/api/decks", { name: "Cell biology", description: "Organelles and what they do", tags: ["biology"] });
    await post("/api/decks", { name: "Portuguese verbs", tags: ["language"] });
    await post("/api/flashcards/batch", { deckId: deck.id, cards: [{ front: "What does a ribosome build?", back: "Proteins" }, { front: "Where is DNA kept?", back: "In the nucleus" }] });
    const [card] = await (await request.get(`${API}/api/study/decks/${deck.id}/due`, { headers })).json();
    const session = await post("/api/study/sessions", { deckId: deck.id });
    await post("/api/study/review", { progressId: card.progress.id, sessionId: session.id, rating: 3, responseTimeMs: 3000 });
    await request.patch(`${API}/api/study/sessions/${session.id}/end`, { headers });

    await page.addInitScript((lng) => {
      localStorage.setItem("i18nextLng", lng);
      // A colour still fading from the last theme is not the colour a learner reads.
      const still = () => document.head.append(Object.assign(document.createElement("style"), { textContent: "* { transition: none !important }" }));
      document.addEventListener("DOMContentLoaded", still);
    }, language);

    const check = async (path: string) => {
      await page.goto(path, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading").or(page.getByRole("button")).filter({ visible: true }).first()).toBeVisible();
      expect(new URL(page.url()).pathname, "sent to another page").toBe(path);
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ reducedMotion: "reduce", colorScheme });
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 800 });
          await expect.poll(() => faults(page), { message: `${path}, ${colorScheme}, ${width} px` }).toEqual([]);
        }
      }
    };

    for (const path of ["/auth/login", "/auth/register", "/auth/forgot-password", "/"]) await check(path);

    await page.goto("/auth/login");
    await page.locator("input[type=email]").fill(user.email);
    await page.locator("input[type=password]").fill(user.password);
    await page.keyboard.press("Enter");
    await page.waitForURL((url) => url.pathname === "/");
    for (const path of ["/flashcards", "/decks", `/decks/${deck.id}`, `/study/${deck.id}`, "/history", "/stats", "/discover", "/community", "/profile", "/fluent", "/select-track", "/onboarding", "/nowhere"]) {
      await check(path);
    }
  });
}
