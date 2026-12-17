/** Every payment surface, in a browser visit (unchanged) and in the Android app (no trace of payment). */
import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import type { ReactElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { PublicProfile } from "@versado/auth";
import i18n from "@/i18n";
import billing from "@/i18n/locales/en/billing.json";
import decks from "@/i18n/locales/en/decks.json";
import errors from "@/i18n/locales/en/errors.json";
import profile from "@/i18n/locales/en/profile.json";
import { AIGenerateModal } from "@/components/decks/AIGenerateModal";
import { ImportDeckModal } from "@/components/decks/ImportDeckModal";
import { TextExtractModal } from "@/components/decks/TextExtractModal";
import { SubscriptionSection } from "@/components/profile/SubscriptionSection";
import { UpgradeBanner } from "@/components/profile/UpgradeBanner";
import { GoFluentModal } from "@/components/shared/GoFluentModal";
import { LimitReachedModal } from "@/components/shared/LimitReachedModal";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { ErrorNotificationProvider } from "@/contexts/ErrorNotificationContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { BillingPage } from "@/pages/BillingPage";
import { FluentPage } from "@/pages/FluentPage";
import { endTwaSession, startTwaSession } from "./twa-session";

const PAYMENT = /fluent|upgrade|subscri|billing|pricing|stripe|checkout|free plan|[$€£]\s?\d/i;

const realFetch = globalThis.fetch;
let requests: string[] = [];
let responses: Record<string, { status?: number; body: unknown }>;

const subscription = {
  id: "sub",
  userId: "u1",
  stripeSubscriptionId: "sub_x",
  stripePriceId: "price_x",
  status: "active",
  currentPeriodStart: "2026-01-01T00:00:00Z",
  currentPeriodEnd: "2026-02-01T00:00:00Z",
  cancelAtPeriodEnd: false,
};

beforeEach(async () => {
  await i18n.changeLanguage("en");
  endTwaSession();
  requests = [];
  responses = {
    "/api/billing/subscription": { body: { subscription } },
    "/api/billing/prices": {
      body: {
        prices: [
          { id: "p", currency: "usd", unitAmount: 1000, recurring: { interval: "month", intervalCount: 1 } },
        ],
      },
    },
    "/api/ai/usage": { body: { used: 5, limit: 5 } },
  };
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const path = new URL(String(input)).pathname;
    requests.push(path);
    const { status = 200, body } = responses[path] ?? { status: 404, body: { message: "Not found" } };
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
});

afterEach(() => {
  cleanup();
  endTwaSession();
});

afterAll(() => {
  globalThis.fetch = realFetch;
});

function show(ui: ReactElement, { tier = "free", path = "/here" }: { tier?: "free" | "fluent"; path?: string } = {}) {
  const auth = {
    user: { id: "u1", email: "ana@example.com", displayName: "Ana", tier } as PublicProfile,
    isAuthenticated: true,
    isLoading: false,
    refreshUser: () => Promise.resolve(),
  } as AuthContextValue;
  const router = createMemoryRouter(
    [{ path: "/", element: <p>Learn hub</p> }, { path: "*", element: ui }],
    { initialEntries: [path] }
  );
  return render(
    <AuthContext.Provider value={auth}>
      <ToastProvider>
        <ErrorNotificationProvider>
          <RouterProvider router={router} />
        </ErrorNotificationProvider>
      </ToastProvider>
    </AuthContext.Provider>
  );
}

const noop = () => {};

function expectNoPayment() {
  expect(document.body.textContent).not.toMatch(PAYMENT);
  expect(document.querySelector("stripe-pricing-table")).toBeNull();
  expect(document.querySelector("a[href]")).toBeNull();
  expect(requests.filter((path) => path.startsWith("/api/billing"))).toEqual([]);
}

describe("in the Android app", () => {
  beforeEach(startTwaSession);

  test("the profile shows no upgrade banner and no subscription settings", () => {
    const { container } = show(
      <>
        <UpgradeBanner />
        <SubscriptionSection />
      </>,
      { tier: "fluent" }
    );
    expect(container.textContent).toBe("");
    expectNoPayment();
  });

  test.each([
    ["/billing", "free"],
    ["/billing", "fluent"],
    ["/billing?success=true", "free"],
    ["/fluent", "free"],
  ] as const)("visiting %s as a %s user leads to the learn hub", (path, tier) => {
    show(path === "/fluent" ? <FluentPage /> : <BillingPage />, { path, tier });
    expect(screen.getByText("Learn hub")).toBeTruthy();
    expectNoPayment();
  });

  test.each(["free", "fluent"] as const)("a failed payment is not mentioned to a %s user", (tier) => {
    responses["/api/billing/subscription"] = { body: { subscription: { ...subscription, status: "past_due" } } };
    show(<BillingPage />, { path: "/billing", tier });
    expect(screen.getByText("Learn hub")).toBeTruthy();
    expectNoPayment();
  });

  test.each(["ai", "review", "deck", "card", "exam", "generic"] as const)(
    "the %s limit is explained without an offer, and closes",
    (limit) => {
      const onClose = mock(noop);
      show(<GoFluentModal isOpen onClose={onClose} limit={limit} />);
      expect(screen.getByRole("dialog").textContent).toContain(errors.limits[limit].description);
      expectNoPayment();
      fireEvent.click(screen.getByText("Close"));
      expect(onClose).toHaveBeenCalledTimes(1);
    }
  );

  test("a closed limit notice renders nothing", () => {
    show(<GoFluentModal isOpen={false} onClose={noop} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("the daily limit modal explains the limit only", () => {
    show(<LimitReachedModal isOpen onClose={noop} />);
    expect(screen.getByText(errors.limits.review.title)).toBeTruthy();
    expectNoPayment();
  });

  test.each([
    ["AI generation", AIGenerateModal],
    ["text extraction", TextExtractModal],
  ])("%s says the limit was reached", async (_name, Dialog) => {
    show(<Dialog isOpen onClose={noop} deckId="d1" onGenerated={noop} />);
    expect(await screen.findByText(errors.limits.ai.title)).toBeTruthy();
    expectNoPayment();
  });

  test("the API's own upgrade message is replaced", async () => {
    responses["/api/ai/usage"] = { body: { used: 0, limit: 5 } };
    responses["/api/ai/generate"] = {
      status: 403,
      body: { message: "Free plan is limited. Go Fluent for more.", code: "AI_LIMIT_REACHED" },
    };
    show(<AIGenerateModal isOpen onClose={noop} deckId="d1" onGenerated={noop} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Cells" } });
    fireEvent.click(screen.getByRole("button", { name: decks.aiGenerate.generate }));
    expect(await screen.findByText(errors.limits.ai.description)).toBeTruthy();
    expectNoPayment();
  });

  test("importing past the deck limit shows no offer", async () => {
    responses["/api/decks"] = {
      status: 403,
      body: { message: "Free plan is limited to 5 decks. Go Fluent for more.", code: "DECK_LIMIT_REACHED" },
    };
    show(<ImportDeckModal isOpen onClose={noop} onImported={noop} />);
    await importFile();
    expect(await screen.findByText(errors.limits.deck.description)).toBeTruthy();
    expectNoPayment();
  });
});

describe("in a browser", () => {
  test("the profile offers the upgrade and the subscription settings", async () => {
    show(
      <>
        <UpgradeBanner />
        <SubscriptionSection />
      </>,
      { tier: "fluent" }
    );
    expect(screen.getByRole("link", { name: /See plans/ }).getAttribute("href")).toBe("/billing");
    expect(await screen.findByText(profile.subscription.manageBilling)).toBeTruthy();
  });

  test.each([
    ["/billing", BillingPage],
    ["/fluent", FluentPage],
  ])("%s shows the plans", async (path, Page) => {
    show(<Page />, { path });
    expect(await screen.findByRole("radio", { name: /Monthly/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: billing.checkout.continue })).toBeTruthy();
    expect(screen.queryByText("Learn hub")).toBeNull();
  });

  test.each([
    ["ai", "aiLimitReached"],
    ["review", "reviewLimitReached"],
    ["deck", "deckLimitReached"],
    ["card", "cardLimitReached"],
    ["exam", "tierLimit"],
  ] as const)("the %s limit is named in the offer, which can be paid for right there", async (limit, reason) => {
    const onClose = mock(noop);
    show(<GoFluentModal isOpen onClose={onClose} limit={limit} />);
    expect(screen.getByRole("dialog", { name: billing.fluentPlanName })).toBeTruthy();
    expect(screen.getByText(errors.codes[reason].description)).toBeTruthy();
    expect(await screen.findByRole("button", { name: billing.checkout.continue })).toBeTruthy();
    fireEvent.click(screen.getByText(billing["goFluent.maybeLater"]));
    fireEvent.click(screen.getByText(billing.leave.confirm));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("a closed offer asks for no prices", () => {
    show(<GoFluentModal isOpen={false} onClose={noop} limit="deck" />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(requests).toEqual([]);
  });

  test("the AI limits keep their upgrade offers", async () => {
    show(<AIGenerateModal isOpen onClose={noop} deckId="d1" onGenerated={noop} />);
    expect(await screen.findByText(errors.codes.aiLimitReached.description)).toBeTruthy();
    cleanup();
    show(<TextExtractModal isOpen onClose={noop} deckId="d1" onGenerated={noop} />);
    expect(await screen.findByText(decks.textExtract.limitMessage)).toBeTruthy();
  });

  test("the API's message is shown as it is", async () => {
    const message = "Free plan is limited to 5 decks. Go Fluent for more.";
    responses["/api/decks"] = { status: 403, body: { message, code: "DECK_LIMIT_REACHED" } };
    show(<ImportDeckModal isOpen onClose={noop} onImported={noop} />);
    await importFile();
    expect(await screen.findByText(message)).toBeTruthy();
  });
});

async function importFile() {
  const file = new File(["front,back\nCell,Unit of life"], "biology.csv", { type: "text/csv" });
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
  // Step 2 replaces the file picker once the file is parsed; its last button runs the import.
  await screen.findByDisplayValue("biology");
  const buttons = screen.getAllByRole("button");
  fireEvent.click(buttons[buttons.length - 1]!);
}
