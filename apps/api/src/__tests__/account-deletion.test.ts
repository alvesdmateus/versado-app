import { afterEach, beforeEach, describe, expect, setDefaultTimeout, spyOn, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import Stripe from "stripe";
import {
  app,
  authRequest,
  cleanDatabase,
  createTestDeck,
  createTestFlashcard,
  createTestUser,
  testRequest,
} from "./setup";
import { db } from "../db";
import {
  cardProgress,
  decks,
  emailVerificationTokens,
  examSessions,
  follows,
  funnelEvents,
  learningChapters,
  learningModules,
  learningTracks,
  marketplaceReviews,
  moduleProgress,
  passwordResetTokens,
  purchases,
  pushSubscriptions,
  refreshTokens,
  reports,
  studySessions,
  subscriptions,
  userBlocks,
  users,
} from "../db/schema";
import { signDeletionToken, verifyDeletionToken } from "../lib/deletion-token";
import { sign, verify } from "../lib/jwt";
import { stripe } from "../lib/stripe";

setDefaultTimeout(30_000);

const soon = () => new Date(Date.now() + 60_000);
const TRACK = "deletion-test-track";

let delCustomer: ReturnType<typeof spyOn>;
let fetchSpy: ReturnType<typeof spyOn>;
let sentEmails: Array<{ to: string; subject: string; html: string }>;

/** Every column with a foreign key to users.id, read from the live database. */
async function userColumns(): Promise<Array<{ table: string; column: string }>> {
  const rows = await db.execute(sql`
    SELECT c.conrelid::regclass::text AS "table", a.attname AS "column"
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.contype = 'f' AND c.confrelid = 'users'::regclass
  `);
  return rows as unknown as Array<{ table: string; column: string }>;
}

async function count(table: string, where: ReturnType<typeof sql>): Promise<number> {
  const rows = await db.execute(
    sql`SELECT count(*)::int AS n FROM ${sql.identifier(table)} AS t WHERE ${where}`
  );
  return (rows as unknown as Array<{ n: number }>)[0]!.n;
}

/** Rows anywhere in the database, in any column or JSON document, that contain `needle`. */
async function tablesMentioning(needle: string): Promise<string[]> {
  const tables = (await db.execute(
    sql`SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public'`
  )) as unknown as Array<{ name: string }>;
  const hits: string[] = [];
  for (const { name } of tables) {
    if ((await count(name, sql`position(${needle} in t::text) > 0`)) > 0) hits.push(name);
  }
  return hits;
}

/** A user with at least one row in every table that can point at a user, plus a neighbour. */
async function createFullAccount() {
  const { user, token } = await createTestUser({ email: `leaver-${crypto.randomUUID()}@example.com` });
  const { user: other } = await createTestUser({ displayName: "Neighbour" });

  await db
    .update(users)
    .set({ stripeCustomerId: "cus_leaver", googleId: crypto.randomUUID(), avatarUrl: "data:image/png;base64,AAAA" })
    .where(eq(users.id, user.id));

  const expiresAt = soon();
  await db.insert(refreshTokens).values({ userId: user.id, tokenHash: "r", expiresAt });
  await db.insert(passwordResetTokens).values({ userId: user.id, tokenHash: "p", expiresAt });
  await db.insert(emailVerificationTokens).values({ userId: user.id, tokenHash: "e", expiresAt });

  // The user's own deck, listed and added by the neighbour, who also studied and reviewed it.
  const ownDeck = await createTestDeck(user.id, { visibility: "marketplace" });
  const ownCard = await createTestFlashcard(ownDeck.id);
  const [otherReview] = await db
    .insert(marketplaceReviews)
    .values({ deckId: ownDeck.id, userId: other.id, rating: 5 })
    .returning();
  await db.insert(purchases).values({
    buyerId: other.id, sellerId: user.id, deckId: ownDeck.id, priceInCents: 0, commissionInCents: 0, status: "completed",
  });

  // The neighbour's deck, added, studied and reviewed by the user.
  const otherDeck = await createTestDeck(other.id, { visibility: "marketplace" });
  await createTestFlashcard(otherDeck.id);
  await db
    .update(decks)
    .set({ marketplace: { listed: true, price: 0, purchaseCount: 2, rating: 2.5, reviewCount: 2 } })
    .where(eq(decks.id, otherDeck.id));
  const { user: third } = await createTestUser();
  await db.insert(marketplaceReviews).values({ deckId: otherDeck.id, userId: third.id, rating: 4 });
  const [ownReview] = await db
    .insert(marketplaceReviews)
    .values({ deckId: otherDeck.id, userId: user.id, rating: 1, comment: "mine" })
    .returning();
  await db.insert(purchases).values({
    buyerId: user.id, sellerId: other.id, deckId: otherDeck.id, priceInCents: 0, commissionInCents: 0, status: "completed",
  });

  await db.insert(cardProgress).values({ userId: user.id, cardId: ownCard.id, deckId: ownDeck.id });
  await db.insert(studySessions).values([
    { userId: user.id, deckId: ownDeck.id },
    { userId: user.id, deckId: otherDeck.id },
  ]);
  await db.insert(examSessions).values({
    userId: user.id, trackId: "custom", questionCount: 1, passingScore: 1, timeLimitSeconds: 60,
  });

  await db.insert(subscriptions).values({
    userId: user.id, stripeSubscriptionId: "sub_leaver", stripePriceId: "price_1", status: "active",
    currentPeriodStart: new Date(), currentPeriodEnd: soon(),
  });
  await db.insert(pushSubscriptions).values({
    userId: user.id, endpoint: `https://push.example/${crypto.randomUUID()}`, p256dh: "k", auth: "a",
  });

  await db.insert(follows).values([
    { followerId: user.id, followType: "user", followedUserId: other.id },
    { followerId: other.id, followType: "user", followedUserId: user.id },
    { followerId: user.id, followType: "tag", followedTag: "maths" },
  ]);
  await db.insert(userBlocks).values([
    { blockerId: user.id, blockedUserId: other.id },
    { blockerId: other.id, blockedUserId: user.id },
  ]);
  await db.insert(reports).values([
    { reporterId: user.id, targetType: "user", targetId: other.id, reason: "spam" },
    { reporterId: other.id, targetType: "user", targetId: user.id, reason: "spam" },
    { reporterId: other.id, targetType: "deck", targetId: ownDeck.id, reason: "spam" },
    { reporterId: other.id, targetType: "review", targetId: ownReview!.id, reason: "spam" },
    { reporterId: other.id, targetType: "deck", targetId: otherDeck.id, reason: "other", details: "keep" },
  ]);

  await db.insert(funnelEvents).values({
    id: crypto.randomUUID(), userId: user.id, name: "sign_up", details: { method: "email" },
    release: "versado@1.0.0", occurredAt: new Date(),
  });

  await db.insert(moduleProgress).values({ userId: user.id, moduleId: `${TRACK}-m`, stage: 4, predictionCorrect: 1 });

  return { user, token, other, ownDeck, otherDeck, ownReview: ownReview!, otherReview: otherReview! };
}

beforeEach(async () => {
  delCustomer = spyOn(stripe.customers, "del").mockResolvedValue({ deleted: true } as never);
  sentEmails = [];
  // Resend is the only thing in these tests that uses fetch.
  fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (_url: unknown, init?: RequestInit) => {
    sentEmails.push(JSON.parse(String(init?.body)));
    return Response.json({ id: "email_1" });
  }) as never);

  await cleanDatabase();
  await db.delete(learningTracks).where(eq(learningTracks.id, TRACK));
  await db.insert(learningTracks).values({
    id: TRACK, domain: "mathematics", title: "T", subtitle: "s", description: "d", icon: "i", colorToken: "blue",
  });
  await db.insert(learningChapters).values({ id: `${TRACK}-c`, trackId: TRACK, title: "C", subtitle: "s", description: "d" });
  await db.insert(learningModules).values({
    id: `${TRACK}-m`, trackId: TRACK, chapterId: `${TRACK}-c`, title: "M", interactive: "area-product", spec: {},
  });

});

