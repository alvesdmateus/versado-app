import { afterEach, beforeEach, describe, expect, setDefaultTimeout, spyOn, test } from "bun:test";
import { eq } from "drizzle-orm";
import Stripe from "stripe";
import { app, authRequest, cleanDatabase, createTestUser } from "./setup";
import { db } from "../db";
import { subscriptions, users } from "../db/schema";
import { env, parseEnv } from "../env";
import { stripe } from "../lib/stripe";

setDefaultTimeout(30_000);

const MONTHLY = "prod_month";
const YEARLY = "prod_year";
const HOUR = 3600;
const now = Math.floor(Date.now() / 1000);

type Spy = ReturnType<typeof spyOn>;
let spies: Record<"prices" | "retrieveSub" | "createSession" | "listSessions" | "retrieveSession" | "createCustomer" | "portal", Spy>;
/** What Stripe would return for the subscription right now. */
let sub: Record<string, unknown>;
const configured = env.STRIPE_PRODUCT_ID_FLUENT;

/** A renewal that failed `attempts` times, counted the way Stripe does: the first charge is 1. */
const failedRenewal = (attempts: number, status = "past_due") =>
  subscription({ status, latest_invoice: { status: "open", attempt_count: attempts } });
const paymentFailed = { parent: { subscription_details: { subscription: "sub_1" } } };

const price = (id: string, interval: string, interval_count: number, unit_amount: number, more = {}) => ({
  id,
  currency: "brl",
  unit_amount,
  recurring: { interval, interval_count, usage_type: "licensed" },
  ...more,
});

function subscription(changes = {}) {
  return {
    id: "sub_1",
    customer: "cus_1",
    status: "active",
    cancel_at_period_end: false,
    current_period_start: now,
    current_period_end: now + HOUR,
    metadata: {},
    latest_invoice: { status: "paid" },
    items: { data: [{ price: { id: "price_year", product: YEARLY } }] },
    ...changes,
  };
}

beforeEach(async () => {
  await cleanDatabase();
  env.STRIPE_PRODUCT_ID_FLUENT = `${MONTHLY},${YEARLY}`;
  sub = subscription();
  spies = {
    prices: spyOn(stripe.prices, "list").mockImplementation((({ product }: { product: string }) =>
      Promise.resolve({
        data:
          product === MONTHLY
            ? [price("price_month", "month", 1, 2990), price("price_weekly", "week", 1, 900)]
            : [price("price_year", "year", 1, 24990), price("price_free", "year", 1, 0)],
      })) as never),
    retrieveSub: spyOn(stripe.subscriptions, "retrieve").mockImplementation((() => Promise.resolve(sub)) as never),
    createSession: spyOn(stripe.checkout.sessions, "create").mockResolvedValue({ url: "https://stripe.test/new" } as never),
    listSessions: spyOn(stripe.checkout.sessions, "list").mockResolvedValue({ data: [] } as never),
    retrieveSession: spyOn(stripe.checkout.sessions, "retrieve"),
    createCustomer: spyOn(stripe.customers, "create").mockResolvedValue({ id: "cus_1" } as never),
    portal: spyOn(stripe.billingPortal.sessions, "create").mockResolvedValue({ url: "https://stripe.test/portal" } as never),
  };
});

afterEach(() => {
  for (const spy of Object.values(spies)) spy.mockRestore();
  env.STRIPE_PRODUCT_ID_FLUENT = configured;
});

async function webhook(type: string, object: unknown) {
  const payload = JSON.stringify({ type, data: { object } });
  const signature = await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret: env.STRIPE_WEBHOOK_SECRET });
  return app.request("/webhooks/stripe", { method: "POST", headers: { "stripe-signature": signature }, body: payload });
}

const paidSession = (changes = {}) => ({
  id: "cs_1",
  mode: "subscription",
  subscription: "sub_1",
  payment_status: "paid",
  metadata: {},
  client_reference_id: null,
  ...changes,
});

async function account(userId: string) {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  const records = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId));
  return { tier: user!.tier, customer: user!.stripeCustomerId, records };
}

/** What Stripe answers for an id it does not know, such as one created with a test key. */
const missing = (param: string) =>
  new Stripe.errors.StripeInvalidRequestError({
    type: "invalid_request_error",
    code: "resource_missing",
    param,
    message: `No such ${param}`,
  });

const post = (path: string, token: string, body: unknown) =>
  authRequest(`/api/billing/${path}`, token, { method: "POST", body: JSON.stringify(body) });

