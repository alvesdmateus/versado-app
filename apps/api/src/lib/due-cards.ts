import { and, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "../db";
import { cardProgress, flashcards } from "../db/schema";

/**
 * A card is due when its date has passed, whatever its status: a mastered card comes back after
 * its interval like any other. The study queue, the deck stats and the dashboard all use this.
 */
export const isDue = (now: Date) => lte(cardProgress.dueDate, now);
export const isNotDue = (now: Date) => gt(cardProgress.dueDate, now);

/** Due cards per deck. A card without a progress record has never been studied, so it is due. */
export async function countDueCards(
  userId: string,
  deckIds: string[],
  now: Date
): Promise<Map<string, number>> {
  if (deckIds.length === 0) return new Map();
  const rows = await db
    .select({ deckId: flashcards.deckId, count: sql<number>`count(*)::int` })
    .from(flashcards)
    .leftJoin(
      cardProgress,
      and(eq(cardProgress.cardId, flashcards.id), eq(cardProgress.userId, userId))
    )
    .where(
      and(
        inArray(flashcards.deckId, deckIds),
        eq(flashcards.tombstone, false),
        or(isNull(cardProgress.id), and(eq(cardProgress.tombstone, false), isDue(now)))
      )
    )
    .groupBy(flashcards.deckId);
  return new Map(rows.map((row) => [row.deckId, row.count]));
}