const settle = () => Bun.sleep(150);

afterEach(async () => {
  await settle(); // Emails are sent after the response: let them hit the spy, not the network.
  delCustomer.mockRestore();
  fetchSpy.mockRestore();
  await db.delete(learningTracks).where(eq(learningTracks.id, TRACK));
});

const deleteInApp = (token: string) => authRequest("/api/profile", token, { method: "DELETE" });

describe("DELETE /api/profile", () => {
  test("removes every row that belongs to the user, in every table", async () => {
    const { user, token } = await createFullAccount();
    const columns = await userColumns();

    // Guards the test itself: a new table that references users must join the fixture above.
    for (const { table, column } of columns) {
      const rows = await count(table, sql`t.${sql.identifier(column)} = ${user.id}`);
      expect({ table, column, covered: rows > 0 }).toEqual({ table, column, covered: true });
    }

    expect((await deleteInApp(token)).status).toBe(200);

    for (const { table, column } of columns) {
      const rows = await count(table, sql`t.${sql.identifier(column)} = ${user.id}`);
      expect({ table, column, rows }).toEqual({ table, column, rows: 0 });
    }
    expect(await tablesMentioning(user.id)).toEqual([]);
    expect(await tablesMentioning(user.email)).toEqual([]);
  });

  test("leaves no ownerless decks, cards or study sessions behind", async () => {
    const { token, ownDeck } = await createFullAccount();
    await deleteInApp(token);

    expect(await count("decks", sql`t.owner_id IS NULL`)).toBe(0);
    expect(await count("study_sessions", sql`t.user_id IS NULL`)).toBe(0);
    expect(await tablesMentioning(ownDeck.id)).toEqual([]);
  });

  test("removes ratings saved by card study, and late ratings from another device store nothing", async () => {
    const { user, token } = await createTestUser({ tier: "fluent" });
    const deck = await createTestDeck(user.id);
    const card = await createTestFlashcard(deck.id);
    const [progress] = await db
      .insert(cardProgress)
      .values({ userId: user.id, cardId: card.id, deckId: deck.id })
      .returning();
    const rating = (version: number) => ({
      rating: 3, version, reviewId: crypto.randomUUID(), sessionId: crypto.randomUUID(),
      answeredAt: new Date().toISOString(),
    });
    const online = (version: number) =>
      authRequest("/api/study/review", token, {
        method: "POST",
        body: JSON.stringify({ progressId: progress!.id, ...rating(version) }),
      });
    const offline = (version: number) =>
      authRequest("/api/sync/push", token, {
        method: "POST",
        body: JSON.stringify({
          changes: [{
            id: crypto.randomUUID(), collection: "card-progress", entityId: progress!.id,
            operation: "update", data: rating(version),
          }],
        }),
      });

    expect((await online(1)).status).toBe(200);
    expect((await (await offline(2)).json()).results).toMatchObject([{ success: true }]);
    expect(await count("study_sessions", sql`t.user_id = ${user.id}`)).toBe(2);

    expect((await deleteInApp(token)).status).toBe(200);
    // The access token outlives the account by up to 15 minutes.
    expect((await online(3)).ok).toBe(false);
    await offline(3);

    for (const id of [user.id, card.id, progress!.id]) expect(await tablesMentioning(id)).toEqual([]);
    expect(await count("study_sessions", sql`true`)).toBe(0);
  });

  test("keeps other people's data and corrects the rating of decks the user had reviewed", async () => {
    const { token, other, otherDeck } = await createFullAccount();
    await deleteInApp(token);

    expect(await count("users", sql`t.id = ${other.id}`)).toBe(1);
    expect(await count("reports", sql`t.details = 'keep'`)).toBe(1);
    const [deck] = await db.select().from(decks).where(eq(decks.id, otherDeck.id));
    expect(deck!.marketplace).toEqual({ listed: true, price: 0, purchaseCount: 2, rating: 4, reviewCount: 1 });
  });

  test("ends Stripe billing for the customer", async () => {
    const { token } = await createFullAccount();
    await deleteInApp(token);
    expect(delCustomer).toHaveBeenCalledTimes(1);
    expect(delCustomer).toHaveBeenCalledWith("cus_leaver");
  });

  test("does not call Stripe for a user who never paid", async () => {
    const { token } = await createTestUser();
    expect((await deleteInApp(token)).status).toBe(200);
    expect(delCustomer).not.toHaveBeenCalled();
  });

  test("deletes nothing when Stripe cannot cancel, then succeeds on retry", async () => {
    const { user, token } = await createFullAccount();
    delCustomer.mockRejectedValueOnce(new Stripe.errors.StripeConnectionError({ message: "down" } as never));

    const failed = await deleteInApp(token);
    expect(failed.status).toBe(502);
    expect((await failed.json()).code).toBe("BILLING_CANCEL_FAILED");
    expect(await count("users", sql`t.id = ${user.id}`)).toBe(1);
    expect(await count("module_progress", sql`t.user_id = ${user.id}`)).toBe(1);

    expect((await deleteInApp(token)).status).toBe(200);
    expect(await count("users", sql`t.id = ${user.id}`)).toBe(0);
  });

  test("treats an already deleted Stripe customer as done", async () => {
    const { user, token } = await createFullAccount();
    delCustomer.mockRejectedValueOnce(
      new Stripe.errors.StripeInvalidRequestError({ message: "No such customer", code: "resource_missing" } as never)
    );
    expect((await deleteInApp(token)).status).toBe(200);
    expect(await count("users", sql`t.id = ${user.id}`)).toBe(0);
  });

  test("a deleted user's refresh token no longer works", async () => {
    const email = `gone-${crypto.randomUUID()}@example.com`;
    const { token } = await createTestUser({ email });
    const login = await post("/auth/login", { email, password: "Password1" });
    const cookie = login.headers.get("set-cookie")!.split(";")[0]!;
    await deleteInApp(token);

    const res = await testRequest("/auth/refresh", { method: "POST", headers: { cookie } });
    expect(res.status).toBe(401);
  });
});

