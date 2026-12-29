import { afterAll, beforeEach, describe, expect, it } from "bun:test";
import { createMemoryLearningRepositories } from "@versado/core";
import { authRequest, testRequest } from "./setup";
import { sign } from "../lib/jwt";
import { setLearningRepositories } from "../repositories";
import { loadLearningContent } from "../content";

/**
 * Learning API routes, exercised against the in-memory adapter so the
 * suite runs without a database (the storage is pluggable by design).
 */
const USER_ID = "00000000-0000-4000-8000-000000000001";
const token = sign({ sub: USER_ID, email: "learner@test.dev", tier: "free" });
const [math] = loadLearningContent();
const firstModule = math!.modules[0]!.id;
const secondModule = math!.modules[1]!.id;

const post = (path: string, body: unknown) =>
  authRequest(path, token, { method: "POST", body: JSON.stringify(body) });

describe("learning routes", () => {
  beforeEach(() => {
    setLearningRepositories(
      createMemoryLearningRepositories({
        tracks: [math!.track],
        chapters: math!.chapters,
        modules: math!.modules,
      })
    );
  });

  afterAll(() => setLearningRepositories(null));

  it("requires authentication", async () => {
    const res = await testRequest("/api/learn/tracks");
    expect(res.status).toBe(401);
  });

  it("lists published tracks with only published modules counted", async () => {
    const res = await authRequest("/api/learn/tracks", token);
    expect(res.status).toBe(200);
    const { tracks } = await res.json();
    const published = math!.modules.filter((m) => m.status === "published").length;
    expect(tracks).toHaveLength(1);
    expect(tracks[0]).toMatchObject({
      id: math!.track.id,
      chapterCount: math!.chapters.filter((c) => c.status === "published").length,
      moduleCount: published,
      completedCount: 0,
      nextModuleId: firstModule,
    });
  });

  it("returns chapters grouping the flat course modules", async () => {
    const res = await authRequest(`/api/learn/tracks/${math!.track.id}`, token);
    expect(res.status).toBe(200);
    const { track, chapters, modules } = await res.json();
    expect(track.chapterCount).toBe(math!.chapters.filter((c) => c.status === "published").length);
    expect(chapters.map((c: { id: string }) => c.id)).toEqual(
      math!.chapters.filter((c) => c.status === "published").map((c) => c.id),
    );
    expect(chapters[0]).toMatchObject({ id: "math-algebra", completedCount: 0 });
    expect(chapters.flatMap((c: { modules: unknown[] }) => c.modules)).toEqual(modules);
    expect(chapters.reduce((n: number, c: { moduleCount: number }) => n + c.moduleCount, 0)).toBe(modules.length);
  });

  it("returns 404 for unknown tracks and 400 for malformed ids", async () => {
    expect((await authRequest("/api/learn/tracks/nope", token)).status).toBe(404);
    expect((await authRequest("/api/learn/tracks/Not%20A%20Slug", token)).status).toBe(400);
  });

  it("locks modules until the previous one is completed", async () => {
    const res = await authRequest(`/api/learn/modules/${secondModule}`, token);
    expect(res.status).toBe(403);
  });

  it("enforces the prediction gate before completion", async () => {
    const res = await post(`/api/learn/modules/${firstModule}/progress`, {
      stage: 4,
      completed: true,
    });
    expect(res.status).toBe(400);
  });

  it("walks a module through all four stages and unlocks the next", async () => {
    await post(`/api/learn/modules/${firstModule}/progress`, { stage: 2 });
    await post(`/api/learn/modules/${firstModule}/progress`, {
      stage: 3,
      predictionAttempt: { correct: true },
    });
    const done = await post(`/api/learn/modules/${firstModule}/progress`, {
      stage: 4,
      completed: true,
    });
    expect(done.status).toBe(200);
    const { progress } = await done.json();
    expect(progress.completedAt).toBeTruthy();
    expect(progress.nextReviewAt).toBeTruthy();

    const next = await authRequest(`/api/learn/modules/${secondModule}`, token);
    expect(next.status).toBe(200);

    const due = await authRequest("/api/learn/reviews/due", token);
    const queue = await due.json();
    expect(queue.reviews).toHaveLength(0);
    expect(queue.nextReviewAt).toBe(progress.nextReviewAt);
  });

  it("stores an answer and the completion sent together, once however often they are resent", async () => {
    const body = { stage: 4, predictionAttempt: { correct: true, number: 1 }, completed: true };
    const first = await post(`/api/learn/modules/${firstModule}/progress`, body);
    expect(first.status).toBe(200);
    const { progress } = await first.json();
    expect(progress).toMatchObject({ predictionAttempts: 1, predictionCorrect: 1 });
    const again = await post(`/api/learn/modules/${firstModule}/progress`, body);
    const resent = (await again.json()).progress;
    expect(resent).toMatchObject({
      predictionAttempts: 1, predictionCorrect: 1, completedAt: progress.completedAt, nextReviewAt: progress.nextReviewAt,
    });
    const bad = await post(`/api/learn/modules/${firstModule}/progress`, { ...body, predictionAttempt: { correct: true, number: 0 } });
    expect(bad.status).toBe(400);
  });

  it("serves due checks mixed across chapters and counts each one once", async () => {
    const yesterday = new Date(Date.now() - 86_400_000);
    const due = ["math-algebra", "math-vectors"].flatMap((chapterId) =>
      math!.modules.filter((m) => m.chapterId === chapterId && m.status === "published").slice(0, 2)
    );
    setLearningRepositories(
      createMemoryLearningRepositories({
        tracks: [math!.track],
        chapters: math!.chapters,
        modules: math!.modules,
        progress: due.map((m) => ({
          userId: USER_ID, moduleId: m.id, stage: 4, predictionAttempts: 1, predictionCorrect: 1,
          completedAt: yesterday, easeFactor: 2.5, interval: 1, repetitions: 1, nextReviewAt: yesterday, lastReviewedAt: null,
        })),
      })
    );
    const read = async () => (await authRequest("/api/learn/reviews/due", token)).json();
    const { reviews, nextReviewAt } = await read();
    expect(reviews.map((r: { module: { chapterId: string } }) => r.module.chapterId)).toEqual([
      "math-algebra", "math-vectors", "math-algebra", "math-vectors",
    ]);
    expect(nextReviewAt).toBeNull();

    const path = `/api/learn/modules/${reviews[0].module.id}/review`;
    const saved = await post(path, { correct: true, attempts: 1 });
    expect(saved.status).toBe(200);
    const { progress } = await saved.json();
    expect(progress.repetitions).toBe(2);
    expect((await post(path, { correct: true, attempts: 1 })).status).toBe(409);
    const after = await read();
    expect(after.reviews).toHaveLength(3);
    expect(after.nextReviewAt).toBe(progress.nextReviewAt);
  });

  it("tells how well each subject, chapter and lesson is understood, without the lessons' content", async () => {
    expect((await testRequest("/api/learn/understanding")).status).toBe(401);
    const day = (n: number) => new Date(Date.now() + n * 86_400_000);
    setLearningRepositories(
      createMemoryLearningRepositories({
        tracks: [math!.track],
        chapters: math!.chapters,
        modules: math!.modules,
        progress: [
          { userId: USER_ID, moduleId: firstModule, stage: 4, predictionAttempts: 1, predictionCorrect: 1, completedAt: day(-9),
            easeFactor: 1.7, interval: 1, repetitions: 0, nextReviewAt: day(1), lastReviewedAt: day(-1) },
          { userId: "00000000-0000-4000-8000-000000000002", moduleId: secondModule, stage: 4, predictionAttempts: 1, predictionCorrect: 1,
            completedAt: day(-9), easeFactor: 2.5, interval: 6, repetitions: 2, nextReviewAt: day(1), lastReviewedAt: day(-1) },
        ],
      })
    );
    const res = await authRequest("/api/learn/understanding", token);
    expect(res.status).toBe(200);
    const { subjects } = await res.json();
    expect(subjects).toHaveLength(1);
    const published = math!.modules.filter((m) => m.status === "published").length;
    expect(subjects[0]).toMatchObject({ id: math!.track.id, mastery: { score: null, level: null, checks: 1, checkedLessons: 1, weakLessons: 1, lessonCount: published } });
    const [first, second] = subjects[0].chapters[0].lessons;
    expect(first).toMatchObject({ id: firstModule, chapterId: "math-algebra", mastery: { evidence: "checked", level: "weak", missed: true, checks: 1, due: false } });
    expect(new Date(first.mastery.lastCheckAt).getTime()).toBeLessThan(Date.now());
    expect(second).toMatchObject({ id: secondModule, mastery: { evidence: "unopened", score: null } });
    expect(first).not.toHaveProperty("spec");
  });

  it("rejects reviews of modules that were never completed", async () => {
    const res = await post(`/api/learn/modules/${firstModule}/review`, { correct: true });
    expect(res.status).toBe(400);
  });
});
