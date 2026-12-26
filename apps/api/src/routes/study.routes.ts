import { Hono, type Context } from "hono";
import { eq, and, gte, sql, asc, desc, type SQL } from "drizzle-orm";
import {
  submitReviewSchema,
  startSessionSchema,
  idSchema,
} from "@versado/validation";
import { db } from "../db";
import { cardProgress, flashcards, decks, studySessions } from "../db/schema";
import { AppError } from "../middleware/error-handler";
import { validate } from "../lib/validate";
import { checkDeckAccess, isReadableBy } from "../lib/deck-access";
import { countCards, dueCardIds, isDue, isNotDue } from "../lib/due-cards";
import { applyReview, sessionStats } from "../services/review.service";

export const studyRoutes = new Hono();

// Cards due now, oldest first
studyRoutes.get("/decks/:deckId/due", async (c) => {
  const { deckId, limit } = queueParams(c);
  return c.json(await cardsInDeck(c.get("user").id, deckId, limit, isDue(new Date()), asc(cardProgress.dueDate)));
});

// Cards not due yet, in random order, for learners who want to practice ahead of their schedule
studyRoutes.get("/decks/:deckId/practice", async (c) => {
  const { deckId, limit } = queueParams(c);
  return c.json(await cardsInDeck(c.get("user").id, deckId, limit, isNotDue(new Date()), sql`random()`));
});

function queueParams(c: Context) {
  return {
    deckId: validate(idSchema, c.req.param("deckId")),
    limit: Math.min(Number(c.req.query("limit") ?? 20), 100),
  };
}

function cardsInDeck(userId: string, deckId: string, limit: number, which: SQL, order: SQL) {
  return db
    .select({
      progress: cardProgress,
      flashcard: flashcards,
    })
    .from(cardProgress)
    .innerJoin(flashcards, eq(cardProgress.cardId, flashcards.id))
    .innerJoin(decks, eq(flashcards.deckId, decks.id))
    .where(
      and(
        isReadableBy(userId),
        eq(cardProgress.deckId, deckId),
        eq(cardProgress.userId, userId),
        eq(cardProgress.tombstone, false),
        eq(flashcards.tombstone, false),
        which
      )
    )
    .orderBy(order)
    .limit(limit);
}

// Get deck study stats
studyRoutes.get("/decks/:deckId/stats", async (c) => {
  const user = c.get("user");
  const deckId = validate(idSchema, c.req.param("deckId"));
  await checkDeckAccess(user.id, deckId);

  const allProgress = await db
    .select()
    .from(cardProgress)
    .where(
      and(
        eq(cardProgress.deckId, deckId),
        eq(cardProgress.userId, user.id),
        eq(cardProgress.tombstone, false)
      )
    );

  const totalCards = await db
    .select()
    .from(flashcards)
    .where(and(eq(flashcards.deckId, deckId), eq(flashcards.tombstone, false)));

  const now = new Date();
  const counts = (await countCards(user.id, [deckId], now)).get(deckId);
  const due = await dueCardIds(user.id, deckId, now);
  const liveCards = new Set(totalCards.map((card) => card.id));
  const upcoming = allProgress
    .filter((p) => p.dueDate > now && liveCards.has(p.cardId))
    .map((p) => p.dueDate.getTime());

  const stats = {
    total: totalCards.length,
    new: counts?.new ?? 0,
    learning: allProgress.filter(
      (p) => p.status === "learning" || p.status === "relearning"
    ).length,
    review: allProgress.filter((p) => p.status === "review").length,
    mastered: counts?.mastered ?? 0,
    dueToday: due.length,
    dueCardIds: due,
    nextDueAt: upcoming.length > 0 ? new Date(Math.min(...upcoming)).toISOString() : null,
  };

  return c.json(stats);
});

// Submit a review
studyRoutes.post("/review", async (c) => {
  const data = validate(submitReviewSchema, await c.req.json());
  return c.json(await applyReview(c.get("user"), data));
});

// Start a new study session
studyRoutes.post("/sessions", async (c) => {
  const user = c.get("user");
  const body = await c.req.json();
  const data = validate(startSessionSchema, body);

  const deckResults = await db
    .select()
    .from(decks)
    .where(and(eq(decks.id, data.deckId), eq(decks.tombstone, false)))
    .limit(1);

  if (!deckResults[0]) {
    throw new AppError(404, "Deck not found", "NOT_FOUND");
  }
  await checkDeckAccess(user.id, data.deckId);

  const [created] = await db
    .insert(studySessions)
    .values({ id: data.id, userId: user.id, deckId: data.deckId })
    .onConflictDoNothing()
    .returning();
  if (created) return c.json(created, 201);

  // The session's first answer got here before this request
  const [existing] = await db
    .select()
    .from(studySessions)
    .where(and(eq(studySessions.id, data.id!), eq(studySessions.userId, user.id)));
  if (!existing) {
    throw new AppError(404, "Session not found", "NOT_FOUND");
  }
  return c.json(existing);
});

