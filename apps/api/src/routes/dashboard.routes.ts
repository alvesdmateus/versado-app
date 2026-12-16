import { Hono } from "hono";
import { eq, and, gte } from "drizzle-orm";
import { db } from "../db";
import { decks, cardProgress, studySessions } from "../db/schema";
import { countCards } from "../lib/due-cards";
import { lastDays, localDay } from "../lib/local-day";

export const dashboardRoutes = new Hono();

// Get aggregate dashboard stats
dashboardRoutes.get("/", async (c) => {
  const user = c.get("user");

  // Get all user's decks
  const userDecks = await db
    .select()
    .from(decks)
    .where(and(eq(decks.ownerId, user.id), eq(decks.tombstone, false)));

  // Get all card progress for this user
  const allProgress = await db
    .select()
    .from(cardProgress)
    .where(
      and(eq(cardProgress.userId, user.id), eq(cardProgress.tombstone, false))
    );

  const now = new Date();
  const mastered = allProgress.filter((p) => p.status === "mastered").length;

  // The same cards the study queue serves
  const countsByDeck = await countCards(user.id, userDecks.map((d) => d.id), now);
  const dueToday = [...countsByDeck.values()].reduce((sum, counts) => sum + counts.due, 0);

  // Get study sessions for streak and accuracy calculation (last 30 days)
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const recentSessions = await db
    .select()
    .from(studySessions)
    .where(
      and(
        eq(studySessions.userId, user.id),
        gte(studySessions.startedAt, thirtyDaysAgo)
      )
    );

  // Compute accuracy from recent sessions
  let totalStudied = 0;
  let totalCorrect = 0;
  for (const session of recentSessions) {
    totalStudied += session.stats.cardsStudied;
    totalCorrect += session.stats.correctCount;
  }
  const accuracy = totalStudied > 0 ? Math.round((totalCorrect / totalStudied) * 100) : 0;

  // Compute streak: consecutive days with at least one session
  const sessionDates = new Set<string>();
  for (const session of recentSessions) {
    sessionDates.add(session.startedAt.toISOString().slice(0, 10));
  }

  const todayStr = now.toISOString().slice(0, 10);
  const streakActive = sessionDates.has(todayStr);

  let streakDays = 0;
  const checkDate = new Date(now);
  // If user hasn't studied today, start checking from yesterday
  if (!streakActive) {
    checkDate.setDate(checkDate.getDate() - 1);
  }
  while (sessionDates.has(checkDate.toISOString().slice(0, 10))) {
    streakDays++;
    checkDate.setDate(checkDate.getDate() - 1);
  }

  // Build deck summaries with progress
  const deckSummaries = userDecks.map((deck) => {
    const counts = countsByDeck.get(deck.id) ?? { total: 0, new: 0, mastered: 0, due: 0 };

    return {
      id: deck.id,
      name: deck.name,
      cardCount: counts.total,
      coverImageUrl: deck.coverImageUrl,
      tags: deck.tags,
      progress: counts.total > 0 ? Math.round((counts.mastered / counts.total) * 100) : 0,
      dueCount: counts.due,
      masteredCount: counts.mastered,
      newCount: counts.new,
    };
  });

  return c.json({
    mastered,
    dueToday,
    accuracy,
    streakDays,
    streakActive,
    decks: deckSummaries,
  });
});

const HISTORY_DAYS = 90;

// Activity per day for the last 90 days, in the learner's time zone (`?timeZone=Europe/Lisbon`)
dashboardRoutes.get("/history", async (c) => {
  const user = c.get("user");
  const dayOf = localDay(c.req.query("timeZone"));
  const days = lastDays(dayOf(new Date()), HISTORY_DAYS);

  const sessions = await db
    .select({ startedAt: studySessions.startedAt, stats: studySessions.stats })
    .from(studySessions)
    .where(
      and(
        eq(studySessions.userId, user.id),
        // One day early: the first local day can begin before it does in UTC
        gte(studySessions.startedAt, new Date(Date.parse(`${days[0]}T00:00:00Z`) - 86_400_000))
      )
    );

  const buckets = new Map(
    days.map((date) => [date, { date, sessions: 0, cardsStudied: 0, correctCount: 0 }])
  );
  for (const session of sessions) {
    const bucket = buckets.get(dayOf(session.startedAt));
    if (!bucket) continue;
    bucket.sessions += 1;
    bucket.cardsStudied += session.stats.cardsStudied;
    bucket.correctCount += session.stats.correctCount;
  }

  return c.json({ days: [...buckets.values()] });
});