let ip = 0;
function post(path: string, body: unknown, from = `10.0.0.${++ip}`) {
  return app.request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": from },
    body: JSON.stringify(body),
  });
}

describe("POST /account-deletion/request", () => {
  test("answers the same for registered and unknown addresses, and only emails the owner", async () => {
    const { user } = await createTestUser();
    const known = await post("/account-deletion/request", { email: user.email.toUpperCase() });
    const unknown = await post("/account-deletion/request", { email: `nobody-${crypto.randomUUID()}@example.com` });
    await settle();

    expect(known.status).toBe(200);
    expect(unknown.status).toBe(known.status);
    expect(await unknown.text()).toBe(await known.text());
    expect(sentEmails.map((m) => m.to)).toEqual([user.email]);
  });

  test("asking does not delete anything; the emailed link does", async () => {
    const { user } = await createFullAccount();
    await post("/account-deletion/request", { email: user.email });
    await settle();
    expect(await count("users", sql`t.id = ${user.id}`)).toBe(1);

    const link = sentEmails[0]!.html.match(/\/delete-account#token=([^"]+)"/)!;
    const res = await post("/account-deletion/confirm", { token: link[1] });
    expect(res.status).toBe(200);
    expect(await tablesMentioning(user.id)).toEqual([]);

    // Opening the link again is harmless.
    expect((await post("/account-deletion/confirm", { token: link[1] })).status).toBe(200);
  });

  test("an email provider failure is not visible to the caller", async () => {
    const { user } = await createTestUser();
    fetchSpy.mockImplementation((async () =>
      Response.json({ name: "validation_error", message: "no" }, { status: 422 })) as never);
    const log = spyOn(console, "error").mockImplementation(() => {});
    const res = await post("/account-deletion/request", { email: user.email });
    await settle();
    expect(res.status).toBe(200);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  test("rejects a malformed address", async () => {
    expect((await post("/account-deletion/request", { email: "nope" })).status).toBe(400);
    expect((await post("/account-deletion/request", null)).status).toBe(400);
  });

  test("limits requests per address, registered or not", async () => {
    const { user } = await createTestUser();
    for (const email of [user.email, `nobody-${crypto.randomUUID()}@example.com`]) {
      const statuses = [];
      for (let i = 0; i < 4; i++) statuses.push((await post("/account-deletion/request", { email })).status);
      expect(statuses).toEqual([200, 200, 200, 429]);
    }
  });

  test("limits requests per IP", async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) {
      statuses.push(
        (await post("/account-deletion/request", { email: `n-${crypto.randomUUID()}@example.com` }, "203.0.113.9")).status
      );
    }
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  });
});

describe("POST /account-deletion/confirm", () => {
  test("rejects forged, expired and access tokens, and keeps the account", async () => {
    const { user, token: accessToken } = await createTestUser();
    const forged = signDeletionToken(user.id).slice(0, -3) + "abc";
    for (const token of ["garbage", forged, signDeletionToken(user.id, -1), accessToken]) {
      const res = await post("/account-deletion/confirm", { token });
      expect(res.status).toBe(400);
      expect((await res.json()).code).toBe("INVALID_DELETION_TOKEN");
    }
    expect(await count("users", sql`t.id = ${user.id}`)).toBe(1);
  });

  test("a deletion token is not an access token", () => {
    expect(verify(signDeletionToken("u1"))).toBeNull();
    expect(verifyDeletionToken(sign({ sub: "u1", email: "a@b.c", tier: "free" }))).toBeNull();
  });

  test("limits attempts per IP", async () => {
    let last = 0;
    for (let i = 0; i < 11; i++) last = (await post("/account-deletion/confirm", { token: "x" }, "203.0.113.10")).status;
    expect(last).toBe(429);
  });
});