describe("plans and checkout", () => {
  test("the variable takes one product or a list, and rejects anything else", () => {
    const base = { DATABASE_URL: "postgresql://db", JWT_SECRET: "x".repeat(32), STRIPE_SECRET_KEY: "sk_1" };
    const read = (value: string) => {
      const result = parseEnv({ ...base, STRIPE_PRODUCT_ID_FLUENT: value });
      return result.ok ? result.env.STRIPE_PRODUCT_ID_FLUENT : null;
    };
    expect(read("")).toBe("");
    expect(read("prod_a")).toBe("prod_a");
    expect(read("prod_a, prod_b")).toBe("prod_a,prod_b");
    expect(read("prod_a,price_b")).toBeNull();
  });

  test("plans come from every Fluent product, without prices that cannot be shown", async () => {
    const { token } = await createTestUser();
    const { prices } = (await (await authRequest("/api/billing/prices", token)).json()) as { prices: { id: string }[] };
    expect(prices.map(({ id }) => id)).toEqual(["price_month", "price_year"]);
  });

  test("checkout names the learner everywhere Stripe can send it back from", async () => {
    const { user, token } = await createTestUser();
    const res = await post("checkout", token, { priceId: "price_year" });
    expect(await res.json()).toEqual({ url: "https://stripe.test/new" });
    expect(spies.createSession).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: "cus_1",
        client_reference_id: user.id,
        metadata: { userId: user.id, priceId: "price_year" },
        subscription_data: { metadata: { userId: user.id } },
        success_url: expect.stringContaining("session_id={CHECKOUT_SESSION_ID}"),
      })
    );
    expect((await account(user.id)).customer).toBe("cus_1");
  });

  test("resuming reopens only the learner's session for the same plan", async () => {
    const { user, token } = await createTestUser();
    spies.listSessions.mockResolvedValue({
      data: [
        { metadata: { userId: user.id, priceId: "price_month" }, url: "https://stripe.test/other" },
        { metadata: { userId: user.id, priceId: "price_year" }, url: "https://stripe.test/open" },
      ],
    } as never);
    const res = await post("checkout", token, { priceId: "price_year", resume: true });
    expect(await res.json()).toEqual({ url: "https://stripe.test/open" });
    expect(spies.createSession).not.toHaveBeenCalled();
  });

  test("prices outside Fluent, and learners who already have it, cannot check out", async () => {
    const { user, token } = await createTestUser();
    expect((await post("checkout", token, { priceId: "price_other" })).status).toBe(400);
    // The token still says "free": the purchase happened after it was signed.
    await db.update(users).set({ tier: "fluent" }).where(eq(users.id, user.id));
    expect((await post("checkout", token, { priceId: "price_year" })).status).toBe(409);
    expect(spies.createSession).not.toHaveBeenCalled();
  });

  test("a failed renewal leads to fixing the card, not to a second subscription", async () => {
    const { user, token } = await createTestUser();
    await webhook("checkout.session.completed", paidSession({ metadata: { userId: user.id } }));
    // Fluent is kept at first, then ends. The way out is the same.
    for (const [attempts, tier] of [[1, "fluent"], [4, "free"]] as const) {
      sub = failedRenewal(attempts);
      await webhook("invoice.payment_failed", paymentFailed);
      expect((await account(user.id)).tier).toBe(tier);
      const res = await post("checkout", token, { priceId: "price_month" });
      expect(await res.json()).toEqual({ url: "https://stripe.test/portal" });
    }
    expect(spies.createSession).not.toHaveBeenCalled();
  });

  test.each([false, true])("a customer Stripe does not have is replaced (resume: %p)", async (resume) => {
    const { user, token } = await createTestUser();
    await db.update(users).set({ stripeCustomerId: "cus_gone" }).where(eq(users.id, user.id));
    const answer = (value: unknown) => (({ customer }: { customer: string }) =>
      customer === "cus_gone" ? Promise.reject(missing("customer")) : Promise.resolve(value)) as never;
    spies.listSessions.mockImplementation(answer({ data: [] }));
    spies.createSession.mockImplementation(answer({ url: "https://stripe.test/new" }));

    const res = await post("checkout", token, { priceId: "price_year", resume });
    expect(await res.json()).toEqual({ url: "https://stripe.test/new" });
    expect(spies.createCustomer).toHaveBeenCalledTimes(1);
    // Stripe would repeat the missing customer for the key that created it.
    expect(spies.createCustomer.mock.calls[0]![1]).toEqual({ idempotencyKey: `fluent-customer-${user.id}-cus_gone` });
    expect((await account(user.id)).customer).toBe("cus_1");
  });

  test("any other Stripe failure keeps the stored customer", async () => {
    const { user, token } = await createTestUser();
    await db.update(users).set({ stripeCustomerId: "cus_kept" }).where(eq(users.id, user.id));
    spies.createSession.mockRejectedValue(missing("line_items[0][price]"));
    expect((await post("checkout", token, { priceId: "price_year" })).status).toBe(500);
    expect(spies.createCustomer).not.toHaveBeenCalled();
    expect((await account(user.id)).customer).toBe("cus_kept");
  });

  test("a failed renewal whose customer is gone can check out again", async () => {
    const { user, token } = await createTestUser();
    await webhook("checkout.session.completed", paidSession({ metadata: { userId: user.id } }));
    sub = failedRenewal(4);
    await webhook("invoice.payment_failed", paymentFailed);
    spies.portal.mockRejectedValue(missing("customer"));
    const res = await post("checkout", token, { priceId: "price_month" });
    expect(await res.json()).toEqual({ url: "https://stripe.test/new" });
  });

  test("the billing portal says there is no account when Stripe has no customer", async () => {
    const { user, token } = await createTestUser();
    await db.update(users).set({ stripeCustomerId: "cus_gone" }).where(eq(users.id, user.id));
    spies.portal.mockRejectedValue(missing("customer"));
    const res = await post("portal", token, {});
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "NO_BILLING_ACCOUNT" });
  });
});

