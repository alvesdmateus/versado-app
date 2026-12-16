/** The flashcard screens against a small fake of the API: what each one puts first, and its empty and failed states. */
import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import i18n from "@/i18n";
import de from "@/i18n/locales/de/flashcards.json";
import en from "@/i18n/locales/en/flashcards.json";
import es from "@/i18n/locales/es/flashcards.json";
import fr from "@/i18n/locales/fr/flashcards.json";
import pt from "@/i18n/locales/pt/flashcards.json";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { ErrorNotificationProvider } from "@/contexts/ErrorNotificationContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { TrackContext, type TrackContextValue } from "@/contexts/TrackContext";
import { DeckDetailPage } from "@/pages/DeckDetailPage";
import { DecksPage } from "@/pages/DecksPage";
import { HomePage } from "@/pages/HomePage";
import { StudyHistoryPage } from "@/pages/StudyHistoryPage";
import { StudyStatsPage } from "@/pages/StudyStatsPage";

const DAY = 86_400_000;
const realFetch = globalThis.fetch;

/** Answers by path; a function may fail the request. */
let api: Record<string, unknown>;
let patched: unknown[];

/** A deck as the dashboard counts it. */
const deck = (id: string, dueCount: number, masteredCount = 2, cardCount = 10, newCount = 3) => ({
  id, name: `Deck ${id}`, coverImageUrl: null, cardCount, masteredCount, newCount, dueCount,
  progress: Math.round((masteredCount / cardCount) * 100),
});
const listed = (id: string) => ({
  id, name: `Deck ${id}`, description: null, coverImageUrl: null, tags: [], visibility: "private",
  stats: { totalCards: 10, masteredCards: 2 }, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
});
const card = (id: string) => ({
  id, deckId: "a", front: `Front ${id}`, back: `Back ${id}`, tags: [], difficulty: "medium",
  createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
});
/** Ninety days ending today; `studied` maps days ago to [reviews, recalled]. */
const history = (studied: Record<number, [number, number]> = {}) => ({
  days: Array.from({ length: 90 }, (_, i) => {
    const [cardsStudied, correctCount] = studied[89 - i] ?? [0, 0];
    const date = new Date(Date.now() - (89 - i) * DAY);
    return { date: date.toISOString().slice(0, 10), sessions: cardsStudied ? 1 : 0, cardsStudied, correctCount };
  }),
});
const library = (...decks: ReturnType<typeof deck>[]) => {
  api["/api/dashboard"] = { totalCards: 0, mastered: 0, learning: 0, dueToday: 0, streak: 0, decks };
  api["/api/decks"] = decks.map((d) => listed(d.id));
};

beforeEach(async () => {
  await i18n.changeLanguage("en");
  localStorage.setItem("versado:deck-onboard-seen", "true");
  patched = [];
  api = {
    "/api/dashboard/history": history(),
    "/api/study/sessions": { sessions: [], total: 0 },
    "/api/profile/preferences": { favoriteDeckIds: [] },
    "/api/social/popular": { decks: [] },
  };
  library();
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    if (init?.method && init.method !== "GET") patched.push(JSON.parse(String(init.body)));
    return path in api ? new Response(JSON.stringify(api[path])) : new Response("{}", { status: 500 });
  }) as typeof fetch;
});
afterEach(cleanup);
afterAll(() => {
  globalThis.fetch = realFetch;
});

const auth = { user: { id: "u1", tier: "free" } } as unknown as AuthContextValue;
const track = { track: { examMode: { enabled: false } } } as unknown as TrackContextValue;

function show(page: ReactElement, path = "/page", at = path) {
  const router = createMemoryRouter([{ path, element: page }, { path: "*", element: <p>elsewhere</p> }], { initialEntries: [at] });
  render(
    <AuthContext.Provider value={auth}>
      <TrackContext.Provider value={track}>
        <ToastProvider>
          <ErrorNotificationProvider>
            <RouterProvider router={router} />
          </ErrorNotificationProvider>
        </ToastProvider>
      </TrackContext.Provider>
    </AuthContext.Provider>
  );
  return router;
}

