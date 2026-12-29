import type { Page } from "@playwright/test";
import { LearningService, createMemoryLearningRepositories, type LearningError } from "../../packages/core/src/learning";
import { loadLearningContent } from "../../apps/api/src/content";
import { stub } from "./stub-api";

/** The learning API without a database: its own rules and content, kept in this process for one test. */
export const course = loadLearningContent().find((c) => c.track.id === "mathematics")!;
const FIRST = course.modules.find((m) => m.id === "math-area-model-01") ?? course.modules[0]!;
export const SQUARE = course.modules.find((m) => m.id === "math-binomial-square-01")!;
export const DAY = 86_400_000;

export async function serve(page: Page) {
  const repos = createMemoryLearningRepositories({ tracks: [course.track], chapters: course.chapters, modules: course.modules, progress: [] });
  const service = new LearningService(repos);
  const server = {
    /** Whose progress the pages show; any other name has none yet. */
    learner: "u",
    /** Days since the lesson was finished. */
    day: 0,
    /** Answers the next saves with an error. */
    failing: 0,
    repos,
    stored: () => repos.progress.find("u", SQUARE.id),
  };
  const now = () => new Date(Date.now() + server.day * DAY);
  // The lesson before it, finished some time ago, so this one is open; its own check is far away.
  await service.updateProgress("u", FIRST.id, { stage: 4, predictionAttempt: { correct: true }, completed: true });
  await repos.progress.save({ ...(await repos.progress.find("u", FIRST.id))!, nextReviewAt: new Date(Date.now() + 90 * DAY) });

  await stub(page);
  await page.route(/\/api\/learn\//, async (route) => {
    const request = route.request();
    const headers = {
      "access-control-allow-origin": request.headers().origin ?? "*",
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "content-type,authorization",
    };
    const [kind, id, action] = new URL(request.url()).pathname.replace("/api/learn/", "").split("/");
    if (request.method() === "POST") {
      if (server.failing > 0) {
        server.failing--;
        return route.fulfill({ status: 500, headers, json: { message: "boom" } });
      }
    }
    const answer = () => {
      if (request.method() === "POST" && action === "progress") return service.updateProgress(server.learner, id!, request.postDataJSON(), now()).then((progress) => ({ progress }));
      if (request.method() === "POST" && action === "review") return service.submitReview(server.learner, id!, request.postDataJSON(), now()).then((progress) => ({ progress }));
      if (kind === "understanding") return service.getUnderstanding(server.learner, now()).then((subjects) => ({ subjects }));
      if (kind === "reviews") return service.getReviewQueue(server.learner, now());
      if (kind === "modules") return service.getModule(server.learner, id!).then((module) => ({ module }));
      return id ? service.getTrack(server.learner, id, now()) : service.listTracks(server.learner, now()).then((tracks) => ({ tracks }));
    };
    try {
      return await route.fulfill({ headers, json: await answer() });
    } catch (err) {
      return route.fulfill({ status: (err as LearningError).kind === "conflict" ? 409 : 400, headers, json: { message: "no" } });
    }
  });
  return server;
}
