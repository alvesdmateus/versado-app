import type { DashboardStats } from "./dashboard-api";
import type { DeckResponse } from "./deck-api";

/** What a list shows about a deck. */
export interface DeckSummary {
  id: string;
  name: string;
  cards: number;
  mastered: number;
  due: number;
  /** At least one card has been rated. */
  studied: boolean;
}

type DashboardDeck = DashboardStats["decks"][number];

export function summaryFromDashboard(deck: DashboardDeck): DeckSummary {
  const mastered = deck.masteredCount ?? Math.round((deck.progress * deck.cardCount) / 100);
  return {
    id: deck.id,
    name: deck.name,
    cards: deck.cardCount,
    mastered,
    due: deck.dueCount ?? 0,
    studied: deck.newCount === undefined ? mastered > 0 : deck.newCount < deck.cardCount,
  };
}

/** The deck list knows every deck; the dashboard, when it loaded, knows what is due and learned. */
export function summaryFromDeck(deck: DeckResponse, dashboard?: DashboardStats | null): DeckSummary {
  const counted = dashboard?.decks.find((d) => d.id === deck.id);
  if (counted) return summaryFromDashboard(counted);
  const { totalCards, masteredCards } = deck.stats;
  return { id: deck.id, name: deck.name, cards: totalCards, mastered: masteredCards, due: 0, studied: masteredCards > 0 };
}

/** The deck with the most cards due comes first; the others keep their order. */
export const byMostDue = (a: DeckSummary, b: DeckSummary) => b.due - a.due;
