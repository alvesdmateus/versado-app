import type { LearningModule } from "./types";

type Check = { module: Pick<LearningModule, "chapterId" | "interactive"> };

/**
 * Order due checks so neighbours ask for different models (interleaved practice): never two in a row
 * from the same chapter while another chapter can stand between them, and, within that, a different
 * board when there is one. Otherwise the incoming order (longest overdue first) is kept, so a session
 * cut short still covered the oldest checks.
 */
export function interleaveChecks<T extends Check>(checks: readonly T[]): T[] {
  const rest = [...checks];
  const out: T[] = [];
  while (rest.length > 0) {
    const last = out.at(-1)?.module;
    const byChapter = eligible(rest, (c) => c.module.chapterId, last?.chapterId);
    const next = eligible(byChapter, (c) => c.module.interactive, last?.interactive)[0]!;
    out.push(next);
    rest.splice(rest.indexOf(next), 1);
  }
  return out;
}

/** The items that may come next without repeating `last`, or all of them when nothing else is left. */
function eligible<T>(items: T[], keyOf: (item: T) => string, last: string | undefined): T[] {
  const different = items.filter((item) => keyOf(item) !== last);
  if (different.length === 0) return items;
  const counts = new Map<string, number>();
  for (const item of different) counts.set(keyOf(item), (counts.get(keyOf(item)) ?? 0) + 1);
  // A group holding more than half of what is left must go now, or its tail ends up back to back.
  const crowded = [...counts].find(([, count]) => count * 2 > items.length)?.[0];
  return crowded === undefined ? different : different.filter((item) => keyOf(item) === crowded);
}
