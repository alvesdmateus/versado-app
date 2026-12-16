import { and, eq, inArray, or, sql } from "drizzle-orm";
import Stripe from "stripe";
import { db } from "../db";
import {
  users,
  studySessions,
  subscriptions,
  marketplaceReviews,
  decks,
  purchases,
  reports,
} from "../db/schema";
import { stripe } from "../lib/stripe";
import { AppError } from "../middleware/error-handler";

/**
 * Permanently deletes a user and everything that identifies them.
 *
 * Stripe goes first: if billing cannot be stopped, nothing is deleted and the user can retry,
 * so nobody is charged for an account that no longer exists. Running it twice is safe.
 *
 * Tables not named here (tokens, module and card progress, exams, follows, blocks, push
 * subscriptions, the user's own reports) go with the user row through `ON DELETE CASCADE`.
 * `account-deletion.test.ts` fails when a table that references users is not covered.
 */
export async function deleteAccount(userId: string): Promise<void> {
  const [user] = await db
    .select({ stripeCustomerId: users.stripeCustomerId })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) return;

  await closeStripeAccount(userId, user.stripeCustomerId);

  await db.transaction(async (tx) => {
    // Blocks new rows that reference this user until the transaction ends.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");

    const ownDeckIds = tx.select({ id: decks.id }).from(decks).where(eq(decks.ownerId, userId));

    // Reports about this user, their decks or their reviews. `targetId` is plain text, no key.
    const ownReviewIds = tx
      .select({ id: marketplaceReviews.id })
      .from(marketplaceReviews)
      .where(eq(marketplaceReviews.userId, userId));
    await tx.delete(reports).where(
      or(
        and(eq(reports.targetType, "user"), eq(reports.targetId, userId)),
        and(
          eq(reports.targetType, "deck"),
          sql`${reports.targetId} IN (SELECT id::text FROM ${ownDeckIds} AS own_decks)`
        ),
        and(
          eq(reports.targetType, "review"),
          sql`${reports.targetId} IN (SELECT id::text FROM ${ownReviewIds} AS own_reviews)`
        )
      )
    );

    // Library records on both sides. Adding a deck copies it, so people who added one of this
    // user's decks keep their copy; only the link back to the deleted account goes.
    await tx
      .delete(purchases)
      .where(
        or(
          eq(purchases.buyerId, userId),
          eq(purchases.sellerId, userId),
          inArray(purchases.deckId, ownDeckIds)
        )
      );

    const removedReviews = await tx
      .delete(marketplaceReviews)
      .where(eq(marketplaceReviews.userId, userId))
      .returning({ deckId: marketplaceReviews.deckId });

    await tx.delete(subscriptions).where(eq(subscriptions.userId, userId));

    // These two keys are `ON DELETE SET NULL`: without this the rows would outlive the user.
    await tx.delete(studySessions).where(eq(studySessions.userId, userId));
    await tx.delete(decks).where(eq(decks.ownerId, userId));

    await tx.delete(users).where(eq(users.id, userId));

    // Ratings are stored on the deck, so decks this user had reviewed need a new average.
    for (const { deckId } of removedReviews) {
      const [rating] = await tx
        .select({
          average: sql<number>`coalesce(round(avg(${marketplaceReviews.rating})::numeric, 1), 0)::real`,
          count: sql<number>`count(*)::int`,
        })
        .from(marketplaceReviews)
        .where(eq(marketplaceReviews.deckId, deckId));

      await tx
        .update(decks)
        .set({
          marketplace: sql`${decks.marketplace} || jsonb_build_object('rating', ${rating!.average}::real, 'reviewCount', ${rating!.count}::int)`,
          updatedAt: new Date(),
        })
        .where(and(eq(decks.id, deckId), sql`jsonb_typeof(${decks.marketplace}) = 'object'`));
    }
  });
}

/**
 * Deleting a Stripe customer also cancels their subscriptions at once, without waiting for the
 * end of the paid period. Stripe keeps its own record of past payments.
 */
async function closeStripeAccount(userId: string, customerId: string | null): Promise<void> {
  if (customerId) {
    await stopBilling(() => stripe.customers.del(customerId));
    return;
  }

  const rows = await db
    .select({ id: subscriptions.stripeSubscriptionId, status: subscriptions.status })
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId));
  for (const row of rows) {
    if (row.status !== "canceled") await stopBilling(() => stripe.subscriptions.cancel(row.id));
  }
}

async function stopBilling(call: () => Promise<unknown>): Promise<void> {
  try {
    await call();
  } catch (err) {
    // Already gone, for example when an earlier attempt failed after this step.
    if (err instanceof Stripe.errors.StripeError && err.code === "resource_missing") return;
    console.error("Account deletion stopped: Stripe could not end billing:", err);
    throw new AppError(
      502,
      "We could not cancel your subscription, so your account was not deleted. Please try again.",
      "BILLING_CANCEL_FAILED"
    );
  }
}
