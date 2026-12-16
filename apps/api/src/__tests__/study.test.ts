import { describe, test, expect, beforeEach } from "bun:test";
import {
  authRequest,
  cleanDatabase,
  createTestUser,
  createTestDeck,
  createTestFlashcard,
} from "./setup";
import { eq } from "drizzle-orm";
import { scheduleReview } from "@versado/algorithms";
import { db } from "../db";
import { cardProgress, decks, studySessions } from "../db/schema";

const DAY = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);
const daysUntil = (date: Date) => Math.round((date.getTime() - Date.now()) / DAY);

async function studiedCard(
  userId: string,
  deckId: string,
  progress: Partial<typeof cardProgress.$inferInsert>
) {
  const card = await createTestFlashcard(deckId);
  const [row] = await db
    .insert(cardProgress)
    .values({ userId, deckId, cardId: card.id, ...progress })
    .returning();
  return row!;
}

async function progressOf(id: string) {
  const [row] = await db.select().from(cardProgress).where(eq(cardProgress.id, id));
  return row!;
}

async function cardIds(token: string, deckId: string, queue: "due" | "practice"): Promise<string[]> {
  const res = await authRequest(`/api/study/decks/${deckId}/${queue}`, token);
  expect(res.status).toBe(200);
  return (await res.json()).map((row: { flashcard: { id: string } }) => row.flashcard.id);
}

function review(token: string, body: Record<string, unknown>) {
  return authRequest("/api/study/review", token, { method: "POST", body: JSON.stringify(body) });
}

