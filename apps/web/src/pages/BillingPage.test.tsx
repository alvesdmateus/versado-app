/** The plan page when a renewal could not be charged. */
import { afterAll, afterEach, beforeEach, expect, test } from "bun:test";
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { PublicProfile } from "@versado/auth";
import i18n from "@/i18n";
import billing from "@/i18n/locales/en/billing.json";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { ErrorNotificationProvider } from "@/contexts/ErrorNotificationContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { BillingPage } from "./BillingPage";

type Tier = "free" | "fluent";

const { retrying, ended, update } = billing.paymentFailed;
const realFetch = globalThis.fetch;
let status: string;

beforeEach(async () => {
  await i18n.changeLanguage("en");
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const path = new URL(String(input)).pathname;
    if (path === "/api/billing/subscription") {
      return Response.json({ subscription: { status, currentPeriodEnd: "2030-01-15T12:00:00Z", cancelAtPeriodEnd: false } });
    }
    if (path === "/api/billing/prices") {
      const recurring = { interval: "month", intervalCount: 1 };
      return Response.json({ prices: [{ id: "p", currency: "usd", unitAmount: 1000, recurring }] });
    }
    return Response.json({ message: "Unavailable" }, { status: 503 });
  }) as typeof fetch;
});

afterEach(cleanup);
afterAll(() => {
  globalThis.fetch = realFetch;
});

/** `known` is the plan the app has in memory, `actual` the one the server answers with. */
function Page({ known, actual }: { known: Tier; actual: Tier }) {
  const [tier, setTier] = useState(known);
  const [refreshUser] = useState(() => async () => setTier(actual));
  const auth = { user: { id: "u1", tier } as PublicProfile, refreshUser } as AuthContextValue;
  const [router] = useState(() => createMemoryRouter([{ path: "*", element: <BillingPage /> }]));
  return (
    <AuthContext.Provider value={auth}>
      <ToastProvider>
        <ErrorNotificationProvider>
          <RouterProvider router={router} />
        </ErrorNotificationProvider>
      </ToastProvider>
    </AuthContext.Provider>
  );
}

function open(stripeStatus: string, known: Tier, actual = known) {
  status = stripeStatus;
  return render(<Page known={known} actual={actual} />);
}

test.each([
  ["past_due", "fluent", retrying],
  ["past_due", "free", ended],
  ["unpaid", "free", ended],
] as const)("a %s subscription of a %s learner says what happened, with one way out", async (stripeStatus, tier, copy) => {
  const { container } = open(stripeStatus, tier);
  expect(await screen.findByRole("heading", { name: copy.title })).toBeTruthy();
  expect(screen.getByText(copy.body)).toBeTruthy();
  expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([update]);
  // No "Active", no next billing date, no plans on sale, and no Ori.
  expect(container.textContent).not.toContain(billing.active);
  expect(container.textContent).not.toMatch(/20\d\d|\$/);
  expect(container.querySelector("img")).toBeNull();
});

test("an open app learns that Fluent has ended since", async () => {
  open("past_due", "fluent", "free");
  expect(await screen.findByRole("heading", { name: ended.title })).toBeTruthy();
});

test("Stripe out of reach is said on the page, and the button works again", async () => {
  open("past_due", "fluent");
  const button = await screen.findByRole("button", { name: update });
  fireEvent.click(button);
  expect((await screen.findByRole("alert")).textContent).toBe(billing.checkout.failed);
  expect((button as HTMLButtonElement).disabled).toBe(false);
});

test("a plan in good standing keeps its date, and a canceled one leads to the plans", async () => {
  open("active", "fluent");
  expect(await screen.findByText(billing.active)).toBeTruthy();
  expect(screen.getByText(/Next billing: .*2030/)).toBeTruthy();
  cleanup();
  open("canceled", "free");
  expect(await screen.findByRole("radio", { name: /Monthly/ })).toBeTruthy();
  expect(screen.queryByText(update)).toBeNull();
});

test.each(["en", "pt", "es", "fr", "de"])("every line exists in %s", async (language) => {
  await i18n.loadLanguages(language);
  const own = i18n.getResourceBundle(language, "billing").paymentFailed as typeof billing.paymentFailed;
  for (const line of [own.update, ...Object.values(own.retrying), ...Object.values(own.ended)]) expect(line).toBeTruthy();
  if (language !== "en") expect(own.update).not.toBe(update);
});
