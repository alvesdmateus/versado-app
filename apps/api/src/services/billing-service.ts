import { eq } from "drizzle-orm";
import Stripe from "stripe";
import { stripe } from "../lib/stripe";
import { db } from "../db";
import { users, subscriptions } from "../db/schema";
import { env } from "../env";
import { AppError } from "../middleware/error-handler";

// --- Dynamic pricing ---

export interface FormattedPrice {
  id: string;
  currency: string;
  unitAmount: number;
  recurring: {
    interval: "month" | "year";
    intervalCount: number;
  };
}

/** Stripe holds one product per billing period, so the variable is a comma-separated list. */
function fluentProductIds(): string[] {
  return env.STRIPE_PRODUCT_ID_FLUENT.split(",").filter(Boolean);
}

let priceCache: { prices: FormattedPrice[]; fetchedAt: number } | null = null;
const PRICE_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export async function getProductPrices(): Promise<FormattedPrice[]> {
  if (priceCache && Date.now() - priceCache.fetchedAt < PRICE_CACHE_TTL) {
    return priceCache.prices;
  }

  const products = fluentProductIds();
  if (products.length === 0) {
    throw new AppError(503, "Fluent pricing is unavailable", "PRICING_UNAVAILABLE");
  }
  const lists = await Promise.all(
    products.map((product) =>
      stripe.prices.list({ product, active: true, type: "recurring", limit: 100 })
    )
  );

  // Only fixed prices per month(s) or year can be shown as "this much, this often".
  const prices: FormattedPrice[] = [];
  for (const price of lists.flatMap((list) => list.data)) {
    const period = price.recurring;
    if (!period || period.usage_type !== "licensed" || !price.unit_amount || price.transform_quantity) continue;
    if (period.interval !== "month" && period.interval !== "year") continue;
    prices.push({
      id: price.id,
      currency: price.currency,
      unitAmount: price.unit_amount,
      recurring: { interval: period.interval, intervalCount: period.interval_count },
    });
  }

  priceCache = { prices, fetchedAt: Date.now() };
  return prices;
}

// --- Customer & checkout ---

/**
 * A stored customer can be unknown to Stripe: created with a test key, or deleted in the dashboard.
 * It then has no subscription and nothing to pay, so a new customer can take its place.
 */
function isMissingCustomer(err: unknown): boolean {
  return (
    err instanceof Stripe.errors.StripeError && err.code === "resource_missing" && err.param === "customer"
  );
}

async function createStripeCustomer(userId: string, email: string, replacedId?: string): Promise<string> {
  // Two quick taps must not leave two customers behind. The replaced id is part of the key because
  // Stripe repeats its first answer for a day, which could be the customer that is now missing.
  const idempotencyKey = ["fluent-customer", userId, replacedId].filter(Boolean).join("-");
  const customer = await stripe.customers.create({ email, metadata: { userId } }, { idempotencyKey });

  await db
    .update(users)
    .set({ stripeCustomerId: customer.id, updatedAt: new Date() })
    .where(eq(users.id, userId));

  return customer.id;
}

/**
 * Fluent stays through the first charge and two failed retries, while a third is still to come.
 * Stripe's `attempt_count` is 1 after the first charge, then goes up with each automatic retry; a
 * payment the learner tries themself does not count.
 */
const MAX_FAILED_ATTEMPTS = 3;

/** A subscription Stripe is still trying to collect. Starting another would charge twice. */
const COLLECTING = ["past_due", "unpaid"];

/** Returns the Stripe page where this learner can pay. */
export async function createCheckoutSession(
  userId: string,
  email: string,
  priceId: string,
  resume = false
): Promise<string> {
  // Without the signing secret the payment could never be confirmed: do not take it.
  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new AppError(503, "Checkout is unavailable", "CHECKOUT_UNAVAILABLE");
  }
  const prices = await getProductPrices();
  if (!prices.some((price) => price.id === priceId)) {
    throw new AppError(400, "Unknown Fluent price", "INVALID_PRICE");
  }

  const [user] = await db
    .select({ stripeCustomerId: users.stripeCustomerId, tier: users.tier })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) throw new AppError(404, "Account not found", "NOT_FOUND");

  // Before the plan check: a failed renewal keeps Fluent for a while, and what helps is a new card.
  const current = await getSubscription(userId);
  if (current && COLLECTING.includes(current.status) && user.stripeCustomerId) {
    try {
      return await createBillingPortalSession(user.stripeCustomerId);
    } catch (err) {
      // No customer means no subscription left to collect: a new checkout cannot charge twice.
      if (!(err instanceof AppError && err.code === "NO_BILLING_ACCOUNT")) throw err;
    }
  }
  // The token can be older than the purchase, so the database decides.
  if (user.tier === "fluent") {
    throw new AppError(409, "Already on Fluent plan", "ALREADY_FLUENT");
  }

  const customerId = user.stripeCustomerId ?? (await createStripeCustomer(userId, email));
  try {
    return await openCheckout(customerId, userId, priceId, resume);
  } catch (err) {
    if (!isMissingCustomer(err)) throw err;
    const replacement = await createStripeCustomer(userId, email, customerId);
    return openCheckout(replacement, userId, priceId, false);
  }
}

