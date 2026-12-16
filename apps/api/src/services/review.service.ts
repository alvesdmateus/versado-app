import { and, eq, gte, sql } from "drizzle-orm";
import { scheduleReview } from "@versado/algorithms";
import { getTrack, isValidTrackId } from "@versado/core";
import type { UserTier } from "@versado/core/entities";
import type { SubmitReviewInput } from "@versado/validation";
import { db } from "../db";
import { cardProgress, decks, studySessions, users } from "../db/schema";
import { checkTrackCardLimit, getLimits } from "../lib/feature-gates";
import { AppError } from "../middleware/error-handler";

type Progress = typeof cardProgress.$inferSelect;
type Session = typeof studySessions.$inferSelect;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface AppliedReview {
  updatedProgress: Progress;
  nextReviewDate: Date;
  /** This rating was already stored by an earlier request; nothing changed now. */
  duplicate: boolean;
}

/**
 * Store one flashcard rating. The study screen and the offline queue both come through here, so a
 * rating is scheduled the same way whenever it arrives, and once however often it is sent:
 * `version` stops it from moving the card twice, and `reviewId`, kept in the study session, tells
 * a repeat of the same rating (fine) from a card that another device rated meanwhile (a conflict).
 */
export async function applyReview(
  user: { id: string; tier: UserTier },
  data: SubmitReviewInput
): Promise<AppliedReview> {
  const [progress] = await db
    .select()
    .from(cardProgress)
    .where(and(eq(cardProgress.id, data.progressId), eq(cardProgress.userId, user.id)))
    .limit(1);
  if (!progress) {
    throw new AppError(404, "Card progress not found", "NOT_FOUND");
  }

  if (await isStored(db, user.id, data)) return stored(progress);

  const limited = getLimits(user.tier).dailyReviewLimit !== Infinity;
  await checkReviewLimits(user);

  const now = new Date();
  // A rating that waited offline counts from when the learner answered.
  const answeredAt =
    data.answeredAt && !limited ? clampDate(new Date(data.answeredAt), progress.lastReviewedAt, now) : now;

  return db.transaction(async (tx) => {
    if (data.practice) {
      await logReview(tx, user.id, progress, data, answeredAt);
      return { updatedProgress: progress, nextReviewDate: progress.dueDate, duplicate: false };
    }

    const next = scheduleReview(progress, data.rating, {
      forceMaster: data.forceMaster,
      now: answeredAt,
    });

    // Only the version the learner saw may move: overlapping requests and late repeats find a
    // newer one and change nothing.
    const [updated] = await tx
      .update(cardProgress)
      .set({
        easeFactor: next.easeFactor,
        interval: next.interval,
        repetitions: next.repetitions,
        status: next.status,
        dueDate: next.nextReviewDate,
        lastReviewedAt: answeredAt,
        version: progress.version + 1,
        updatedAt: now,
      })
      .where(
        and(
          eq(cardProgress.id, progress.id),
          eq(cardProgress.version, progress.version),
          data.version === undefined ? undefined : eq(cardProgress.version, data.version)
        )
      )
      .returning();

    if (!updated) {
      const [current] = await tx.select().from(cardProgress).where(eq(cardProgress.id, progress.id));
      if (current && (await isStored(tx, user.id, data))) return stored(current);
      throw new AppError(409, "This card was just reviewed", "REVIEW_CONFLICT");
    }

    await logReview(tx, user.id, progress, data, answeredAt);
    await updateMasteredCount(tx, progress, updated);
    return { updatedProgress: updated, nextReviewDate: updated.dueDate, duplicate: false };
  });
}

const stored = (progress: Progress): AppliedReview => ({
  updatedProgress: progress,
  nextReviewDate: progress.dueDate,
  duplicate: true,
});

function clampDate(date: Date, earliest: Date | null, latest: Date): Date {
  if (date > latest) return latest;
  return earliest && date < earliest ? earliest : date;
}