describe("Flashcards tab", () => {
  test("adds up what is due and starts with the fullest deck", async () => {
    library(deck("a", 3), deck("b", 0), deck("c", 8));
    const router = show(<HomePage />);
    const study = await screen.findByRole("button", { name: "Study 11 cards" });
    expect(screen.getByText("Due in 2 decks")).toBeTruthy();
    expect(screen.getByText("Starts with Deck c")).toBeTruthy();
    fireEvent.click(study);
    expect(router.state.location.pathname).toBe("/study/c");
  });

  test("offers no study button when nothing is due", async () => {
    library(deck("a", 0));
    show(<HomePage />);
    expect(await screen.findByRole("link", { name: /Deck a/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Study/ })).toBeNull();
  });

  test("a long library lists the due decks and a way to the rest", async () => {
    library(deck("a", 1), ...["b", "c", "d", "e", "f"].map((id) => deck(id, 0)));
    show(<HomePage />);
    const list = await screen.findByRole("list", { name: "Due now" });
    expect(within(list).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/decks/a", "/decks"]);
    expect(within(list).getByText("All 6 decks")).toBeTruthy();
  });

  test("without a deck, creating one is the first step and free shared decks come second", async () => {
    api["/api/social/popular"] = {
      decks: [
        { id: "s1", name: "Free deck", price: 0, cardCount: 10 },
        { id: "s2", name: "Paid deck", price: 500, cardCount: 10 },
      ],
    };
    show(<HomePage />);
    fireEvent.click(await screen.findByRole("button", { name: en.empty.create }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Add Free deck", hidden: true })).toBeTruthy();
    expect(screen.queryByText("Paid deck")).toBeNull();
  });

  test("a failed load can be tried again", async () => {
    const stats = api["/api/dashboard"];
    delete api["/api/dashboard"];
    show(<HomePage />);
    await screen.findByText(en.error.title, {}, { timeout: 4000 });
    api["/api/dashboard"] = stats;
    fireEvent.click(screen.getByRole("button", { name: en.error.retry }));
    expect(await screen.findByText(en.empty.title)).toBeTruthy();
  });
});

describe("All decks", () => {
  test("groups by what is due, and a filter can be cleared", async () => {
    library(deck("a", 2), ...["b", "c", "d", "e", "f"].map((id) => deck(id, 0)));
    api["/api/profile/preferences"] = { favoriteDeckIds: ["b"] };
    show(<DecksPage />);
    expect(within(await screen.findByRole("list", { name: "Due now" })).getAllByRole("link")).toHaveLength(1);
    expect(within(screen.getByRole("list", { name: "Up to date" })).getAllByRole("link")).toHaveLength(5);

    const options = screen.getByRole("button", { name: en.list.options });
    expect(options.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(options);
    fireEvent.click(screen.getByRole("button", { name: en.filter.favorites }));
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("button", { name: en.list.filterOn })).toBeTruthy();

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    fireEvent.click(screen.getByRole("button", { name: en.list.showAll }));
    expect(screen.getAllByRole("link")).toHaveLength(6);
  });

  test("still lists the decks when the counts cannot be read", async () => {
    library(deck("a", 2));
    delete api["/api/dashboard"];
    show(<DecksPage />);
    expect(await screen.findByText("2 of 10 mastered", {}, { timeout: 4000 })).toBeTruthy();
  });
});

describe("a deck", () => {
  const open = (cards: string[], schedule: object) => {
    api["/api/decks/a"] = listed("a");
    api["/api/flashcards/deck/a"] = cards.map(card);
    api["/api/decks/a/cards"] = cards.map(card);
    api["/api/study/decks/a/stats"] = schedule;
    return show(<DeckDetailPage />, "/decks/:deckId", "/decks/a");
  };

  test("studies what is due and marks only those cards", async () => {
    const router = open(["1", "2"], { total: 2, mastered: 1, dueToday: 1, dueCardIds: ["2"], nextDueAt: null });
    const rows = within(await screen.findByRole("list", { name: "Cards" })).getAllByRole("button");
    expect(rows.map((row) => row.textContent)).toEqual(["Front 2Back 2Due", "Front 1Back 1"]);
    fireEvent.click(screen.getByRole("button", { name: "Study 1 card" }));
    expect(router.state.location.pathname).toBe("/study/a");
  });

  test("with nothing due, says when and offers practice", async () => {
    const next = new Date(Date.now() + 3 * DAY).toISOString();
    const router = open(["1"], { total: 1, mastered: 1, dueToday: 0, dueCardIds: [], nextDueAt: next });
    expect(await screen.findByText(/^Next card: /)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: en.deck.practice }));
    expect(router.state.location.search).toBe("?mode=practice");
  });

  test("the menu adds a favorite, and Escape gives the focus back", async () => {
    open(["1"], { total: 1, mastered: 0, dueToday: 1, dueCardIds: ["1"], nextDueAt: null });
    const menu = await screen.findByRole("button", { name: en.deck.menu });
    await waitFor(() => {
      fireEvent.click(menu);
      fireEvent.click(screen.getByRole("menuitem", { name: /favorites/i }));
    });
    await waitFor(() => expect(patched).toEqual([{ favoriteDeckIds: ["a"] }]));
    fireEvent.click(menu);
    fireEvent.keyDown(screen.getAllByRole("menuitem")[0]!, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(menu);
  });
});

describe("history and statistics", () => {
  const session = (id: string, deckDeleted = false) => ({
    id, deckId: "a", deckName: "Deck a", deckDeleted,
    startedAt: new Date(Date.now() - 60_000).toISOString(), endedAt: null,
    reviews: [{ rating: 3, reviewedAt: new Date().toISOString() }],
    stats: { cardsStudied: 4, correctCount: 3, incorrectCount: 1, averageTimeMs: 1 },
  });

  test("a session leads to its deck, unless the deck is gone", async () => {
    api["/api/study/sessions"] = { sessions: [session("1"), session("2", true)], total: 2 };
    show(<StudyHistoryPage />);
    expect(await screen.findAllByText("3 of 4 recalled")).toHaveLength(2);
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getAllByText("1 min")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: en.sessionsPage.more })).toBeNull();
  });

  test("before the first session, history offers a deck to study", async () => {
    library(deck("a", 2));
    const router = show(<StudyHistoryPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Study Deck a" }));
    expect(router.state.location.pathname).toBe("/study/a");
  });

  test("statistics compare two weeks with the two before", async () => {
    library(deck("a", 2));
    api["/api/dashboard/history"] = history({ 1: [20, 16], 5: [20, 16], 16: [20, 12], 20: [20, 12] });
    show(<StudyStatsPage />);
    expect(await screen.findByText("2 of 10 cards mastered")).toBeTruthy();
    expect(screen.getByText("32 of 40 cards remembered")).toBeTruthy();
    expect(screen.getByText("80%, up from 60% in the two weeks before")).toBeTruthy();
    expect(screen.getByRole("img", { name: /^Reviews per day\. Most: 20/ })).toBeTruthy();
  });

  test("statistics report no recall before three days of study", async () => {
    library(deck("a", 2));
    api["/api/dashboard/history"] = history({ 1: [20, 16] });
    show(<StudyStatsPage />);
    expect(await screen.findByText(en.statsPage.needDays)).toBeTruthy();
    expect(screen.queryByText(/cards remembered/)).toBeNull();
  });
});

test("every language has every text, with the same values in it", () => {
  const flat = (value: object, at = ""): Array<[string, string]> =>
    Object.entries(value).flatMap(([key, v]) => (typeof v === "string" ? [[at + key, v]] : flat(v, `${at}${key}.`)));
  const shape = (texts: object) => flat(texts).map(([key, v]) => [key, (v.match(/\{\{\w+\}\}/g) ?? []).sort().join()]);
  for (const other of [pt, es, de, fr]) expect(shape(other)).toEqual(shape(en));
});