// End a study session
studyRoutes.patch("/sessions/:id/end", async (c) => {
  const user = c.get("user");
  const id = validate(idSchema, c.req.param("id"));

  const results = await db
    .select()
    .from(studySessions)
    .where(and(eq(studySessions.id, id), eq(studySessions.userId, user.id)))
    .limit(1);

  const session = results[0];
  if (!session) {
    throw new AppError(404, "Session not found", "NOT_FOUND");
  }

  const rows = await db
    .update(studySessions)
    .set({
      endedAt: new Date(),
      stats: sessionStats(session.reviews),
    })
    .where(eq(studySessions.id, id))
    .returning();

  return c.json(rows[0]!);
});

// Initialize card progress for new cards
studyRoutes.post("/decks/:deckId/init-progress", async (c) => {
  const user = c.get("user");
  const deckId = validate(idSchema, c.req.param("deckId"));
  await checkDeckAccess(user.id, deckId);

  const allCards = await db
    .select()
    .from(flashcards)
    .where(and(eq(flashcards.deckId, deckId), eq(flashcards.tombstone, false)));

  const existingProgress = await db
    .select({ cardId: cardProgress.cardId })
    .from(cardProgress)
    .where(
      and(eq(cardProgress.deckId, deckId), eq(cardProgress.userId, user.id))
    );

  const existingCardIds = new Set(existingProgress.map((p) => p.cardId));
  const newCards = allCards
    .filter((card) => !existingCardIds.has(card.id));

  if (newCards.length === 0) {
    return c.json([]);
  }

  const progressRecords = await db
    .insert(cardProgress)
    .values(
      newCards.map((card) => ({
        userId: user.id,
        cardId: card.id,
        deckId,
      }))
    )
    .returning();

  return c.json(progressRecords, 201);
});

// List study sessions (history)
studyRoutes.get("/sessions", async (c) => {
  const user = c.get("user");
  const limit = Math.min(Number(c.req.query("limit") ?? 20), 50);
  const offset = Number(c.req.query("offset") ?? 0);
  // `?studied=true` leaves out sessions that were opened and closed without rating a card
  const which = and(
    eq(studySessions.userId, user.id),
    c.req.query("studied") === "true" ? sql`jsonb_array_length(${studySessions.reviews}) > 0` : undefined
  );

  const sessions = await db
    .select({
      id: studySessions.id,
      deckId: studySessions.deckId,
      deckName: decks.name,
      /** The name outlives the deck; its page does not. */
      deckDeleted: sql<boolean>`coalesce(${decks.tombstone}, true)`,
      startedAt: studySessions.startedAt,
      endedAt: studySessions.endedAt,
      reviews: studySessions.reviews,
      stats: studySessions.stats,
    })
    .from(studySessions)
    .leftJoin(decks, eq(studySessions.deckId, decks.id))
    .where(which)
    .orderBy(desc(studySessions.startedAt))
    .limit(limit)
    .offset(offset);

  const [countResult] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(studySessions)
    .where(which);

  return c.json({
    sessions,
    total: countResult?.count ?? 0,
  });
});

// Detailed study stats
studyRoutes.get("/stats/detailed", async (c) => {
  const user = c.get("user");

  // Card status distribution across all decks
  const statusCounts = await db
    .select({
      status: cardProgress.status,
      count: sql<number>`count(*)::int`,
    })
    .from(cardProgress)
    .where(and(eq(cardProgress.userId, user.id), eq(cardProgress.tombstone, false)))
    .groupBy(cardProgress.status);

  const cardDistribution: Record<string, number> = {};
  for (const row of statusCounts) {
    cardDistribution[row.status] = row.count;
  }

  // Daily review counts and accuracy for last 14 days
  const fourteenDaysAgo = new Date();
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
  fourteenDaysAgo.setHours(0, 0, 0, 0);

  const recentSessions = await db
    .select({
      startedAt: studySessions.startedAt,
      reviews: studySessions.reviews,
    })
    .from(studySessions)
    .where(
      and(
        eq(studySessions.userId, user.id),
        gte(studySessions.startedAt, fourteenDaysAgo)
      )
    )
    .orderBy(studySessions.startedAt);

  // Aggregate by day using individual review ratings
  const dailyData: Record<string, { reviews: number; correct: number; total: number }> = {};
  for (let i = 0; i < 14; i++) {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    const key = d.toISOString().slice(0, 10);
    dailyData[key] = { reviews: 0, correct: 0, total: 0 };
  }

  for (const session of recentSessions) {
    const key = new Date(session.startedAt).toISOString().slice(0, 10);
    if (dailyData[key]) {
      const reviewsArr = session.reviews as Array<{ rating: number }> | null;
      if (reviewsArr && reviewsArr.length > 0) {
        dailyData[key].reviews += reviewsArr.length;
        dailyData[key].total += reviewsArr.length;
        dailyData[key].correct += reviewsArr.filter((r) => r.rating >= 3).length;
      }
    }
  }

  const dailyReviews = Object.entries(dailyData).map(([date, data]) => ({
    date,
    reviews: data.reviews,
    accuracy: data.total > 0 ? Math.round((data.correct / data.total) * 100) : null,
  }));

  // Total sessions count
  const [sessionCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(studySessions)
    .where(eq(studySessions.userId, user.id));

  return c.json({
    cardDistribution,
    dailyReviews,
    totalSessions: sessionCount?.count ?? 0,
  });
});
