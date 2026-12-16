import type { DashboardStats } from "./dashboard-api";

type Deck = DashboardStats["decks"][number];

/**
 * The deck "Study now" opens: the one with the most cards due. With nothing due, the first deck
 * that has cards, where the study screen says when the next card comes back and offers practice.
 */
export function studyTarget(decks: Deck[] = []): Deck | undefined {
  const mostDue = [...decks].sort((a, b) => (b.dueCount ?? 0) - (a.dueCount ?? 0))[0];
  return mostDue?.dueCount ? mostDue : decks.find((deck) => deck.cardCount > 0);
}