describe("Study Routes", () => {
  beforeEach(async () => {
    await cleanDatabase();
  });

  describe("POST /api/study/sessions", () => {
    test("starts a study session", async () => {
      const { user, token } = await createTestUser();
      const deck = await createTestDeck(user.id);

      const res = await authRequest("/api/study/sessions", token, {
        method: "POST",
        body: JSON.stringify({ deckId: deck.id }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.deckId).toBe(deck.id);
      expect(body.userId).toBe(user.id);
      expect(body.endedAt).toBeNull();
    });

    test("returns 404 for nonexistent deck", async () => {
      const { token } = await createTestUser();
      const fakeId = "550e8400-e29b-41d4-a716-446655440000";

      const res = await authRequest("/api/study/sessions", token, {
        method: "POST",
        body: JSON.stringify({ deckId: fakeId }),
      });
      expect(res.status).toBe(404);
    });
  });

  describe("GET /api/study/decks/:deckId/due", () => {
    test("returns due cards", async () => {
      const { user, token } = await createTestUser();
      const deck = await createTestDeck(user.id);
      const card = await createTestFlashcard(deck.id);

      // Create card progress with past due date
      await db.insert(cardProgress).values({
        userId: user.id,
        cardId: card.id,
        deckId: deck.id,
        dueDate: new Date(Date.now() - 60000), // 1 min ago
      });

      const res = await authRequest(
        `/api/study/decks/${deck.id}/due`,
        token
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(1);
      expect(body[0].flashcard.id).toBe(card.id);
    });

    test("leaves out cards scheduled for later, and brings a mastered card back on its date", async () => {
      const { user, token } = await createTestUser();
      const deck = await createTestDeck(user.id);
      const later = await studiedCard(user.id, deck.id, { status: "review", dueDate: inDays(3) });
      const mastered = await studiedCard(user.id, deck.id, { status: "mastered", dueDate: inDays(20) });
      const back = await studiedCard(user.id, deck.id, { status: "mastered", dueDate: inDays(-1) });

      expect(await cardIds(token, deck.id, "due")).toEqual([back.cardId]);
      expect((await cardIds(token, deck.id, "practice")).sort()).toEqual([later.cardId, mastered.cardId].sort());
    });
  });

  describe("due counts", () => {
    test("the dashboard, the deck stats and the queue agree", async () => {
      const { user, token } = await createTestUser();
      const resting = await createTestDeck(user.id, { name: "Nothing due" });
      const waiting = await createTestDeck(user.id, { name: "Second deck" });
      const next = await studiedCard(user.id, resting.id, { status: "review", dueDate: inDays(2) });
      await studiedCard(user.id, resting.id, { status: "review", dueDate: inDays(9) });
      await studiedCard(user.id, waiting.id, { status: "review", dueDate: inDays(-1) });
      await studiedCard(user.id, waiting.id, { status: "mastered", dueDate: inDays(30) });
      await studiedCard(user.id, waiting.id, { status: "review", dueDate: inDays(-1), tombstone: true });
      await createTestFlashcard(waiting.id); // new card, no progress record yet
      const deleted = await createTestDeck(user.id, { name: "Deleted" });
      await studiedCard(user.id, deleted.id, { dueDate: inDays(-1) });
      await db.update(decks).set({ tombstone: true }).where(eq(decks.id, deleted.id));

      const dashboard = await (await authRequest("/api/dashboard", token)).json();
      expect(dashboard.dueToday).toBe(2);
      const perDeck = Object.fromEntries(
        dashboard.decks.map((d: { name: string; dueCount: number }) => [d.name, d.dueCount])
      );
      expect(perDeck).toEqual({ "Nothing due": 0, "Second deck": 2 });

      for (const deck of [resting, waiting]) {
        await authRequest(`/api/study/decks/${deck.id}/init-progress`, token, { method: "POST" });
        const stats = await (await authRequest(`/api/study/decks/${deck.id}/stats`, token)).json();
        expect(stats.dueToday).toBe(perDeck[deck.name]);
        expect(await cardIds(token, deck.id, "due")).toHaveLength(perDeck[deck.name]);
      }
      const stats = await (await authRequest(`/api/study/decks/${resting.id}/stats`, token)).json();
      expect(stats.nextDueAt).toBe(next.dueDate.toISOString());
    });
  });

  describe("POST /api/study/review", () => {
    test("submits a review and updates SM-2 state", async () => {
      const { user, token } = await createTestUser();
      const deck = await createTestDeck(user.id);
      const card = await createTestFlashcard(deck.id);

      const [progress] = await db
        .insert(cardProgress)
        .values({
          userId: user.id,
          cardId: card.id,
          deckId: deck.id,
        })
        .returning();

      const res = await authRequest("/api/study/review", token, {
        method: "POST",
        body: JSON.stringify({
          progressId: progress!.id,
          rating: 3,
          responseTimeMs: 3000,
        }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.updatedProgress).toBeDefined();
      expect(body.nextReviewDate).toBeDefined();
    });

    test("a lapse brings the card back tomorrow and starts it over", async () => {
      const { user, token } = await createTestUser();
      const deck = await createTestDeck(user.id);
      const card = await studiedCard(user.id, deck.id, {
        status: "review",
        interval: 15,
        repetitions: 3,
        dueDate: inDays(-1),
      });

      const res = await review(token, { progressId: card.id, rating: 1, version: 1 });
      expect(res.status).toBe(200);
      const after = await progressOf(card.id);
      expect(after).toMatchObject({ interval: 1, repetitions: 0, status: "relearning", version: 2 });
      expect(daysUntil(after.dueDate)).toBe(1);
      expect(await cardIds(token, deck.id, "due")).toEqual([]);
    });

    test.each([1, 2, 3, 4] as const)("rating %i stores the interval the buttons show", async (rating) => {
      const { user, token } = await createTestUser();
      const deck = await createTestDeck(user.id);
      const card = await studiedCard(user.id, deck.id, { interval: 6, repetitions: 2, dueDate: inDays(-1) });

      await review(token, { progressId: card.id, rating, version: 1 });
      const after = await progressOf(card.id);
      const shown = scheduleReview(card, rating).interval;
      expect(after.interval).toBe(shown);
      expect(daysUntil(after.dueDate)).toBe(shown);
    });

    test("a rating sent twice, or twice at once, counts once", async () => {
      const { user, token } = await createTestUser();
      const deck = await createTestDeck(user.id);
      for (const together of [false, true]) {
        const card = await studiedCard(user.id, deck.id, { interval: 6, repetitions: 2, dueDate: inDays(-1) });
        const sessionId = crypto.randomUUID();
        const send = () =>
          review(token, {
            progressId: card.id,
            rating: 3,
            version: 1,
            sessionId,
            reviewId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
          });

        const answers = together ? await Promise.all([send(), send()]) : [await send(), await send()];
        expect(answers.map((res) => res.status)).toEqual([200, 200]);
        const bodies = await Promise.all(answers.map((res) => res.json()));
        expect(bodies.map((body) => body.duplicate).sort()).toEqual([false, true]);
        expect(await progressOf(card.id)).toMatchObject({ interval: 15, repetitions: 3, version: 2 });

        const [session] = await db.select().from(studySessions).where(eq(studySessions.id, sessionId));
        expect(session!.reviews).toHaveLength(1);
        expect(session!.stats).toMatchObject({ cardsStudied: 1, correctCount: 1 });
      }
    });

    test("a different rating for a card that already moved on is a conflict", async () => {
      const { user, token } = await createTestUser();
      const deck = await createTestDeck(user.id);
      const card = await studiedCard(user.id, deck.id, { interval: 6, repetitions: 2, dueDate: inDays(-1) });

      expect((await review(token, { progressId: card.id, rating: 3, version: 1 })).status).toBe(200);
      const once = await progressOf(card.id);
      const res = await review(token, {
        progressId: card.id,
        rating: 1,
        version: 1,
        sessionId: crypto.randomUUID(),
        reviewId: crypto.randomUUID(),
      });
      expect(res.status).toBe(409);
      expect(await progressOf(card.id)).toEqual(once);
    });

    test("mastering a card updates the deck's count, and a lapse takes it back", async () => {
      const { user, token } = await createTestUser();
      const deck = await createTestDeck(user.id);
      const card = await studiedCard(user.id, deck.id, {});
      const mastered = async () =>
        (await db.select().from(decks).where(eq(decks.id, deck.id)))[0]!.stats.masteredCards;

      await review(token, { progressId: card.id, rating: 4, forceMaster: true, version: 1 });
      expect(await mastered()).toBe(1);
      await review(token, { progressId: card.id, rating: 1, version: 2 });
      expect(await mastered()).toBe(0);
    });

    test("practice leaves the schedule alone and still shows in the session", async () => {
      const { user, token } = await createTestUser();
      const deck = await createTestDeck(user.id);
      const card = await studiedCard(user.id, deck.id, { interval: 6, repetitions: 2, dueDate: inDays(4) });
      const session = await (
        await authRequest("/api/study/sessions", token, {
          method: "POST",
          body: JSON.stringify({ deckId: deck.id }),
        })
      ).json();

      const res = await review(token, {
        progressId: card.id,
        rating: 1,
        version: 1,
        sessionId: session.id,
        practice: true,
      });
      expect(res.status).toBe(200);
      expect(await progressOf(card.id)).toEqual(card);

      const ended = await (
        await authRequest(`/api/study/sessions/${session.id}/end`, token, { method: "PATCH" })
      ).json();
      expect(ended.stats.cardsStudied).toBe(1);
      expect(ended.reviews[0]).toMatchObject({ cardId: card.cardId, rating: 1, practice: true });
    });

    test("returns 404 for nonexistent progress", async () => {
      const { token } = await createTestUser();
      const fakeId = "550e8400-e29b-41d4-a716-446655440000";

      const res = await authRequest("/api/study/review", token, {
        method: "POST",
        body: JSON.stringify({
          progressId: fakeId,
          rating: 3,
        }),
      });
      expect(res.status).toBe(404);
    });
  });

  describe("POST /api/study/decks/:deckId/init-progress", () => {
    test("initializes progress for new cards", async () => {
      const { user, token } = await createTestUser();
      const deck = await createTestDeck(user.id);
      await createTestFlashcard(deck.id, { front: "Q1", back: "A1" });
      await createTestFlashcard(deck.id, { front: "Q2", back: "A2" });

      const res = await authRequest(
        `/api/study/decks/${deck.id}/init-progress`,
        token,
        { method: "POST" }
      );
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body).toHaveLength(2);
    });

    test("does not create duplicate progress", async () => {
      const { user, token } = await createTestUser();
      const deck = await createTestDeck(user.id);
      await createTestFlashcard(deck.id);

      // Init first time
      await authRequest(
        `/api/study/decks/${deck.id}/init-progress`,
        token,
        { method: "POST" }
      );

      // Init second time
      const res = await authRequest(
        `/api/study/decks/${deck.id}/init-progress`,
        token,
        { method: "POST" }
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(0);
    });
  });
});
