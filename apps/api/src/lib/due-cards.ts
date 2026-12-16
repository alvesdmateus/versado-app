import { and, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "../db";
import { cardProgress, flashcards } from "../db/schema";

/**
 * A card is due when its date has passed, whatever its status: a mastered card comes back after
 * its interval like any other. The study queue, the deck stats and the dashboard all use this.
 */
export const isDue = (now: Date) => lte(cardProgress.dueDate, now);
export const isNotDue = (now: Date) => gt(cardProgress.dueDate, now);

/** For flashcards left-joined to progress: a card without a record has never been studied, so it is due. */
const isDueOrUnseen = (now: Date) =>
  or(isNull(cardProgress.id), and(eq(cardProgress.tombstone, false), isDue(now)));

const progressOf = (userId: string) =>
  and(eq(cardProgress.cardId, flashcards.id), eq(cardProgress.userId, userId));

export interface CardCounts {
  total: number;
  new: number;
  mastered: number;
  due: number;
}

/** Live cards per deck, counted from the cards themselves: deleted cards and decks never count. */
export async function countCards(
  userId: string,
  deckIds: string[],
  now: Date
): Promise<Map<string, CardCounts>> {
  if (deckIds.length === 0) return new Map();
  const rows = await db
    .select({
      deckId: flashcards.deckId,
      total: sql<number>`count(*)::int`,
      new: sql<number>`(count(*) filter (where ${or(isNull(cardProgress.id), eq(cardProgress.status, "new"))}))::int`,
      mastered: sql<number>`(count(*) filter (where ${eq(cardProgress.status, "mastered")}))::int`,
      due: sql<number>`(count(*) filter (where ${isDueOrUnseen(now)}))::int`,
    })
    .from(flashcards)
    .leftJoin(cardProgress, progressOf(userId))
    .where(and(inArray(flashcards.deckId, deckIds), eq(flashcards.tombstone, false)))
    .groupBy(flashcards.deckId);
  return new Map(rows.map(({ deckId, ...counts }) => [deckId, counts]));
}

/** Which cards of a deck are due, so its page can mark them. */
export async function dueCardIds(userId: string, deckId: string, now: Date): Promise<string[]> {
  const rows = await db
    .select({ id: flashcards.id })
    .from(flashcards)
    .leftJoin(cardProgress, progressOf(userId))
    .where(and(eq(flashcards.deckId, deckId), eq(flashcards.tombstone, false), isDueOrUnseen(now)));
  return rows.map((row) => row.id);
}
