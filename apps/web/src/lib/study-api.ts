import type { ReviewRating } from "@versado/algorithms";
import { apiClient } from "./api-client";
import type { FlashcardResponse } from "./deck-api";

export interface CardProgressResponse {
  id: string;
  userId: string;
  cardId: string;
  deckId: string;
  easeFactor: number;
  interval: number;
  repetitions: number;
  status: string;
  dueDate: string;
  lastReviewedAt: string | null;
  version: number;
}

export interface DueCard {
  progress: CardProgressResponse;
  flashcard: FlashcardResponse;
}

export interface DeckStudyStats {
  total: number;
  new: number;
  learning: number;
  review: number;
  mastered: number;
  /** Cards due now: the same cards the due queue serves. */
  dueToday: number;
  /** When the next card that is not due yet comes back. */
  nextDueAt: string | null;
}

/** What the study screen needs to know about a deck besides its queue. */
export type DeckSchedule = Pick<DeckStudyStats, "total" | "dueToday" | "nextDueAt">;

export interface ReviewInput {
  progressId: string;
  /** The card's version when it was shown, so the server applies a rating once. */
  version: number;
  /** Names this answer: sending it again changes nothing. Kept in the session. */
  reviewId: string;
  sessionId: string;
  rating: ReviewRating;
  responseTimeMs: number;
  forceMaster?: boolean;
  /** Logged in the session; the card's schedule stays untouched. */
  practice?: boolean;
}

export interface ReviewResult {
  updatedProgress: CardProgressResponse;
  nextReviewDate: string;
}

export interface SessionResponse {
  id: string;
  userId: string | null;
  deckId: string;
  startedAt: string;
  endedAt: string | null;
  reviews: Array<{
    id: string;
    cardId: string;
    rating: 1 | 2 | 3 | 4;
    responseTimeMs: number;
    reviewedAt: string;
  }>;
  stats: {
    cardsStudied: number;
    correctCount: number;
    incorrectCount: number;
    averageTimeMs: number;
  };
}

export interface SessionHistoryItem {
  id: string;
  deckId: string;
  deckName: string | null;
  startedAt: string;
  endedAt: string | null;
  reviews: Array<{ rating: number }> | null;
  stats: {
    cardsStudied: number;
    correctCount: number;
    incorrectCount: number;
    averageTimeMs: number;
  } | null;
}

export interface DetailedStats {
  cardDistribution: Record<string, number>;
  dailyReviews: Array<{
    date: string;
    reviews: number;
    accuracy: number | null;
  }>;
  totalSessions: number;
}

const REVIEW_TIMEOUT_MS = 15_000;

export const studyApi = {
  /** The cards due now, or for practice the ones that are not. */
  getStudyCards(deckId: string, queue: "due" | "practice") {
    return apiClient<DueCard[]>(`/api/study/decks/${deckId}/${queue}`);
  },

  getDeckStats(deckId: string) {
    return apiClient<DeckStudyStats>(`/api/study/decks/${deckId}/stats`);
  },

  submitReview(review: ReviewInput) {
    return apiClient<ReviewResult>("/api/study/review", {
      method: "POST",
      body: JSON.stringify(review),
      // Safe to give up on: a rating the server did store is recognized when it is sent again
      signal: AbortSignal.timeout(REVIEW_TIMEOUT_MS),
    });
  },

  startSession(deckId: string, id?: string) {
    return apiClient<SessionResponse>("/api/study/sessions", {
      method: "POST",
      body: JSON.stringify({ id, deckId }),
    });
  },

  endSession(sessionId: string) {
    return apiClient<SessionResponse>(
      `/api/study/sessions/${sessionId}/end`,
      { method: "PATCH" }
    );
  },

  initProgress(deckId: string, limit?: number) {
    const query = limit ? `?limit=${limit}` : "";
    return apiClient<CardProgressResponse[]>(
      `/api/study/decks/${deckId}/init-progress${query}`,
      { method: "POST" }
    );
  },

  getSessions(limit?: number, offset?: number) {
    const params = new URLSearchParams();
    if (limit) params.set("limit", String(limit));
    if (offset) params.set("offset", String(offset));
    const qs = params.toString();
    return apiClient<{ sessions: SessionHistoryItem[]; total: number }>(
      `/api/study/sessions${qs ? `?${qs}` : ""}`
    );
  },

  getDetailedStats() {
    return apiClient<DetailedStats>("/api/study/stats/detailed");
  },
};
