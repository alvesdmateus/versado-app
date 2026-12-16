import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { cardProgress, studySessions } from "../db/schema";
import {
  authRequest,
  cleanDatabase,
  createTestDeck,
  createTestFlashcard,
  createTestUser,
} from "./setup";

const DAY = 86_400_000;

async function learnerWithCard() {
  const { user, token } = await createTestUser({ tier: "fluent" });
  const deck = await createTestDeck(user.id);
  const card = await createTestFlashcard(deck.id);
  const [progress] = await db
    .insert(cardProgress)
    .values({
      userId: user.id,
      cardId: card.id,
      deckId: deck.id,
      interval: 6,
      repetitions: 2,
      dueDate: new Date(Date.now() - 4 * DAY),
    })
    .returning();
  return { user, token, progress: progress! };
}

/** A rating as the app queues it. */
function queued(progressId: string, data: Record<string, unknown> = {}) {
  return {
    id: crypto.randomUUID(),
    collection: "card-progress",
    entityId: progressId,
    operation: "update",
    data: {
      rating: 3,
      responseTimeMs: 2000,
      version: 1,
      reviewId: crypto.randomUUID(),
      sessionId: crypto.randomUUID(),
      answeredAt: new Date(Date.now() - 2 * DAY).toISOString(),
      ...data,
    },
  };
}

async function push(token: string, changes: unknown[]) {
  const res = await authRequest("/api/sync/push", token, {
    method: "POST",
    body: JSON.stringify({ changes }),
  });
  expect(res.status).toBe(200);
  return (await res.json()).results as Array<Record<string, unknown>>;
}

async function progressOf(id: string) {
  return (await db.select().from(cardProgress).where(eq(cardProgress.id, id)))[0]!;
}

describe("offline ratings", () => {
  beforeEach(cleanDatabase);

  test("pushed twice, a rating moves the card once, counted from when it was given", async () => {
    const { token, progress } = await learnerWithCard();
    const change = queued(progress.id);

    expect(await push(token, [change])).toMatchObject([{ outboxId: change.id, success: true }]);
    const once = await progressOf(progress.id);
    expect(once).toMatchObject({ interval: 15, repetitions: 3, version: 2 });
    expect(once.lastReviewedAt!.toISOString()).toBe(change.data.answeredAt);
    expect(Math.round((once.dueDate.getTime() - Date.now()) / DAY)).toBe(13);

    expect(await push(token, [change])).toMatchObject([{ success: true }]);
    expect(await progressOf(progress.id)).toEqual(once);

    const [session] = await db
      .select()
      .from(studySessions)
      .where(eq(studySessions.id, change.data.sessionId));
    expect(session!.reviews).toHaveLength(1);
    expect(session!.endedAt?.toISOString()).toBe(change.data.answeredAt);
  });

  test("a rating that reached the server live is not applied again from the queue", async () => {
    const { token, progress } = await learnerWithCard();
    const change = queued(progress.id);
    const { answeredAt: _, ...live } = change.data;
    const res = await authRequest("/api/study/review", token, {
      method: "POST",
      body: JSON.stringify({ ...live, progressId: progress.id }),
    });
    expect(res.status).toBe(200);
    const once = await progressOf(progress.id);

    expect(await push(token, [change])).toMatchObject([{ success: true }]);
    expect(await progressOf(progress.id)).toEqual(once);
  });

  test("a card rated on another device meanwhile keeps that rating", async () => {
    const { token, progress } = await learnerWithCard();
    await push(token, [queued(progress.id)]);
    const before = await progressOf(progress.id);

    expect(await push(token, [queued(progress.id, { rating: 1 })])).toMatchObject([
      { success: false, conflict: true },
    ]);
    expect(await progressOf(progress.id)).toEqual(before);
  });

  test("a rating queued by an older version of the app is applied once", async () => {
    const { token, progress } = await learnerWithCard();
    const change = { ...queued(progress.id), data: { rating: 3, responseTimeMs: 2000 } };
    await push(token, [change]);
    await push(token, [change]);
    expect(await progressOf(progress.id)).toMatchObject({ interval: 15, version: 2 });
  });

  test("a rating never sets the schedule itself, and one that cannot be applied is rejected", async () => {
    const { token, progress } = await learnerWithCard();
    const results = await push(token, [
      queued(progress.id, { rating: undefined, interval: 900, easeFactor: 9 }),
      queued(crypto.randomUUID()),
    ]);
    expect(results).toMatchObject([
      { success: false, rejected: true },
      { success: false, rejected: true },
    ]);
    expect(await progressOf(progress.id)).toEqual(progress);
  });

  test("a date in the future counts as now", async () => {
    const { token, progress } = await learnerWithCard();
    await push(token, [queued(progress.id, { answeredAt: new Date(Date.now() + 30 * DAY).toISOString() })]);
    const { lastReviewedAt } = await progressOf(progress.id);
    expect(lastReviewedAt!.getTime()).toBeLessThanOrEqual(Date.now());
  });

  test("other devices receive the new date", async () => {
    const { token, progress } = await learnerWithCard();
    const since = new Date().toISOString();
    await push(token, [queued(progress.id)]);
    const pulled = await (await authRequest(`/api/sync/pull?since=${since}`, token)).json();
    expect(pulled.cardProgress).toMatchObject([{ id: progress.id, interval: 15 }]);
  });
});
