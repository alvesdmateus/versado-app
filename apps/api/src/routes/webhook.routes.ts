import { Hono } from "hono";
import { stripe } from "../lib/stripe";
import { env } from "../env";
import { fulfillCheckout, syncSubscription } from "../services/billing-service";
import type Stripe from "stripe";

export const webhookRoutes = new Hono();

webhookRoutes.post("/stripe", async (c) => {
  if (!env.STRIPE_WEBHOOK_SECRET) return c.json({ error: "Webhook unavailable" }, 503);
  const signature = c.req.header("stripe-signature");
  if (!signature) return c.json({ error: "Missing signature" }, 400);

  const rawBody = await c.req.text();

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      rawBody,
      signature,
      env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error("Webhook signature verification failed:", err);
    return c.json({ error: "Invalid signature" }, 400);
  }

  // A failure here answers 500, and Stripe sends the event again.
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      await fulfillCheckout(event.data.object);
      break;
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await syncSubscription(event.data.object.id);
      break;
    case "invoice.payment_failed": {
      const subscriptionId = invoiceSubscription(event.data.object);
      if (subscriptionId) await syncSubscription(subscriptionId);
      break;
    }
  }

  return c.json({ received: true });
});

/** API versions from 2025-03-31 on moved the subscription from the invoice into `parent`. */
function invoiceSubscription(invoice: Stripe.Invoice): string | null {
  const { parent } = invoice as {
    parent?: { subscription_details?: { subscription?: string } | null } | null;
  };
  const subscription = parent?.subscription_details?.subscription ?? invoice.subscription;
  return typeof subscription === "string" ? subscription : (subscription?.id ?? null);
}
