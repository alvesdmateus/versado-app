import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq, inArray } from "drizzle-orm";
import "./setup";
import { loadLearningContent } from "../content";
import { db } from "../db";
import { learningModules, learningTracks } from "../db/schema";
import { seedLearning } from "../db/seed-learning";

const content = loadLearningContent();
const modules = content.flatMap((c) => c.modules);
// Chapters and modules go with their track. Async, because a bare query only runs when awaited.
const clear = async () => {
  await db.delete(learningTracks).where(inArray(learningTracks.id, content.map((c) => c.track.id)));
};

describe("seedLearning", () => {
  beforeAll(clear);
  afterAll(clear);

  test("stores every authored lesson, then writes nothing on the next boot", async () => {
    const rows = content.length + content.flatMap((c) => c.chapters).length + modules.length;
    const first = await seedLearning(db, content);
    expect(first.written).toBe(rows);

    const stored = await db.select().from(learningModules).where(eq(learningModules.status, "published"));
    const published = modules.filter((m) => m.status === "published");
    expect(stored.map((m) => m.id).sort()).toEqual(published.map((m) => m.id).sort());
    expect(first.published).toBe(published.length);

    expect((await seedLearning(db, content)).written).toBe(0);
  });

  test("restores a row that differs from the content, and only that row", async () => {
    const target = modules[0]!;
    await db.update(learningModules).set({ title: "Edited" }).where(eq(learningModules.id, target.id));
    expect((await seedLearning(db, content)).written).toBe(1);
    const [row] = await db.select().from(learningModules).where(eq(learningModules.id, target.id));
    expect(row!.title).toBe(target.title);
  });

  test("names lessons that are still published but left the content", async () => {
    const [math, ...rest] = content;
    const dropped = math!.modules.filter((m) => m.status === "published").at(-1)!;
    const shorter = { ...math!, modules: math!.modules.filter((m) => m !== dropped) };
    expect((await seedLearning(db, [shorter, ...rest])).orphans).toEqual([dropped.id]);
  });
});
