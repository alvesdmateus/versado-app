import { describe, expect, it } from "bun:test";
import { groupMastery, lessonMastery, understandSubject } from "./mastery";
import { applyModuleReview, completeModule, createModuleProgress, recordPrediction } from "./progress";
import type { LearningChapter, LearningTrack, ModuleProgress } from "./types";

const DAY = 86_400_000;
const START = new Date("2026-12-01T12:00:00Z");
const later = (from: Date, days: number) => new Date(from.getTime() + days * DAY);

const finished = () => completeModule(recordPrediction(createModuleProgress("u", "m"), true), START);
/** Takes each check on the day it is due: the tries it took, or "miss". */
function take(...answers: (number | "miss")[]): ModuleProgress {
  return answers.reduce<ModuleProgress>(
    (p, answer) => applyModuleReview(p, answer !== "miss", answer === "miss" ? 3 : answer, p.nextReviewAt!),
    finished()
  );
}
/** Read right after the last check. */
const read = (p: ModuleProgress, daysAfter = 0) => lessonMastery(p, later(p.lastReviewedAt!, daysAfter));

describe("lessonMastery", () => {
  it("gives no score before a spaced check, however well the lesson itself went", () => {
    expect(lessonMastery(null, START)).toMatchObject({ evidence: "unopened", score: null, level: null, checks: 0 });
    const started = recordPrediction(createModuleProgress("u", "m"), false);
    expect(lessonMastery(started, START)).toMatchObject({ evidence: "started", score: null, checks: 0, due: false });
    expect(lessonMastery(finished(), START)).toMatchObject({
      evidence: "unchecked", score: null, level: null, checks: 0, lastCheckAt: null, due: false, nextCheckAt: finished().nextReviewAt,
    });
    expect(lessonMastery(finished(), later(START, 2))).toMatchObject({ evidence: "unchecked", score: null, due: true });
  });

  it("grows with each check passed in a row, and is solid after the third", () => {
    const levels = [take(1), take(1, 1), take(1, 1, 1), take(1, 1, 1, 1)].map((p) => read(p));
    expect(levels.map((m) => m.level)).toEqual(["growing", "growing", "solid", "solid"]);
    expect(levels.map((m) => m.checks)).toEqual([1, 2, 3, 4]);
    for (let i = 1; i < levels.length; i++) expect(levels[i]!.score!).toBeGreaterThan(levels[i - 1]!.score!);
    expect(levels[3]!.score!).toBeLessThan(1);
  });

  it("is weak after a miss, and rests on that one check", () => {
    const p = take(1, 1, 1, "miss");
    expect(read(p)).toMatchObject({ level: "weak", missed: true, checks: 1, lastCheckAt: p.lastReviewedAt });
  });

  it("lets an earlier miss cost about one more check, not the whole climb", () => {
    expect(read(take("miss", 1)).level).toBe("growing");
    expect(read(take("miss", 1, 1, 1)).level).toBe("growing");
    expect(read(take("miss", 1, 1, 1, 1)).level).toBe("solid");
  });

  it("counts checks that took several tries for less", () => {
    expect(read(take(3, 3)).score!).toBeLessThan(read(take(1, 1)).score!);
  });

  it("holds until the next check is due, then fades", () => {
    const p = take(1, 1);
    expect(p.interval).toBe(6);
    expect(read(p, 5.9)).toMatchObject({ score: read(p).score, due: false });
    expect(read(p, 10).due).toBe(true);
    expect(read(p, 10).score!).toBeLessThan(read(p).score!);
    expect(read(p, 40).level).toBe("weak");
    expect(read(p, 400).score!).toBeGreaterThanOrEqual(0);
  });

  it("fades a well-spaced lesson more slowly than a new one", () => {
    const left = (p: ModuleProgress) => read(p, p.interval + 30).score! / read(p).score!;
    expect(left(take(1, 1, 1, 1))).toBeGreaterThan(left(take(1)));
  });
});

describe("groupMastery", () => {
  const now = START;
  const right = (days = 0) => ({ ...lessonMastery({ ...take(1, 1, 1), nextReviewAt: later(now, 9), lastReviewedAt: later(now, -days) }, now) });
  const missed = () => lessonMastery({ ...take("miss"), nextReviewAt: later(now, 1), lastReviewedAt: later(now, -3) }, now);
  const unopened = lessonMastery(null, now);

  it("says nothing on fewer than three checked lessons, but still tells what it has", () => {
    const g = groupMastery([right(2), missed(), unopened, unopened]);
    expect(g).toMatchObject({ score: null, level: null, checks: 4, checkedLessons: 2, lessonsNeeded: 1, lessonCount: 4, weakLessons: 1 });
    expect(g.lastCheckAt).toEqual(later(now, -2));
    expect(groupMastery([])).toMatchObject({ score: null, checks: 0, lessonCount: 0, lastCheckAt: null });
    expect(groupMastery([unopened])).toMatchObject({ score: null, checkedLessons: 0 });
  });

  it("judges a small chapter once all of its lessons are checked", () => {
    expect(groupMastery([right(), right()]).level).toBe("solid");
    expect(groupMastery([right(), unopened])).toMatchObject({ level: null, lessonsNeeded: 1 });
  });

  it("averages the checked lessons only: unopened ones neither help nor hurt", () => {
    const some = [right(), right(), missed()];
    expect(groupMastery([...some, unopened, unopened]).score).toBe(groupMastery(some).score);
    expect(groupMastery(some)).toMatchObject({ level: "growing", lessonsNeeded: 0, weakLessons: 1 });
  });
});

it("reads a subject by chapter and lesson, in course order", () => {
  const track = { id: "math", domain: "mathematics", title: "Math" } as LearningTrack;
  const chapters = [{ id: "a", title: "A" }, { id: "b", title: "B" }] as LearningChapter[];
  const module = (id: string, chapterId: string, progress: ModuleProgress | null) => ({ id, trackId: "math", chapterId, title: id, progress });
  const subject = understandSubject(track, chapters, [module("a1", "a", take("miss")), module("a2", "a", finished()), module("b1", "b", null)], START);
  expect(subject).toMatchObject({ id: "math", domain: "mathematics", mastery: { lessonCount: 3, checkedLessons: 1, level: null } });
  expect(subject.chapters.map((c) => [c.id, c.mastery.weakLessons, c.lessons.map((l) => l.id)])).toEqual([["a", 1, ["a1", "a2"]], ["b", 0, ["b1"]]]);
  expect(subject.chapters[0]!.lessons[0]).toEqual({ id: "a1", trackId: "math", chapterId: "a", title: "a1", mastery: lessonMastery(take("miss"), START) });
});
