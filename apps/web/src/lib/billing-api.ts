import { apiClient } from "./api-client";

export interface Price {
  id: string;
  currency: string;
  unitAmount: number;
  recurring: {
    interval: "month" | "year";
    intervalCount: number;
  } | null;
}

export interface Subscription {
  id: string;
  userId: string;
  stripeSubscriptionId: string;
  stripePriceId: string;
  status: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
}

export const billingApi = {
  getPrices() {
    return apiClient<{ prices: Price[] }>("/api/billing/prices");
  },

  createCheckout(priceId: string, resume = false) {
    return apiClient<{ url: string }>("/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ priceId, resume }),
    });
  },

  confirmCheckout(sessionId: string) {
    return apiClient<{ success: boolean }>("/api/billing/confirm", {
      method: "POST",
      body: JSON.stringify({ sessionId }),
    });
  },

  getSubscription() {
    return apiClient<{ subscription: Subscription | null }>(
      "/api/billing/subscription"
    );
  },

  cancelSubscription() {
    return apiClient<{ success: boolean }>("/api/billing/cancel", {
      method: "POST",
    });
  },

  resumeSubscription() {
    return apiClient<{ success: boolean }>("/api/billing/resume", {
      method: "POST",
    });
  },

  createPortalSession() {
    return apiClient<{ url: string }>("/api/billing/portal", {
      method: "POST",
    });
  },
};
