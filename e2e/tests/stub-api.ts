import type { Page } from "@playwright/test";
import { loadLearningContent } from "../../apps/api/src/content";

export const PHONE = { width: 360, height: 640 };
export const lessons = loadLearningContent().flatMap((course) => {
  const open = new Set(course.chapters.filter((c) => c.status === "published").map((c) => c.id));
  return course.modules.filter((m) => m.status === "published" && open.has(m.chapterId));
});
export type Lesson = (typeof lessons)[number];
export const url = (m: Lesson) => `/tracks/${m.trackId}/chapters/${m.chapterId}/lessons/${m.id}`;

const progress = {
  userId: "u", stage: 3, predictionAttempts: 0, predictionCorrect: 0, completedAt: null,
  easeFactor: 2.5, interval: 0, repetitions: 0, nextReviewAt: null, lastReviewedAt: null,
};

/** Signed in, every lesson at its prediction gate (or at `stage`; 4 is past the gate); `due` picks the one check the review tab shows. */
export async function stub(page: Page, due: { current?: Lesson } = {}, stage = 3) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize(PHONE);
  await page.route(/\.woff2(\?|$)/, (route) => route.abort());
  const reply = (path: string) => {
    if (path === "/auth/refresh") return { accessToken: "stub" };
    if (path === "/auth/me") return { id: "u", email: "u@example.com", displayName: "U", tier: "free", emailVerified: true, preferences: {} };
    if (path === "/api/learn/reviews/due") return { reviews: due.current ? [{ module: due.current, progress }] : [], nextReviewAt: null };
    const id = path.match(/^\/api\/learn\/modules\/([^/]+)$/)?.[1];
    if (id) return { module: { ...lessons.find((m) => m.id === id), progressStatus: "in_progress", progress: { ...progress, stage, predictionCorrect: stage === 4 ? 1 : 0 } } };
    return { onboardingCompleted: true, activeLearningTrackId: "mathematics", progress };
  };
  await page.route(/\/(api|auth)\/[^.]*$/, (route) => {
    const request = route.request();
    if (request.resourceType() === "document") return route.continue();
    const headers = {
      "access-control-allow-origin": request.headers().origin ?? "*",
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "content-type,authorization",
      "access-control-allow-methods": "*",
    };
    return route.fulfill({ status: 200, headers, json: reply(new URL(request.url()).pathname) });
  });
}
