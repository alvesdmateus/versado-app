import type { SyncEngine, SyncStorage } from "@versado/sync";
import { deckApi, type DeckResponse, type FlashcardResponse } from "./deck-api";
import { scheduleReview } from "@versado/algorithms";
import { ApiError } from "./api-client";
import {
  studyApi,
  type CardProgressResponse,
  type DeckSchedule,
  type DueCard,
  type ReviewInput,
  type SessionResponse,
} from "./study-api";
import { flashcardApi } from "./flashcard-api";
import { dashboardApi, type DashboardStats } from "./dashboard-api";

// Module-level references, set by SyncContext on init
let syncEngine: SyncEngine | null = null;
let syncStorage: SyncStorage | null = null;

export function setSyncInstances(
  engine: SyncEngine | null,
  storage: SyncStorage | null
): void {
  syncEngine = engine;
  syncStorage = storage;
}

export const syncAwareApi = {
  // --- Decks (reads) ---

  async listDecks(): Promise<DeckResponse[]> {
    try {
      const decks = await deckApi.list();
      if (syncStorage) {
        await syncStorage.cacheDecks(
          decks as unknown as Record<string, unknown>[]
        );
      }
      return decks;
    } catch (error) {
      if (!navigator.onLine && syncStorage) {
        const cached = await syncStorage.getCachedDecks();
        return cached as unknown as DeckResponse[];
      }
      throw error;
    }
  },

  async getDeck(id: string): Promise<DeckResponse> {
    try {
      const deck = await deckApi.get(id);
      if (syncStorage) {
        await syncStorage.cacheDecks([
          deck as unknown as Record<string, unknown>,
        ]);
      }
      return deck;
    } catch (error) {
      if (!navigator.onLine && syncStorage) {
        const allDecks = await syncStorage.getCachedDecks();
        const found = allDecks.find((d) => d.id === id);
        if (found) return found as unknown as DeckResponse;
      }
      throw error;
    }
  },

  async getCards(deckId: string): Promise<FlashcardResponse[]> {
    try {
      const cards = await deckApi.getCards(deckId);
      if (syncStorage) {
        await syncStorage.cacheCards(
          cards as unknown as Record<string, unknown>[]
        );
      }
      return cards;
    } catch (error) {
      if (!navigator.onLine && syncStorage) {
        const cached = await syncStorage.getCachedCards(deckId);
        return cached as unknown as FlashcardResponse[];
      }
      throw error;
    }
  },

  // --- Decks (writes) ---

  async createDeck(data: {
    name: string;
    description?: string;
    tags?: string[];
    visibility?: string;
  }): Promise<DeckResponse> {
    try {
      return await deckApi.create(data);
    } catch (error) {
      if (!navigator.onLine && syncEngine) {
        const id = crypto.randomUUID();
        await syncEngine.queueChange("decks", id, "create", data);
        // Return a synthetic response so the UI can show it optimistically
        return {
          id,
          name: data.name,
          description: data.description ?? "",
          coverImageUrl: null,
          tags: data.tags ?? [],
          visibility: data.visibility ?? "private",
          settings: { newCardsPerDay: 20, reviewsPerDay: 100, algorithm: "sm2" },
          stats: { totalCards: 0, newCards: 0, learningCards: 0, reviewCards: 0, masteredCards: 0 },
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }
      throw error;
    }
  },

  async updateDeck(
    id: string,
    data: Partial<{
      name: string;
      description: string;
      tags: string[];
      visibility: string;
      coverImageUrl: string;
    }>
  ): Promise<DeckResponse> {
    try {
      const deck = await deckApi.update(id, data);
      if (syncStorage) {
        await syncStorage.cacheDecks([deck as unknown as Record<string, unknown>]);
      }
      return deck;
    } catch (error) {
      if (!navigator.onLine && syncEngine) {
        await syncEngine.queueChange("decks", id, "update", data);
        // Return a synthetic response from cache
        const allDecks = await syncStorage?.getCachedDecks();
        const existing = allDecks?.find((d) => d.id === id);
        if (existing) {
          return { ...existing, ...data, updatedAt: new Date().toISOString() } as unknown as DeckResponse;
        }
      }
      throw error;
    }
  },

  async deleteDeck(id: string): Promise<void> {
    try {
      await deckApi.delete(id);
    } catch (error) {
      if (!navigator.onLine && syncEngine) {
        await syncEngine.queueChange("decks", id, "delete", {});
        return;
      }
      throw error;
    }
  },

  // --- Flashcards (writes) ---

  async createCards(data: {
    deckId: string;
    cards: Array<{ front: string; back: string; tags?: string[]; difficulty?: string }>;
  }): Promise<FlashcardResponse[]> {
    try {
      return await flashcardApi.batchCreate(data);
    } catch (error) {
      if (!navigator.onLine && syncEngine) {
        const results: FlashcardResponse[] = [];
        for (const card of data.cards) {
          const id = crypto.randomUUID();
          await syncEngine.queueChange("flashcards", id, "create", {
            deckId: data.deckId,
            ...card,
          });
          results.push({
            id,
            deckId: data.deckId,
            front: card.front,
            back: card.back,
            tags: card.tags ?? [],
            difficulty: card.difficulty ?? "normal",
            source: { type: "manual" },
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
        return results;
      }
      throw error;
    }
  },

  async updateCard(
    id: string,
    data: Partial<{
      front: string;
      back: string;
      tags: string[];
      difficulty: string;
    }>
  ): Promise<FlashcardResponse> {
    try {
      const card = await flashcardApi.update(id, data);
      if (syncStorage) {
        await syncStorage.cacheCards([card as unknown as Record<string, unknown>]);
      }
      return card;
    } catch (error) {
      if (!navigator.onLine && syncEngine) {
        await syncEngine.queueChange("flashcards", id, "update", data);
      }
      throw error;
    }
  },

  async deleteCard(id: string): Promise<void> {
    try {
      await flashcardApi.delete(id);
    } catch (error) {
      if (!navigator.onLine && syncEngine) {
        await syncEngine.queueChange("flashcards", id, "delete", {});
        return;
      }
      throw error;
    }
  },

  // --- Study ---

  /** Best effort: without it, the first rating creates the session on the server. */
  async startSession(deckId: string, sessionId: string): Promise<SessionResponse | null> {
    try {
      return await studyApi.startSession(deckId, sessionId);
    } catch {
      return null;
    }
  },

  async endSession(sessionId: string): Promise<void> {
    try {
      await studyApi.endSession(sessionId);
    } catch {
      // Fire-and-forget — best effort
    }
  },

  // --- Dashboard ---

  async getStats(): Promise<DashboardStats> {
    const CACHE_KEY = "versado:dashboard-stats";
    try {
      const stats = await dashboardApi.getStats();
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(stats));
      } catch {
        // localStorage full — ignore
      }
      return stats;
    } catch (error) {
      if (!navigator.onLine) {
        const cached = localStorage.getItem(CACHE_KEY);
        if (cached) return JSON.parse(cached) as DashboardStats;
      }
      throw error;
    }
  },

  /**
   * The cards to study. Offline, they come from this device; without a copy of the deck here,
   * the error is thrown, so "could not load" never looks like "nothing to study".
   */
  async getStudyCards(deckId: string, queue: StudyQueue): Promise<DueCard[]> {
    const waiting = await waitingProgressIds();
    try {
      // Cards added since the last visit need a progress record before they can be due
      await studyApi.initProgress(deckId);
      const all = await studyApi.getStudyCards(deckId, queue);
      // The server does not know the ratings that still wait on this device
      const cards = all.filter((card) => !waiting.has(card.progress.id));
      await syncStorage?.cacheCards(cards.map((card) => card.flashcard) as unknown as Row[]);
      await syncStorage?.cacheCardProgress(cards.map((card) => card.progress) as unknown as Row[]);
      return cards;
    } catch (error) {
      const deck = isUnreachable(error) ? await cachedDeck(deckId) : [];
      if (deck.length === 0) throw error;
      return deck.filter((card) => isDue(card) === (queue === "due")).slice(0, OFFLINE_QUEUE_LIMIT);
    }
  },

  async getDeckSchedule(deckId: string): Promise<DeckSchedule> {
    try {
      return await studyApi.getDeckStats(deckId);
    } catch (error) {
      const deck = isUnreachable(error) ? await cachedDeck(deckId) : [];
      if (deck.length === 0) throw error;
      const later = deck.filter((card) => !isDue(card));
      const due = deck.filter(isDue);
      return {
        total: deck.length,
        mastered: deck.filter((card) => card.progress.status === "mastered").length,
        dueToday: due.length,
        dueCardIds: due.map((card) => card.flashcard.id),
        nextDueAt: later[0]?.progress.dueDate ?? null,
      };
    }
  },

  /**
   * Save one rating. "queued": it waits on this device and is sent when the server can be reached
   * (plans with offline study only). Throws when the rating is not saved anywhere; sending the
   * same `review` again is always safe.
   */
  async submitReview(card: DueCard, review: ReviewInput): Promise<"saved" | "queued"> {
    try {
      const { updatedProgress } = await studyApi.submitReview(review);
      await syncStorage?.cacheCardProgress([updatedProgress as unknown as Row]).catch(() => {});
      return "saved";
    } catch (error) {
      if (!isUnreachable(error) || !syncEngine || !syncStorage) throw error;

      const { progressId, ...rating } = review;
      const answeredAt = new Date();
      await syncEngine.queueChange("card-progress", progressId, "update", {
        ...rating,
        answeredAt: answeredAt.toISOString(),
      });
      if (!review.practice) {
        // What the server will store, so the card is not offered again meanwhile
        const { nextReviewDate, ...next } = scheduleReview(card.progress, review.rating, {
          forceMaster: review.forceMaster,
          now: answeredAt,
        });
        const progress = { ...card.progress, ...next, dueDate: nextReviewDate.toISOString(), version: review.version + 1 };
        await syncStorage.cacheCardProgress([progress as unknown as Row]).catch(() => {});
      }
      return "queued";
    }
  },
};

type Row = Record<string, unknown>;
type StudyQueue = "due" | "practice";

/** Same size as the server's queue. */
const OFFLINE_QUEUE_LIMIT = 20;

/** The request never got an answer: no connection, or the server is down. */
export function isUnreachable(error: unknown): boolean {
  return !navigator.onLine || (error instanceof ApiError && error.status === 0);
}

const isDue = (card: DueCard) => card.progress.dueDate <= new Date().toISOString();

/** Cards with a rating that is still on its way to the server. */
async function waitingProgressIds(): Promise<Set<string>> {
  const outbox = (await syncStorage?.getOutbox().catch(() => [])) ?? [];
  return new Set(
    outbox
      .filter((entry) => entry.collection === "card-progress" && !entry.data.practice)
      .map((entry) => entry.entityId)
  );
}

/** This device's copy of a deck, the card that is due first on top. Empty when there is none. */
async function cachedDeck(deckId: string): Promise<DueCard[]> {
  if (!syncStorage) return [];
  const [flashcards, progress] = await Promise.all([
    syncStorage.getCachedCards(deckId) as unknown as Promise<FlashcardResponse[]>,
    syncStorage.getCachedCardProgress(deckId) as unknown as Promise<CardProgressResponse[]>,
  ]);
  const byId = new Map(flashcards.map((card) => [card.id, card]));
  return progress
    .flatMap((p) => {
      const flashcard = byId.get(p.cardId);
      return flashcard ? [{ progress: p, flashcard }] : [];
    })
    .sort((a, b) => a.progress.dueDate.localeCompare(b.progress.dueDate));
}