async function openCheckout(
  customerId: string,
  userId: string,
  priceId: string,
  resume: boolean
): Promise<string> {
  // On a return visit, reopen the learner's own session for this exact plan.
  if (resume) {
    const open = await stripe.checkout.sessions.list({ customer: customerId, status: "open" });
    const previous = open.data.find(
      (session) => session.metadata?.userId === userId && session.metadata.priceId === priceId
    );
    if (previous?.url) return previous.url;
  }

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: "subscription",
    line_items: [{ price: priceId, quantity: 1 }],
    allow_promotion_codes: true,
    success_url: `${env.WEB_URL}/billing?success=true&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.WEB_URL}/billing?canceled=true&price=${encodeURIComponent(priceId)}`,
    client_reference_id: userId,
    metadata: { userId, priceId },
    subscription_data: { metadata: { userId } },
  });

  if (!session.url) throw new AppError(502, "Checkout is unavailable", "CHECKOUT_UNAVAILABLE");
  return session.url;
}

// --- Access ---

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Who paid. Stripe's hosted pricing table only carries `client_reference_id`. */
function sessionOwner(session: Stripe.Checkout.Session): string | null {
  const id = session.metadata?.userId ?? session.client_reference_id;
  return id && UUID.test(id) ? id : null;
}

/** Grants Fluent for a paid Checkout session. Safe to repeat: webhook and return page both call it. */
export async function fulfillCheckout(session: Stripe.Checkout.Session): Promise<void> {
  if (session.mode !== "subscription" || !session.subscription || session.payment_status === "unpaid") return;
  const subscriptionId =
    typeof session.subscription === "string" ? session.subscription : session.subscription.id;
  const userId = sessionOwner(session);
  if (!userId) {
    console.error(`Paid checkout ${session.id} names no Versado account`);
    return;
  }
  await syncSubscription(subscriptionId, userId);
}

/** The learner is back from Stripe: grant access now instead of waiting for the webhook. */
export async function confirmCheckout(userId: string, sessionId: string): Promise<void> {
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (sessionOwner(session) !== userId) {
    throw new AppError(404, "Checkout not found", "NOT_FOUND");
  }
  await fulfillCheckout(session);
}

/**
 * Copies a subscription's current state from Stripe into the database.
 *
 * Webhook payloads use the API version of the endpoint in the Stripe dashboard, not the one this
 * SDK is typed for (newer versions moved the billing period), and can arrive out of order. Reading
 * the subscription back through the SDK avoids both.
 */
export async function syncSubscription(subscriptionId: string, buyerId?: string): Promise<void> {
  const sub = await stripe.subscriptions.retrieve(subscriptionId, { expand: ["latest_invoice"] });
  const item = sub.items.data[0];
  if (!item) return;

  const metadataOwner = sub.metadata?.userId;
  const owner = buyerId ?? (metadataOwner && UUID.test(metadataOwner) ? metadataOwner : undefined);
  const inGoodStanding = sub.status === "active" || sub.status === "trialing";
  const invoice = sub.latest_invoice as Stripe.Invoice | null;
  const isRetrying =
    sub.status === "past_due" && invoice !== null && invoice.attempt_count <= MAX_FAILED_ATTEMPTS;

  await db.transaction(async (tx) => {
    const byStripeId = eq(subscriptions.stripeSubscriptionId, sub.id);
    const [known] = await tx.select().from(subscriptions).where(byStripeId).limit(1);
    const userId = known?.userId ?? owner;
    if (!userId) return;

    // The lock keeps the webhook and the return page from both inserting the first record.
    const [user] = await tx
      .select({ stripeCustomerId: users.stripeCustomerId, tier: users.tier })
      .from(users)
      .where(eq(users.id, userId))
      .for("update");
    if (!user) return; // The account was deleted.

    const [record] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1);

    if (record?.stripeSubscriptionId !== sub.id) {
      // A new subscription replaces the stored one only when it is Fluent and paid for.
      if (!inGoodStanding || invoice?.status !== "paid") return;
      if (!fluentProductIds().includes(String(item.price.product))) {
        console.error(`Subscription ${sub.id} is for product ${item.price.product}, not in STRIPE_PRODUCT_ID_FLUENT`);
        return;
      }
    }

    const data = {
      userId,
      stripeSubscriptionId: sub.id,
      stripePriceId: item.price.id,
      status: sub.status,
      currentPeriodStart: new Date(sub.current_period_start * 1000),
      currentPeriodEnd: new Date(sub.current_period_end * 1000),
      cancelAtPeriodEnd: sub.cancel_at_period_end,
      updatedAt: new Date(),
    };
    if (record) await tx.update(subscriptions).set(data).where(eq(subscriptions.id, record.id));
    else await tx.insert(subscriptions).values(data);

    // A failed renewal can only keep Fluent, never bring it back: the next period's invoice starts
    // counting attempts again, and only a payment puts the subscription in good standing.
    const hasAccess = inGoodStanding || (isRetrying && user.tier === "fluent");
    await tx
      .update(users)
      .set({
        tier: hasAccess ? "fluent" : "free",
        // Needed to open the billing portal and to stop billing when the account is deleted.
        stripeCustomerId:
          user.stripeCustomerId ?? (typeof sub.customer === "string" ? sub.customer : sub.customer.id),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
  });
}

export async function createBillingPortalSession(
  stripeCustomerId: string
): Promise<string> {
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: stripeCustomerId,
      return_url: `${env.WEB_URL}/profile`,
    });
    return session.url;
  } catch (err) {
    if (isMissingCustomer(err)) throw new AppError(400, "No billing account", "NO_BILLING_ACCOUNT");
    throw err;
  }
}

export async function getSubscription(userId: string) {
  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .limit(1);
  return sub ?? null;
}

export async function cancelSubscription(stripeSubscriptionId: string) {
  await stripe.subscriptions.update(stripeSubscriptionId, {
    cancel_at_period_end: true,
  });
}

export async function resumeSubscription(stripeSubscriptionId: string) {
  await stripe.subscriptions.update(stripeSubscriptionId, {
    cancel_at_period_end: false,
  });
}