describe("access", () => {
  test.each([
    ["our checkout", (id: string) => ({ metadata: { userId: id } })],
    ["Stripe's pricing table", (id: string) => ({ client_reference_id: id })],
  ])("a payment through %s grants Fluent", async (_name, owner) => {
    const { user } = await createTestUser();
    const res = await webhook("checkout.session.completed", paidSession(owner(user.id)));
    expect(res.status).toBe(200);
    const { tier, customer, records } = await account(user.id);
    expect(tier).toBe("fluent");
    expect(customer).toBe("cus_1");
    expect(records).toMatchObject([{ stripeSubscriptionId: "sub_1", stripePriceId: "price_year", status: "active" }]);
  });

  test("no access without a payment, for another product or for an unknown buyer", async () => {
    const { user } = await createTestUser();
    const mine = { metadata: { userId: user.id } };
    await webhook("checkout.session.completed", paidSession({ ...mine, payment_status: "unpaid" }));
    sub = subscription({ latest_invoice: { status: "open" } });
    await webhook("checkout.session.completed", paidSession(mine));
    sub = subscription({ items: { data: [{ price: { id: "price_x", product: "prod_other" } }] } });
    await webhook("checkout.session.completed", paidSession(mine));
    sub = subscription();
    expect((await webhook("checkout.session.completed", paidSession({ client_reference_id: "someone" }))).status).toBe(200);
    expect(await account(user.id)).toMatchObject({ tier: "free", records: [] });
  });

  test("the webhook and the return page together leave one record", async () => {
    const { user, token } = await createTestUser();
    const session = paidSession({ metadata: { userId: user.id } });
    spies.retrieveSession.mockResolvedValue(session as never);
    const answers = await Promise.all([
      webhook("checkout.session.completed", session),
      post("confirm", token, { sessionId: "cs_1" }),
    ]);
    expect(answers.map(({ status }) => status)).toEqual([200, 200]);
    const { tier, records } = await account(user.id);
    expect([tier, records.length]).toEqual(["fluent", 1]);
  });

  test("nobody can confirm someone else's payment", async () => {
    const { user } = await createTestUser();
    const other = await createTestUser();
    spies.retrieveSession.mockResolvedValue(paidSession({ metadata: { userId: user.id } }) as never);
    expect((await post("confirm", other.token, { sessionId: "cs_1" })).status).toBe(404);
    expect((await account(other.user.id)).tier).toBe("free");
  });

  // The live endpoint sends API version 2026-01-28.clover: no billing period on the subscription,
  // and the invoice names its subscription under `parent`.
  test("renewal, retried payment, recovery and cancellation follow Stripe", async () => {
    const { user } = await createTestUser();
    await webhook("checkout.session.completed", paidSession({ metadata: { userId: user.id } }));

    sub = subscription({ current_period_end: now + 9 * HOUR, cancel_at_period_end: true });
    expect((await webhook("customer.subscription.updated", { id: "sub_1", items: { data: [{}] } })).status).toBe(200);
    let state = await account(user.id);
    expect(state.tier).toBe("fluent");
    expect(state.records[0]).toMatchObject({ cancelAtPeriodEnd: true, currentPeriodEnd: new Date((now + 9 * HOUR) * 1000) });

    sub = failedRenewal(1);
    await webhook("invoice.payment_failed", paymentFailed);
    state = await account(user.id);
    expect([state.tier, state.records[0]!.status]).toEqual(["fluent", "past_due"]);

    sub = subscription();
    await webhook("customer.subscription.updated", { id: "sub_1" });
    expect((await account(user.id)).tier).toBe("fluent");

    sub = subscription({ status: "canceled" });
    await webhook("customer.subscription.deleted", { id: "sub_1" });
    state = await account(user.id);
    expect([state.tier, state.records[0]!.status]).toEqual(["free", "canceled"]);
  });

  test.each(["unpaid", "canceled"])("Fluent ends when Stripe stops retrying and the subscription is %s", async (status) => {
    const { user } = await createTestUser();
    await webhook("checkout.session.completed", paidSession({ metadata: { userId: user.id } }));
    sub = failedRenewal(1);
    await webhook("customer.subscription.updated", { id: "sub_1" });
    expect((await account(user.id)).tier).toBe("fluent");

    sub = failedRenewal(1, status);
    await webhook(`customer.subscription.${status === "canceled" ? "deleted" : "updated"}`, { id: "sub_1" });
    const { tier, records } = await account(user.id);
    expect([tier, records[0]!.status]).toEqual(["free", status]);
  });

  test("Fluent lasts until the third retry fails, and a later payment brings it back", async () => {
    const { user } = await createTestUser();
    await webhook("checkout.session.completed", paidSession({ metadata: { userId: user.id } }));
    for (const [attempts, tier] of [[1, "fluent"], [3, "fluent"], [4, "free"]] as const) {
      sub = failedRenewal(attempts);
      await webhook("invoice.payment_failed", paymentFailed);
      // Stripe may go on retrying: the stored status says so even after Fluent ended.
      expect(await account(user.id)).toMatchObject({ tier, records: [{ status: "past_due" }] });
    }

    // The next period's invoice has not been tried yet. Nothing was paid, so nothing comes back.
    sub = failedRenewal(0);
    await webhook("customer.subscription.updated", { id: "sub_1" });
    expect((await account(user.id)).tier).toBe("free");

    sub = subscription();
    await webhook("customer.subscription.updated", { id: "sub_1" });
    expect(await account(user.id)).toMatchObject({ tier: "fluent", records: [{ status: "active" }] });
  });

  test("a trial is Fluent from checkout until it ends unpaid", async () => {
    const { user } = await createTestUser();
    // Stripe closes a trial's first invoice, for zero, as paid.
    sub = subscription({ status: "trialing" });
    await webhook("checkout.session.completed", paidSession({ payment_status: "no_payment_required", metadata: { userId: user.id } }));
    expect(await account(user.id)).toMatchObject({ tier: "fluent", records: [{ status: "trialing" }] });

    await webhook("customer.subscription.updated", { id: "sub_1" });
    expect((await account(user.id)).tier).toBe("fluent");

    sub = subscription({ status: "canceled" });
    await webhook("customer.subscription.deleted", { id: "sub_1" });
    expect((await account(user.id)).tier).toBe("free");
  });

  test("a subscription that starts past due grants nothing", async () => {
    const { user } = await createTestUser();
    sub = { ...failedRenewal(1), metadata: { userId: user.id } };
    await webhook("customer.subscription.updated", { id: "sub_1" });
    expect(await account(user.id)).toMatchObject({ tier: "free", records: [] });
  });

  test("an old subscription ending does not touch the one that replaced it", async () => {
    const { user } = await createTestUser();
    await webhook("checkout.session.completed", paidSession({ metadata: { userId: user.id } }));
    sub = subscription({ id: "sub_old", status: "canceled", metadata: { userId: user.id } });
    await webhook("customer.subscription.deleted", { id: "sub_old" });
    expect(await account(user.id)).toMatchObject({ tier: "fluent", records: [{ stripeSubscriptionId: "sub_1" }] });
  });

  test("a forged event is refused", async () => {
    const { user } = await createTestUser();
    const res = await app.request("/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": "t=1,v1=00" },
      body: JSON.stringify({ type: "checkout.session.completed", data: { object: paidSession({ metadata: { userId: user.id } }) } }),
    });
    expect(res.status).toBe(400);
    expect((await account(user.id)).tier).toBe("free");
  });
});
