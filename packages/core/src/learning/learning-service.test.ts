import { beforeEach, describe, expect, it } from "bun:test";
import { LearningError, LearningService } from "./learning-service";
import { createMemoryLearningRepositories } from "./memory-repositories";
import type { LearningChapter, LearningModule, LearningTrack } from "./types";

const track: LearningTrack = {
  id: "math",
  domain: "mathematics",
  title: "Math",
  subtitle: "s",
  description: "d",
  icon: "Sigma",
  colorToken: "blue",
  position: 0,
  status: "published",
};

const chapter: LearningChapter = {
  id: "algebra", trackId: "math", position: 0, title: "Algebra",
  subtitle: "", description: "", status: "published",
};

const mod = (id: string, position: number, status: "draft" | "published" = "published") =>
  ({
    id,
    trackId: "math",
    chapterId: "algebra",
    position,
    title: id,
    interactive: id,
    estimatedMinutes: 3,
    prerequisites: [],
    status,
    spec: {} as LearningModule["spec"],
  }) satisfies LearningModule;

describe("LearningService", () => {
  let service: LearningService;

  beforeEach(() => {
    service = new LearningService(
      createMemoryLearningRepositories({
        tracks: [track, { ...track, id: "draft-track", status: "draft" }],
        chapters: [chapter],
        modules: [mod("a", 0), mod("b", 1), mod("hidden", 2, "draft")],
      })
    );
  });

  it("lists published tracks with module counts and next module", async () => {
    const [summary, ...rest] = await service.listTracks("u");
    expect(rest).toHaveLength(0);
    expect(summary).toMatchObject({ id: "math", chapterCount: 1, moduleCount: 2, completedCount: 0, nextModuleId: "a" });
  });

  it("groups the same module objects by chapter, in chapter then module order", async () => {
    const repos = createMemoryLearningRepositories({
      tracks: [track],
      chapters: [{ ...chapter, id: "second", position: 1 }, chapter],
      modules: [
        { ...mod("c", 0), chapterId: "second" },
        mod("b", 6), mod("a", 5),
      ],
    });
    service = new LearningService(repos);
    const result = await service.getTrack("u", "math");
    expect(result.modules.map((m) => m.id)).toEqual(["a", "b", "c"]);
    expect(result.chapters.map((c) => c.id)).toEqual(["algebra", "second"]);
    expect(result.chapters.map((c) => [c.moduleCount, c.completedCount])).toEqual([[2, 0], [1, 0]]);
    expect(result.chapters.flatMap((c) => c.modules)).toEqual(result.modules);
    expect(result.chapters[1]!.modules[0]).toBe(result.modules[2]);
    await expect(service.getModule("u", "c")).rejects.toThrow("previous");
    for (const id of ["a", "b"]) {
      await service.updateProgress("u", id, { stage: 4, predictionAttempt: { correct: true }, completed: true });
    }
    expect((await service.getModule("u", "c")).progressStatus).toBe("available");
    const updated = await service.getTrack("u", "math");
    expect(updated.track).toMatchObject({ chapterCount: 2, nextModuleId: "c", completedCount: 2 });
    expect(updated.chapters[0]!.completedCount).toBe(2);
    expect((await service.listTracks("u"))[0]!.nextModuleId).toBe("c");
  });

  it("hides draft chapters and their published lessons from paths, counts, access and reviews", async () => {
    const repos = createMemoryLearningRepositories({
      tracks: [track],
      chapters: [{ ...chapter, id: "draft-chapter", status: "draft", position: 0 }, { ...chapter, position: 1 }],
      modules: [{ ...mod("hidden", 0), chapterId: "draft-chapter" }, mod("a", 5)],
    });
    service = new LearningService(repos);
    await repos.progress.save({
      userId: "u", moduleId: "hidden", stage: 4, predictionAttempts: 1, predictionCorrect: 1,
      completedAt: new Date("2026-01-01"), easeFactor: 2.5, interval: 1, repetitions: 0,
      nextReviewAt: new Date("2026-01-02"), lastReviewedAt: null,
    });
    const result = await service.getTrack("u", "math");
    expect(result.chapters.map((c) => c.id)).toEqual(["algebra"]);
    expect(result.modules.map((m) => [m.id, m.progressStatus])).toEqual([["a", "available"]]);
    expect(result.track).toMatchObject({ chapterCount: 1, moduleCount: 1, completedCount: 0, dueReviewCount: 0 });
    expect((await service.listTracks("u"))[0]).toMatchObject({ chapterCount: 1, moduleCount: 1 });
    await expect(service.getModule("u", "hidden")).rejects.toMatchObject({ kind: "not_found" });
    expect(await service.listDueReviews("u")).toEqual([]);
    expect(await repos.chapters.listByTrack("math", { includeDrafts: true })).toHaveLength(2);
  });

  describe("what Continue opens", () => {
    const at = (hour: number) => new Date(Date.UTC(2026, 2, 1, hour));
    const finish = (id: string, hour: number) =>
      service.updateProgress("u", id, { stage: 4, predictionAttempt: { correct: true }, completed: true }, at(hour));
    const next = async () => {
      const listed = (await service.listTracks("u"))[0]!.nextModuleId;
      expect((await service.getTrack("u", "math")).track.nextModuleId).toBe(listed); // hub and course page agree
      return listed;
    };

    beforeEach(() => {
      // Like the real course: the second chapter opens after the first lesson.
      service = new LearningService(
        createMemoryLearningRepositories({
          tracks: [track],
          chapters: [chapter, { ...chapter, id: "vectors", position: 1 }],
          modules: [
            mod("area", 0), mod("square", 1), mod("slope", 2),
            { ...mod("point", 3), chapterId: "vectors", prerequisites: ["area"] },
            { ...mod("vector", 4), chapterId: "vectors" },
          ],
        })
      );
    });

    it("resumes the lesson under way over an earlier one that is only available", async () => {
      await finish("area", 1);
      expect(await next()).toBe("square");
      await service.updateProgress("u", "point", { stage: 2 }, at(2));
      expect(await next()).toBe("point");
      expect((await service.getModule("u", "point")).progress).toMatchObject({ stage: 2, updatedAt: at(2) });
    });

    it("follows the learner between chapters: the lesson touched last wins", async () => {
      await finish("area", 1);
      await service.updateProgress("u", "point", { stage: 2 }, at(2));
      await service.updateProgress("u", "square", { stage: 2 }, at(3));
      expect(await next()).toBe("square");
      await service.updateProgress("u", "point", { stage: 3, predictionAttempt: { correct: false } }, at(4));
      expect(await next()).toBe("point");
      await finish("point", 5);
      expect(await next()).toBe("square"); // still unfinished
    });

    it("with nothing under way, stays in the chapter of the last finished lesson", async () => {
      await finish("area", 1);
      await finish("point", 2);
      expect(await next()).toBe("vector");
      // A spaced check on an old lesson is not work in that chapter.
      await service.submitReview("u", "area", { correct: true, attempts: 1 }, at(26));
      expect(await next()).toBe("vector");
      await finish("vector", 27);
      expect(await next()).toBe("square"); // chapter done: back to the first lesson open
    });
  });

  it("refuses locked modules", async () => {
    await expect(service.getModule("u", "b")).rejects.toBeInstanceOf(LearningError);
  });

  it("requires a correct prediction before completion", async () => {
    await expect(
      service.updateProgress("u", "a", { stage: 4, completed: true })
    ).rejects.toThrow("correct prediction");
  });

  it("completes a module, unlocks the next and schedules a review", async () => {
    const start = new Date("2026-03-01T09:00:00Z");
    await service.updateProgress("u", "a", { stage: 3, predictionAttempt: { correct: false } }, start);
    await service.updateProgress("u", "a", { stage: 3, predictionAttempt: { correct: true } }, start);
    const done = await service.updateProgress("u", "a", { stage: 4, completed: true }, start);
    expect(done.predictionAttempts).toBe(2);
    expect(done.completedAt).toEqual(start);

    const { track: summary, modules } = await service.getTrack("u", "math", start);
    expect(summary.completedCount).toBe(1);
    expect(summary.nextModuleId).toBe("b");
    expect(modules.map((m) => m.progressStatus)).toEqual(["completed", "available"]);

    const later = new Date("2026-03-02T09:00:00Z");
    const due = await service.listDueReviews("u", later);
    expect(due.map((d) => d.module.id)).toEqual(["a"]);

    const reviewed = await service.submitReview("u", "a", { correct: true, attempts: 1 }, later);
    expect(reviewed.nextReviewAt!.getTime()).toBeGreaterThan(later.getTime());
    expect(await service.listDueReviews("u", later)).toHaveLength(0);
  });

  it("rejects reviews for modules that are not completed", async () => {
    await expect(service.submitReview("u", "a", { correct: true, attempts: 1 })).rejects.toThrow();
  });

  it("keeps the stage at 3 until a correct prediction is stored", async () => {
    // A lost prediction request followed by a stage-4 request must not strand the learner past the gate.
    const p = await service.updateProgress("u", "a", { stage: 4 });
    expect(p.stage).toBe(3);
    const wrong = await service.updateProgress("u", "a", { stage: 4, predictionAttempt: { correct: false } });
    expect(wrong.stage).toBe(3);
    const right = await service.updateProgress("u", "a", { stage: 4, predictionAttempt: { correct: true } });
    expect(right.stage).toBe(4);
  });

  it("lets a learner stuck at stage 4 without a prediction predict again and finish", async () => {
    const repos = createMemoryLearningRepositories({ tracks: [track], chapters: [chapter], modules: [mod("a", 0)] });
    service = new LearningService(repos);
    // Row written by the old code: stage 4, no correct prediction.
    await repos.progress.save({
      userId: "u", moduleId: "a", stage: 4, predictionAttempts: 0, predictionCorrect: 0,
      completedAt: null, easeFactor: 2.5, interval: 0, repetitions: 0, nextReviewAt: null, lastReviewedAt: null,
    });
    await service.updateProgress("u", "a", { stage: 3, predictionAttempt: { correct: true } });
    const done = await service.updateProgress("u", "a", { stage: 4, completed: true });
    expect(done.completedAt).not.toBeNull();
  });

  it("applies concurrent progress updates one after another, without losing either", async () => {
    const start = new Date("2026-03-01T09:00:00Z");
    await service.updateProgress("u", "a", { stage: 3, predictionAttempt: { correct: true } }, start);
    // A completion and a stale stage update racing (two tabs): completion must survive.
    const [done] = await Promise.all([
      service.updateProgress("u", "a", { stage: 4, completed: true }, start),
      service.updateProgress("u", "a", { stage: 3 }, start),
      service.updateProgress("u", "a", { stage: 3, predictionAttempt: { correct: false } }, start),
    ]);
    expect(done.completedAt).toEqual(start);
    const { modules } = await service.getTrack("u", "math", start);
    const a = modules.find((m) => m.id === "a")!;
    expect(a.progressStatus).toBe("completed");
    expect(a.progress).toMatchObject({ stage: 4, predictionAttempts: 2, predictionCorrect: 1 });
    expect(a.progress!.completedAt).toEqual(start);
  });

  it("counts a due review once, even when it is submitted twice", async () => {
    const start = new Date("2026-03-01T09:00:00Z");
    await service.updateProgress("u", "a", { stage: 3, predictionAttempt: { correct: true } }, start);
    await service.updateProgress("u", "a", { stage: 4, completed: true }, start);
    const later = new Date("2026-03-02T09:00:00Z");
    const results = await Promise.allSettled([
      service.submitReview("u", "a", { correct: true, attempts: 1 }, later),
      service.submitReview("u", "a", { correct: true, attempts: 1 }, later),
    ]);
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected"]);
    expect((results[1] as PromiseRejectedResult).reason).toMatchObject({ kind: "conflict" });
    const stored = (await service.getTrack("u", "math", later)).modules[0]!.progress!;
    expect(stored.repetitions).toBe(1);
  });

  it("asks again after one day, then six, and starts over at one day after a miss", async () => {
    const at = (day: number, hour = 9) => new Date(Date.UTC(2026, 2, day, hour));
    const queue = async (now: Date) => (await service.getReviewQueue("u", now)).reviews.map((r) => r.module.id);
    const answer = (correct: boolean, attempts: number, now: Date) => service.submitReview("u", "a", { correct, attempts }, now);
    await service.updateProgress("u", "a", { stage: 3, predictionAttempt: { correct: true } }, at(1));
    await service.updateProgress("u", "a", { stage: 4, completed: true }, at(1));

    // Each date is kept to the minute: nothing is due a minute early.
    const minuteBefore = (d: Date) => new Date(d.getTime() - 60_000);
    expect(await queue(minuteBefore(at(2)))).toEqual([]);
    expect(await queue(at(2))).toEqual(["a"]);

    expect((await answer(true, 1, at(2))).nextReviewAt).toEqual(at(3)); // first success: one day
    expect((await answer(true, 1, at(3))).nextReviewAt).toEqual(at(9)); // second: six days
    expect(await queue(minuteBefore(at(9)))).toEqual([]);
    expect((await answer(false, 3, at(9))).nextReviewAt).toEqual(at(10)); // a miss: tomorrow
    expect((await answer(true, 1, at(10))).nextReviewAt).toEqual(at(11)); // and the climb starts over
    // Late by five days: the next date counts from the answer, not from the day it was due.
    expect((await answer(true, 2, at(16))).nextReviewAt).toEqual(at(22));
  });

  it("rejects a review that is not due yet", async () => {
    const start = new Date("2026-03-01T09:00:00Z");
    await service.updateProgress("u", "a", { stage: 3, predictionAttempt: { correct: true } }, start);
    await service.updateProgress("u", "a", { stage: 4, completed: true }, start);
    await expect(
      service.submitReview("u", "a", { correct: true, attempts: 1 }, new Date("2026-03-01T12:00:00Z"))
    ).rejects.toMatchObject({ kind: "conflict" });
  });

  it("mixes due checks from different chapters and says when the next one comes back", async () => {
    const at = (d: string) => new Date(`2026-03-${d}T09:00:00Z`);
    const done = (moduleId: string, nextReviewAt: Date) => ({
      userId: "u", moduleId, stage: 4 as const, predictionAttempts: 1, predictionCorrect: 1,
      completedAt: at("01"), easeFactor: 2.5, interval: 1, repetitions: 1, nextReviewAt, lastReviewedAt: null,
    });
    const repos = createMemoryLearningRepositories({
      tracks: [track],
      chapters: [chapter, { ...chapter, id: "vectors", position: 1 }],
      modules: [mod("a", 0), mod("b", 1), { ...mod("v", 2), chapterId: "vectors" }, mod("later", 3), mod("gone", 4, "draft")],
      // "gone" was unpublished: its earlier date must not be announced.
      progress: [done("a", at("02")), done("b", at("03")), done("v", at("04")), done("gone", at("06")), done("later", at("09"))],
    });
    service = new LearningService(repos);
    const queue = await service.getReviewQueue("u", at("05"));
    expect(queue.reviews.map((r) => r.module.id)).toEqual(["a", "v", "b"]);
    expect(queue.nextReviewAt).toEqual(at("09"));

    // Saving one moves it out of the queue; a missed check comes back first.
    const missed = await service.submitReview("u", "a", { correct: false, attempts: 3 }, at("05"));
    const after = await service.getReviewQueue("u", at("05"));
    expect(after.reviews.map((r) => r.module.id)).toEqual(["b", "v"]);
    expect(after.nextReviewAt).toEqual(missed.nextReviewAt);
    expect(missed.nextReviewAt).toEqual(at("06"));
  });

  it("has no next date for a learner who finished nothing", async () => {
    expect(await service.getReviewQueue("u")).toEqual({ reviews: [], nextReviewAt: null });
  });
});

