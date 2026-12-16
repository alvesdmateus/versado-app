import { describe, test, expect, beforeEach } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { cardProgress, decks, flashcards, studySessions } from "../db/schema";
import {
  authRequest,
  cleanDatabase,
  createTestUser,
  createTestDeck,
  createTestFlashcard,
} from "./setup";

describe("Dashboard Routes", () => {
  beforeEach(async () => {
    await cleanDatabase();
  });

  describe("GET /api/dashboard", () => {
    test("returns dashboard stats shape", async () => {
      const { user, token } = await createTestUser();
      await createTestDeck(user.id, { name: "My Deck" });

      const res = await authRequest("/api/dashboard", token);
      expect(res.status).toBe(200);
      const body = await res.json();

      expect(typeof body.mastered).toBe("number");
      expect(typeof body.dueToday).toBe("number");
      expect(typeof body.accuracy).toBe("number");
      expect(typeof body.streakDays).toBe("number");
      expect(typeof body.streakActive).toBe("boolean");
      expect(Array.isArray(body.decks)).toBe(true);
      expect(body.decks).toHaveLength(1);
      expect(body.decks[0].name).toBe("My Deck");
    });

    test("returns empty stats for new user", async () => {
      const { token } = await createTestUser();

      const res = await authRequest("/api/dashboard", token);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.mastered).toBe(0);
      expect(body.dueToday).toBe(0);
      expect(body.accuracy).toBe(0);
      expect(body.streakDays).toBe(0);
      expect(body.decks).toHaveLength(0);
    });
  });

  test("each deck counts its live cards: mastered, new and due", async () => {
    const { user, token } = await createTestUser();
    const deck = await createTestDeck(user.id, { name: "Counted" });
    const add = async (status: "new" | "learning" | "mastered", dueDate: Date) => {
      const card = await createTestFlashcard(deck.id);
      await db.insert(cardProgress).values({ userId: user.id, cardId: card.id, deckId: deck.id, status, dueDate });
      return card;
    };
    const past = new Date(Date.now() - 1000);
    const later = new Date(Date.now() + 5 * 86_400_000);
    await add("mastered", later);
    await add("learning", past);
    await createTestFlashcard(deck.id); // never studied: no progress record
    const deleted = await add("mastered", past);
    await db.update(flashcards).set({ tombstone: true }).where(eq(flashcards.id, deleted.id));

    const body = await (await authRequest("/api/dashboard", token)).json();
    expect(body.decks[0]).toMatchObject({ cardCount: 3, masteredCount: 1, newCount: 1, dueCount: 2, progress: 33 });

    const stats = await (await authRequest(`/api/study/decks/${deck.id}/stats`, token)).json();
    expect(stats).toMatchObject({ total: 3, mastered: 1, new: 1, dueToday: 2 });
    expect(stats.dueCardIds).toHaveLength(2);
    expect(stats.dueCardIds).not.toContain(deleted.id);
  });

  test("history files a session under the learner's own day", async () => {
    const { user, token } = await createTestUser();
    const deck = await createTestDeck(user.id);
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    await db.insert(studySessions).values({
      userId: user.id,
      deckId: deck.id,
      startedAt: new Date(`${yesterday}T01:30:00Z`),
      stats: { cardsStudied: 4, correctCount: 3, incorrectCount: 1, averageTimeMs: 0 },
    });
    const studiedOn = async (query: string) => {
      const { days } = await (await authRequest(`/api/dashboard/history${query}`, token)).json();
      expect(days).toHaveLength(90);
      return days.filter((d: { cardsStudied: number }) => d.cardsStudied > 0).map((d: { date: string }) => d.date);
    };
    const dayBefore = new Date(Date.parse(yesterday) - 86_400_000).toISOString().slice(0, 10);

    expect(await studiedOn("")).toEqual([yesterday]);
    expect(await studiedOn("?timeZone=America/Sao_Paulo")).toEqual([dayBefore]);
    expect(await studiedOn("?timeZone=Not/AZone")).toEqual([yesterday]);
  });

  test("the session list can leave out empty sessions, and says when a deck is gone", async () => {
    const { user, token } = await createTestUser();
    const deck = await createTestDeck(user.id, { name: "Gone" });
    const review = { id: crypto.randomUUID(), cardId: crypto.randomUUID(), rating: 3 as const, responseTimeMs: 1, reviewedAt: new Date().toISOString() };
    await db.insert(studySessions).values([
      { userId: user.id, deckId: deck.id },
      { userId: user.id, deckId: deck.id, reviews: [review] },
    ]);
    const list = async (query: string) => (await authRequest(`/api/study/sessions${query}`, token)).json();

    expect((await list("")).total).toBe(2);
    const studied = await list("?studied=true");
    expect(studied.total).toBe(1);
    expect(studied.sessions).toHaveLength(1);
    expect(studied.sessions[0]).toMatchObject({ deckName: "Gone", deckDeleted: false });

    await db.update(decks).set({ tombstone: true }).where(eq(decks.id, deck.id));
    expect((await list("?studied=true")).sessions[0]).toMatchObject({ deckName: "Gone", deckDeleted: true });
  });
});
