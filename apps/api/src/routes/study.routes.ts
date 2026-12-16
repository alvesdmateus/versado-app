import { Hono, type Context } from "hono";
import { eq, and, gte, sql, asc, desc, type SQL } from "drizzle-orm";
import {
  submitReviewSchema,
  startSessionSchema,
  idSchema,
} from "@versado/validation";
import type { z } from "zod";
import { scheduleReview } from "@versado/algorithms";
import { db } from "../db";
import { cardProgress, flashcards, decks, studySessions } from "../db/schema";
import { AppError } from "../middleware/error-handler";
import { validate } from "../lib/validate";
import { countDueCards, isDue, isNotDue } from "../lib/due-cards";
import { getLimits, checkTrackCardLimit } from "../lib/feature-gates";
import { getTrack, isValidTrackId } from "@versado/core";
import { users } from "../db/schema";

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
    .where(
      and(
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
  const due = await countDueCards(user.id, [deckId], now);
  const liveCards = new Set(totalCards.map((card) => card.id));
  const upcoming = allProgress
    .filter((p) => p.dueDate > now && liveCards.has(p.cardId))
    .map((p) => p.dueDate.getTime());

  const stats = {
    total: totalCards.length,
    new: totalCards.length - allProgress.length,
    learning: allProgress.filter(
      (p) => p.status === "learning" || p.status === "relearning"
    ).length,
    review: allProgress.filter((p) => p.status === "review").length,
    mastered: allProgress.filter((p) => p.status === "mastered").length,
    dueToday: due.get(deckId) ?? 0,
    nextDueAt: upcoming.length > 0 ? new Date(Math.min(...upcoming)).toISOString() : null,
  };

  return c.json(stats);
});

// Submit a review
studyRoutes.post("/review", async (c) => {
  const user = c.get("user");
  const body = await c.req.json();
  const data = validate(submitReviewSchema, body);

  // Check daily review limit
  const limits = getLimits(user.tier);
  if (limits.dailyReviewLimit !== Infinity) {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [result] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(cardProgress)
      .where(
        and(
          eq(cardProgress.userId, user.id),
          gte(cardProgress.lastReviewedAt, todayStart)
        )
      );

    if ((result?.count ?? 0) >= limits.dailyReviewLimit) {
      throw new AppError(
        403,
        `Free plan is limited to ${limits.dailyReviewLimit} reviews per day. Go Fluent for unlimited reviews.`,
        "REVIEW_LIMIT_REACHED"
      );
    }
  }

  // Check track-based card limit
  const [userRow] = await db
    .select({ preferences: users.preferences })
    .from(users)
    .where(eq(users.id, user.id));
  const activeTrackId = userRow?.preferences?.activeTrackId;
  if (activeTrackId && isValidTrackId(activeTrackId)) {
    const track = getTrack(activeTrackId);
    await checkTrackCardLimit(user.id, user.tier, track.freeCardLimit);
  }

  const results = await db
    .select()
    .from(cardProgress)
    .where(
      and(
        eq(cardProgress.id, data.progressId),
        eq(cardProgress.userId, user.id)
      )
    )
    .limit(1);
  const progress = results[0];

  if (!progress) {
    throw new AppError(404, "Card progress not found", "NOT_FOUND");
  }

  const now = new Date();

  if (data.practice) {
    await logReview(user.id, progress.cardId, data, now, true);
    return c.json({ updatedProgress: progress, nextReviewDate: progress.dueDate });
  }

  // The card moved on since the learner saw it: this rating was already applied, or another
  // device got there first. Applying it again would push the next date twice.
  if (data.version !== undefined && data.version !== progress.version) {
    throw new AppError(409, "This card was just reviewed", "REVIEW_CONFLICT");
  }

  const next = scheduleReview(progress, data.rating, { forceMaster: data.forceMaster, now });

  // Optimistic lock: only apply if nobody reviewed this card since we read it. Two
  // overlapping submits (double tap, retry) would otherwise both apply SM-2 from the same
  // state and both append to the session and adjust the deck's mastered count.
  const rows = await db
    .update(cardProgress)
    .set({
      easeFactor: next.easeFactor,
      interval: next.interval,
      repetitions: next.repetitions,
      status: next.status,
      dueDate: next.nextReviewDate,
      lastReviewedAt: now,
      version: progress.version + 1,
    })
    .where(and(eq(cardProgress.id, progress.id), eq(cardProgress.version, progress.version)))
    .returning();

  if (rows.length === 0) {
    throw new AppError(409, "This card was just reviewed", "REVIEW_CONFLICT");
  }

  await logReview(user.id, progress.cardId, data, now, false);

  // Update deck stats when mastered status changes
  if (next.status === "mastered" && progress.status !== "mastered") {
    await db
      .update(decks)
      .set({
        stats: sql`jsonb_set(${decks.stats}, '{masteredCards}', to_jsonb((${decks.stats}->>'masteredCards')::int + 1))`,
      })
      .where(eq(decks.id, progress.deckId));
  } else if (next.status !== "mastered" && progress.status === "mastered") {
    await db
      .update(decks)
      .set({
        stats: sql`jsonb_set(${decks.stats}, '{masteredCards}', to_jsonb(GREATEST(0, (${decks.stats}->>'masteredCards')::int - 1)))`,
      })
      .where(eq(decks.id, progress.deckId));
  }

  return c.json({
    updatedProgress: rows[0]!,
    nextReviewDate: next.nextReviewDate,
  });
});

