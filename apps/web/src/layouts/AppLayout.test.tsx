import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { PublicProfile } from "@versado/auth";
import i18n from "@/i18n";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { TrackProvider } from "@/contexts/TrackContext";
import { motionPreference, setMotionPreference } from "@/lib/motion";
import { AppLayout } from "./AppLayout";

const realFetch = globalThis.fetch;
const realMatchMedia = window.matchMedia;

/** The window's width, read by min-width queries; `resize` tells whoever listens. */
let width: number;
let listeners: Map<(e: { matches: boolean }) => void, () => boolean>;
const resize = (to: number) => act(() => {
  width = to;
  listeners.forEach((matches, tell) => tell({ matches: matches() }));
});

beforeEach(async () => {
  await i18n.changeLanguage("en");
  listeners = new Map();
  window.matchMedia = ((query: string) => {
    const min = query.match(/min-width: (\d+)px/);
    const matches = () => !!min && width >= Number(min[1]);
    return {
      get matches() {
        return matches();
      },
      addEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.set(l, matches),
      removeEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.delete(l),
    };
  }) as unknown as typeof window.matchMedia;
  globalThis.fetch = (async (input: RequestInfo | URL) =>
    new Response(JSON.stringify(String(input).includes("/reviews/due") ? { reviews: ["a", "b", "c"].map((id) => ({ module: { id }, progress: {} })), nextReviewAt: null } : { onboardingCompleted: true, tracks: [] }))) as typeof fetch;
});
afterEach(cleanup);
afterAll(() => {
  globalThis.fetch = realFetch;
  window.matchMedia = realMatchMedia;
});

async function open(at: number) {
  width = at;
  const user = { id: "u", emailVerified: true, tier: "free" } as unknown as PublicProfile;
  const router = createMemoryRouter([{ path: "/", element: <AppLayout />, children: [{ index: true, element: <input aria-label="draft" /> }] }]);
  render(
    <AuthContext.Provider value={{ user, isAuthenticated: true, isLoading: false } as AuthContextValue}>
      <ThemeProvider>
        <ToastProvider>
          <TrackProvider>
            <RouterProvider router={router} />
          </TrackProvider>
        </ToastProvider>
      </ThemeProvider>
    </AuthContext.Provider>
  );
  await screen.findByText("3");
}

const tabs = () => within(screen.getByRole("navigation")).getAllByRole("button").map((b) => b.textContent);
/** Whether the tabs come before the page for the keyboard. */
const railFirst = () => !!(screen.getByRole("navigation").compareDocumentPosition(screen.getByRole("main")) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("Reduce motion belongs to the account", () => {
  afterEach(() => setMotionPreference("system"));
  /** Answers the preferences with `saved` once `release` is called. */
  function preferences(saved: object) {
    const others = globalThis.fetch;
    let release = () => {};
    const ready = new Promise<void>((r) => (release = r));
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!String(input).includes("/profile/preferences")) return others(input, init);
      await ready;
      return new Response(JSON.stringify({ onboardingCompleted: true, ...saved }));
    }) as typeof fetch;
    return async () => act(async () => { release(); await new Promise((r) => setTimeout(r, 20)); });
  }

  it("does not follow the next account on this browser", async () => {
    setMotionPreference("still"); // left by whoever used it before
    const answer = preferences({});
    await open(500);
    await answer();
    expect(motionPreference()).toBe("system");
  });

  it("comes with the account to a new browser", async () => {
    const answer = preferences({ motion: "still" });
    await open(500);
    await answer();
    expect(motionPreference()).toBe("still");
  });

  it("keeps a switch turned while the saved choice was still on its way", async () => {
    const answer = preferences({ motion: "system" });
    await open(500);
    act(() => setMotionPreference("still"));
    await answer();
    expect(motionPreference()).toBe("still");
  });
});

describe("App navigation", () => {
  it("moves to the side from 840 px with the same tabs, order and due count", async () => {
    await open(839);
    const bar = tabs();
    expect(bar).toEqual(["Learn", "Review3 checks due", "Flashcards", "Profile"]);
    expect(railFirst()).toBe(false);
    cleanup();
    await open(840);
    expect(tabs()).toEqual(bar);
    expect(railFirst()).toBe(true);
  });

  it("follows the width while the page stays mounted", async () => {
    await open(600);
    const draft = screen.getByLabelText<HTMLInputElement>("draft");
    draft.value = "half written";
    resize(1280);
    expect(railFirst()).toBe(true);
    resize(600);
    expect(railFirst()).toBe(false);
    expect(screen.getByLabelText<HTMLInputElement>("draft").value).toBe("half written");
  });
});