async function checkReviewLimits(user: { id: string; tier: UserTier }) {
  const { dailyReviewLimit } = getLimits(user.tier);
  if (dailyReviewLimit !== Infinity) {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [result] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(cardProgress)
      .where(and(eq(cardProgress.userId, user.id), gte(cardProgress.lastReviewedAt, todayStart)));

    if ((result?.count ?? 0) >= dailyReviewLimit) {
      throw new AppError(
        403,
        `Free plan is limited to ${dailyReviewLimit} reviews per day. Go Fluent for unlimited reviews.`,
        "REVIEW_LIMIT_REACHED"
      );
    }
  }

  const [userRow] = await db
    .select({ preferences: users.preferences })
    .from(users)
    .where(eq(users.id, user.id));
  const activeTrackId = userRow?.preferences?.activeTrackId;
  if (activeTrackId && isValidTrackId(activeTrackId)) {
    await checkTrackCardLimit(user.id, user.tier, getTrack(activeTrackId).freeCardLimit);
  }
}

async function isStored(client: typeof db | Tx, userId: string, data: SubmitReviewInput): Promise<boolean> {
  if (!data.reviewId || !data.sessionId) return false;
  const [session] = await client
    .select({ id: studySessions.id })
    .from(studySessions)
    .where(
      and(
        eq(studySessions.id, data.sessionId),
        eq(studySessions.userId, userId),
        sql`${studySessions.reviews} @> ${JSON.stringify([{ id: data.reviewId }])}::jsonb`
      )
    );
  return session !== undefined;
}

/** Add the answer to the study session. A session that began offline is created by its first answer. */
async function logReview(tx: Tx, userId: string, progress: Progress, data: SubmitReviewInput, answeredAt: Date) {
  if (!data.sessionId) return;
  const review = {
    id: data.reviewId ?? crypto.randomUUID(),
    cardId: progress.cardId,
    rating: data.rating,
    responseTimeMs: data.responseTimeMs ?? 0,
    reviewedAt: answeredAt.toISOString(),
    ...(data.practice && { practice: true }),
  };
  await tx
    .insert(studySessions)
    .values({
      id: data.sessionId,
      userId,
      deckId: progress.deckId,
      startedAt: new Date(answeredAt.getTime() - review.responseTimeMs),
    })
    .onConflictDoNothing();
  const ownSession = and(eq(studySessions.id, data.sessionId), eq(studySessions.userId, userId));
  const [session] = await tx
    .update(studySessions)
    .set({ reviews: sql`${studySessions.reviews} || ${JSON.stringify([review])}::jsonb` })
    .where(ownSession)
    .returning();
  if (!session) return;
  // Answers can arrive after the session ended. Offline, nobody tells the server that it did.
  const endedAt =
    data.answeredAt && (!session.endedAt || session.endedAt < answeredAt) ? answeredAt : session.endedAt;
  await tx.update(studySessions).set({ stats: sessionStats(session.reviews), endedAt }).where(ownSession);
}

export function sessionStats(reviews: Session["reviews"]): Session["stats"] {
  const cardsStudied = reviews.length;
  const correctCount = reviews.filter((r) => r.rating >= 3).length;
  const totalTimeMs = reviews.reduce((sum, r) => sum + (r.responseTimeMs ?? 0), 0);
  return {
    cardsStudied,
    correctCount,
    incorrectCount: cardsStudied - correctCount,
    averageTimeMs: cardsStudied > 0 ? Math.round(totalTimeMs / cardsStudied) : 0,
  };
}

async function updateMasteredCount(tx: Tx, before: Progress, after: Progress) {
  const change = Number(after.status === "mastered") - Number(before.status === "mastered");
  if (change === 0) return;
  await tx
    .update(decks)
    .set({
      stats: sql`jsonb_set(${decks.stats}, '{masteredCards}', to_jsonb(GREATEST(0, (${decks.stats}->>'masteredCards')::int + ${change}::int)))`,
    })
    .where(eq(decks.id, before.deckId));
}