type ReviewData = z.input<typeof submitReviewSchema>;

/** Add the answer to the learner's study session, when there is one. */
async function logReview(userId: string, cardId: string, data: ReviewData, now: Date, practice: boolean) {
  if (!data.sessionId) return;
  const review = {
    id: crypto.randomUUID(),
    cardId,
    rating: data.rating,
    responseTimeMs: data.responseTimeMs ?? 0,
    reviewedAt: now.toISOString(),
    ...(practice && { practice }),
  };
  await db
    .update(studySessions)
    .set({ reviews: sql`${studySessions.reviews} || ${JSON.stringify([review])}::jsonb` })
    .where(and(eq(studySessions.id, data.sessionId), eq(studySessions.userId, userId)));
}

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

  const rows = await db
    .insert(studySessions)
    .values({
      userId: user.id,
      deckId: data.deckId,
    })
    .returning();

  return c.json(rows[0]!, 201);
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

  // Compute stats from accumulated reviews
  const reviews = (session.reviews ?? []) as Array<{
    rating: number;
    responseTimeMs: number;
  }>;
  const cardsStudied = reviews.length;
  const correctCount = reviews.filter((r) => r.rating >= 3).length;
  const incorrectCount = cardsStudied - correctCount;
  const totalTimeMs = reviews.reduce((sum, r) => sum + (r.responseTimeMs ?? 0), 0);
  const averageTimeMs = cardsStudied > 0 ? Math.round(totalTimeMs / cardsStudied) : 0;

  const rows = await db
    .update(studySessions)
    .set({
      endedAt: new Date(),
      stats: { cardsStudied, correctCount, incorrectCount, averageTimeMs },
    })
    .where(eq(studySessions.id, id))
    .returning();

  return c.json(rows[0]!);
});

// Initialize card progress for new cards
studyRoutes.post("/decks/:deckId/init-progress", async (c) => {
  const user = c.get("user");
  const deckId = validate(idSchema, c.req.param("deckId"));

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

  const sessions = await db
    .select({
      id: studySessions.id,
      deckId: studySessions.deckId,
      deckName: decks.name,
      startedAt: studySessions.startedAt,
      endedAt: studySessions.endedAt,
      reviews: studySessions.reviews,
      stats: studySessions.stats,
    })
    .from(studySessions)
    .leftJoin(decks, eq(studySessions.deckId, decks.id))
    .where(eq(studySessions.userId, user.id))
    .orderBy(desc(studySessions.startedAt))
    .limit(limit)
    .offset(offset);

  const [countResult] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(studySessions)
    .where(eq(studySessions.userId, user.id));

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
