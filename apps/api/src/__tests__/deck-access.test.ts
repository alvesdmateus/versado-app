import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { cardProgress, decks, studySessions, userBlocks } from "../db/schema";
import { authRequest, cleanDatabase, createTestDeck, createTestFlashcard, createTestUser } from "./setup";

/** A private deck belongs to its owner, by whatever door someone else tries to get in. */
describe("Another learner's private deck", () => {
  beforeEach(cleanDatabase);

  async function strangers(visibility: "private" | "public" | "marketplace") {
    const { user: owner, token: ownerToken } = await createTestUser();
    const { user, token } = await createTestUser();
    const deck = await createTestDeck(owner.id, { visibility });
    const card = await createTestFlashcard(deck.id, { front: "secret", back: "answer" });
    return { ownerToken, user, token, deck, card };
  }
  const post = (token: string, path: string, body?: object) =>
    authRequest(path, token, { method: "POST", body: body && JSON.stringify(body) });

  test("cannot be taken into someone's study queue", async () => {
    const { user, token, deck } = await strangers("private");
    expect((await post(token, `/api/study/decks/${deck.id}/init-progress`)).status).toBe(403);
    expect((await authRequest(`/api/study/decks/${deck.id}/stats`, token)).status).toBe(403);
    expect((await post(token, "/api/study/sessions", { deckId: deck.id })).status).toBe(403);
    expect(await db.select().from(cardProgress).where(eq(cardProgress.userId, user.id))).toHaveLength(0);
    expect(await db.select().from(studySessions).where(eq(studySessions.userId, user.id))).toHaveLength(0);
  });

  test("does not show its cards through progress that is already there", async () => {
    const { user, token, deck, card } = await strangers("private");
    await db.insert(cardProgress).values({ userId: user.id, deckId: deck.id, cardId: card.id });
    for (const queue of ["due", "practice"]) {
      const res = await authRequest(`/api/study/decks/${deck.id}/${queue}`, token);
      expect(await res.json()).toEqual([]);
    }
  });

  test("a shared deck can still be studied", async () => {
    for (const visibility of ["public", "marketplace"] as const) {
      const { token, deck } = await strangers(visibility);
      expect((await post(token, `/api/study/decks/${deck.id}/init-progress`)).status).toBe(201);
      expect(await (await authRequest(`/api/study/decks/${deck.id}/due`, token)).json()).toHaveLength(1);
      expect((await authRequest(`/api/study/decks/${deck.id}/stats`, token)).status).toBe(200);
    }
  });

  test("is not dealt in someone else's exam, and the owner's own cards are", async () => {
    const { deck, ownerToken, token } = await strangers("private");
    await db.update(decks).set({ tags: ["cka"] }).where(eq(decks.id, deck.id));
    expect((await post(token, "/api/exam/start", { trackId: "cka" })).status).toBe(404);
    expect((await post(ownerToken, "/api/exam/start", { trackId: "cka" })).status).toBe(200);

    await db.update(decks).set({ visibility: "marketplace" }).where(eq(decks.id, deck.id));
    expect((await post(token, "/api/exam/start", { trackId: "cka" })).status).toBe(200);
  });
});

test("a blocked person's decks are not among the popular ones", async () => {
  await cleanDatabase();
  const { user: author } = await createTestUser();
  const { user, token } = await createTestUser();
  const deck = await createTestDeck(author.id, { visibility: "marketplace" });
  await db
    .update(decks)
    .set({ marketplace: { listed: true, price: 0, purchaseCount: 1, rating: 0, reviewCount: 0 } })
    .where(eq(decks.id, deck.id));
  const popular = async () => (await (await authRequest("/api/social/popular", token)).json()).decks;
  expect(await popular()).toHaveLength(1);
  await db.insert(userBlocks).values({ blockerId: user.id, blockedUserId: author.id });
  expect(await popular()).toHaveLength(0);
});
