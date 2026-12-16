import { count, eq } from "drizzle-orm";
import { db } from "../db";
import { learningModules } from "../db/schema";

export type Readiness =
  | { status: "ok"; database: "up"; publishedLessons: number }
  | { status: "error"; database: "down" };

const TIMEOUT_MS = 5_000;
const CACHE_MS = 30_000;

/** One query that only succeeds on a reachable, migrated database, and shows it is seeded. */
async function countPublishedLessons(): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(learningModules)
    .where(eq(learningModules.status, "published"));
  return row?.n ?? 0;
}

/**
 * Builds the readiness check behind `GET /health/ready`. The endpoint is public, so a result
 * is reused for 30 s and simultaneous callers share one query: it cannot be used to load the
 * database.
 */
export function createReadinessCheck(
  probe: () => Promise<number> = countPublishedLessons,
  { timeoutMs = TIMEOUT_MS, cacheMs = CACHE_MS } = {}
): () => Promise<Readiness> {
  let current: { result: Promise<Readiness>; expiresAt: number } | null = null;

  const run = async (): Promise<Readiness> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`no answer in ${timeoutMs} ms`)), timeoutMs);
    });
    try {
      const publishedLessons = await Promise.race([probe(), timeout]);
      return { status: "ok", database: "up", publishedLessons };
    } catch (err) {
      console.error("[health] Database check failed:", err);
      return { status: "error", database: "down" };
    } finally {
      clearTimeout(timer);
    }
  };

  return () => {
    const now = Date.now();
    if (!current || current.expiresAt <= now) {
      current = { result: run(), expiresAt: now + cacheMs };
    }
    return current.result;
  };
}
