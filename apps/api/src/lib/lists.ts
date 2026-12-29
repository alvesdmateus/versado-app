import { sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { decks } from "../db/schema";
import { AppError } from "../middleware/error-handler";

/** Whether a deck carries a tag, however either of them is capitalised. Follows are stored in lower case, deck tags as typed. */
export function deckHasTag(tag: string | SQLWrapper): SQL {
  return sql`EXISTS (SELECT 1 FROM jsonb_array_elements_text(${decks.tags}) AS deck_tag WHERE lower(deck_tag) = lower(${tag}))`;
}

/** A pattern for LIKE that finds the text itself anywhere in a name: `%`, `_` and `\` stand for themselves. */
export function containing(text: string): string {
  return `%${text.replace(/[\\%_]/g, "\\$&")}%`;
}

/** Page size and start from the address: left out means the usual size, too large is cut to `max`, anything else is refused. */
export function pageOf(query: Record<string, string>, usual: number, max: number) {
  return { limit: Math.min(whole("limit", query.limit, usual, 1), max), offset: whole("offset", query.offset, 0, 0) };
}

function whole(name: string, text: string | undefined, usual: number, least: number): number {
  if (!text) return usual;
  const n = Number(text);
  if (!Number.isSafeInteger(n) || n < least) {
    throw new AppError(400, `${name} must be a whole number of at least ${least}`, "VALIDATION_ERROR");
  }
  return n;
}
