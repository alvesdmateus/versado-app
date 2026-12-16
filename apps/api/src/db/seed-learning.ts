import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import type { Database } from ".";
import { loadLearningContent, type LearningContent } from "../content";
import { createDrizzleLearningRepositories } from "../repositories/learning-drizzle";

export interface LearningSeedResult {
  /** Tracks, chapters and modules written because they were new or different. */
  written: number;
  /** Published modules in the content, all of them in the database once this returns. */
  published: number;
  /** Modules still published in the database that the content no longer has. */
  orphans: string[];
}

/** True when every field of `content` already has the same value in `row`. */
function isCurrent(row: Record<string, unknown> | undefined, content: object): boolean {
  return !!row && Object.entries(content).every(([key, value]) => Bun.deepEquals(row[key], value));
}

/**
 * Upserts versioned learning content (src/content) into the database. Idempotent, and cheap
 * when nothing changed: it runs on every boot, so it reads each table once and writes only
 * the rows that differ. All or nothing, so learners never see a half-updated course.
 */
export async function seedLearning(
  db: Database,
  content: LearningContent[] = loadLearningContent()
): Promise<LearningSeedResult> {
  return db.transaction(async (tx) => {
    const repos = createDrizzleLearningRepositories(tx as unknown as Database);
    const tracks = new Map((await tx.select().from(schema.learningTracks)).map((r) => [r.id, r]));
    const chapters = new Map((await tx.select().from(schema.learningChapters)).map((r) => [r.id, r]));
    const modules = new Map((await tx.select().from(schema.learningModules)).map((r) => [r.id, r]));

    let written = 0;
    for (const source of content) {
      if (!isCurrent(tracks.get(source.track.id), source.track)) {
        await repos.tracks.upsert(source.track);
        written++;
      }
      for (const chapter of source.chapters) {
        if (isCurrent(chapters.get(chapter.id), chapter)) continue;
        await repos.chapters.upsert(chapter);
        written++;
      }
      for (const module of source.modules) {
        if (isCurrent(modules.get(module.id), module)) continue;
        await repos.modules.upsert(module);
        written++;
      }
    }

    const authored = content.flatMap((source) => source.modules);
    const authoredIds = new Set(authored.map((m) => m.id));
    return {
      written,
      published: authored.filter((m) => m.status === "published").length,
      orphans: [...modules.values()]
        .filter((m) => m.status === "published" && !authoredIds.has(m.id))
        .map((m) => m.id),
    };
  });
}

export function logLearningSeed({ written, published, orphans }: LearningSeedResult): void {
  console.log(`Learning content: ${published} published lessons in place, ${written} rows written`);
  if (orphans.length > 0) {
    console.warn(`Published lessons no longer in the content: ${orphans.join(", ")}`);
  }
}

if (import.meta.main) {
  const DATABASE_URL = process.env.DATABASE_URL;
  if (!DATABASE_URL) {
    console.error("DATABASE_URL environment variable is required");
    process.exit(1);
  }

  const client = postgres(DATABASE_URL, { max: 1 });
  try {
    logLearningSeed(await seedLearning(drizzle(client, { schema })));
  } finally {
    await client.end();
  }
}
