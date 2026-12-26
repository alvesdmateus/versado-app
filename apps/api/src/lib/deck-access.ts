import { eq, inArray, or } from "drizzle-orm";
import { db } from "../db";
import { decks } from "../db/schema";
import { AppError } from "../middleware/error-handler";

/** Whose cards a learner may see: their own decks, and those their owners share with everyone. */
export const isReadableBy = (userId: string) =>
  or(eq(decks.ownerId, userId), inArray(decks.visibility, ["public", "marketplace"]));

/** Refuses a deck that is somebody else's private one. An id that is no deck at all is left to the caller. */
export async function checkDeckAccess(userId: string, deckId: string): Promise<void> {
  const [deck] = await db
    .select({ readable: isReadableBy(userId)!.mapWith(Boolean) })
    .from(decks)
    .where(eq(decks.id, deckId))
    .limit(1);
  if (deck && !deck.readable) {
    throw new AppError(403, "Access denied", "FORBIDDEN");
  }
}