describe("understanding", () => {
  it("reads every published subject from the stored rows, and only from this learner's", async () => {
    const at = (day: string) => new Date(`2026-12-${day}T12:00:00Z`);
    const repos = createMemoryLearningRepositories({
      tracks: [track, { ...track, id: "draft-track", status: "draft" }],
      chapters: [chapter],
      modules: [mod("a", 0), mod("b", 1), mod("hidden", 2, "draft")],
    });
    const service = new LearningService(repos);
    await service.updateProgress("u", "a", { stage: 4, predictionAttempt: { correct: true }, completed: true }, at("01"));
    await service.submitReview("u", "a", { correct: false, attempts: 3 }, at("02"));
    await service.updateProgress("u", "b", { stage: 2 }, at("02"));

    const [subject, ...rest] = await service.getUnderstanding("u", at("02"));
    expect(rest).toHaveLength(0);
    expect(subject).toMatchObject({ id: "math", mastery: { level: null, checks: 1, lessonCount: 2, checkedLessons: 1, weakLessons: 1 } });
    expect(subject!.chapters[0]!.lessons.map((l) => [l.id, l.mastery.evidence, l.mastery.level])).toEqual([["a", "checked", "weak"], ["b", "started", null]]);
    expect((await service.getUnderstanding("other", at("02")))[0]!.mastery).toMatchObject({ checks: 0, checkedLessons: 0 });
  });
});
