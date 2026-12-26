import { afterAll, afterEach, beforeEach, expect, test } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Navigate, Route, Routes } from "react-router";
import i18n from "@/i18n";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { ErrorNotificationProvider } from "@/contexts/ErrorNotificationContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { LegacyMarketDeck } from "@/components/marketplace/LegacyMarketDeck";
import { CommunityDetailPage } from "./CommunityDetailPage";
import { CommunityPage } from "./CommunityPage";
import { DiscoverPage } from "./DiscoverPage";

const realFetch = globalThis.fetch;
type Answer = object | number | Promise<object | number>;
/** Answers by path; a number is a status. */
let answer: (url: URL, init?: RequestInit) => Answer;
let asked: URL[];

beforeEach(async () => {
  await i18n.changeLanguage("en");
  asked = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://api.test");
    asked.push(url);
    const body = await answer(url, init);
    return typeof body === "number" ? new Response("{}", { status: body }) : new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
});
afterEach(cleanup);
afterAll(() => {
  globalThis.fetch = realFetch;
});

const deck = (id: string, name = id) => ({
  id, name, description: "", coverImageUrl: null, tags: [], creator: { id: "c", displayName: "Jo" },
  price: 0, rating: 0, reviewCount: 0, purchaseCount: 3, createdAt: "2026-01-01T00:00:00.000Z",
});
const detail = (over: object = {}) => ({
  ...deck("cells", "Cells"), cardCount: 9, reviews: [], isOwner: false, isPurchased: false,
  creator: { id: "c", displayName: "Jo", avatarUrl: null },
  sampleCards: [1, 2, 3].map((n) => ({ id: `s${n}`, front: `front ${n}`, back: `back ${n}` })), ...over,
});

function open(path: string) {
  const auth = { user: { id: "u1" }, isAuthenticated: true, isLoading: false } as unknown as AuthContextValue;
  return render(
    <AuthContext.Provider value={auth}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <ErrorNotificationProvider>
            <Routes>
              <Route path="/discover" element={<DiscoverPage />} />
              <Route path="/community" element={<CommunityPage />} />
              <Route path="/community/:deckId" element={<CommunityDetailPage />} />
              <Route path="/market" element={<Navigate to="/community" replace />} />
              <Route path="/market/:deckId" element={<LegacyMarketDeck />} />
              <Route path="*" element={<p>elsewhere</p>} />
            </Routes>
          </ErrorNotificationProvider>
        </MemoryRouter>
      </ToastProvider>
    </AuthContext.Provider>
  );
}

test("Community says how many decks there are, and loads the rest without repeating one", async () => {
  answer = (url) =>
    url.searchParams.get("offset")
      ? { listings: [deck("b"), deck("c")], total: 3 }
      : { listings: [deck("a"), deck("b")], total: 3 };
  open("/community");
  await screen.findByText("3 decks found");
  fireEvent.click(screen.getByRole("button", { name: "Load More" }));
  await screen.findByRole("button", { name: "c" });
  expect(screen.getAllByRole("article")).toHaveLength(3);
  expect(screen.queryByRole("button", { name: "Load More" })).toBeNull();
});

test("a failed load is not an empty shelf: it says so and tries again", async () => {
  let up = false;
  answer = () => (up ? { listings: [deck("a")], total: 1 } : 500);
  open("/community");
  const alert = await screen.findByRole("alert");
  expect(screen.queryByText("No decks found")).toBeNull();
  up = true;
  fireEvent.click(within(alert).getByRole("button"));
  await screen.findByText("1 deck found");
});

test("no match offers the way back to every deck", async () => {
  answer = (url) => (url.searchParams.get("search") ? { listings: [], total: 0 } : { listings: [deck("a")], total: 1 });
  open("/community");
  await screen.findByText("1 deck found");
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
  await screen.findByText("No decks found");
  fireEvent.click(screen.getByRole("button", { name: "Show all" }));
  await screen.findByText("1 deck found");
  expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("");
});

test("an older answer that arrives late does not replace the newer list", async () => {
  let late!: (body: object) => void;
  answer = (url) =>
    url.searchParams.get("sortBy") === "newest" ? { listings: [deck("new")], total: 1 } : new Promise<object>((resolve) => (late = resolve));
  open("/community");
  await waitFor(() => expect(late).toBeDefined());
  fireEvent.click(screen.getByRole("button", { name: "Sort and filter" }));
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "newest" } });
  await screen.findByRole("button", { name: "new" });
  late({ listings: [deck("old")], total: 1 });
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.queryByRole("button", { name: "old" })).toBeNull();
});

test("a deck shows a sample before the add button, and more on request", async () => {
  answer = () => detail();
  open("/community/cells");
  const add = await screen.findByRole("button", { name: "Add to Library" });
  const first = screen.getByText("front 1");
  expect(first.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByText("front 2")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Show 2 more cards" }));
  expect(screen.getByText("front 3")).toBeTruthy();
});

test("only somebody who has the deck gets the review form; others learn how", async () => {
  answer = () => detail();
  const { unmount } = open("/community/cells");
  await screen.findByText("Add this deck to your library to review it.");
  expect(screen.queryByText("Write a Review")).toBeNull();
  unmount();
  answer = () => detail({ isPurchased: true });
  open("/community/cells");
  await screen.findByText("Write a Review");
});

test("a deck that could not be loaded stays on its own page with a retry", async () => {
  let up = false;
  answer = () => (up ? detail() : 500);
  open("/community/cells");
  const alert = await screen.findByRole("alert");
  up = true;
  fireEvent.click(within(alert).getByRole("button"));
  await screen.findByRole("heading", { name: "Cells" });
});

test("Discover shows a deck once, and a failed Get can be tried again", async () => {
  let gets = 0;
  answer = (url, init) => {
    if (init?.method === "POST") return ++gets === 1 ? 500 : { clonedDeckId: "x" };
    if (url.pathname.endsWith("/popular")) return { decks: [deck("a", "Atoms")] };
    if (url.pathname.endsWith("/recommendations")) return { decks: [deck("a", "Atoms"), deck("b", "Bonds")] };
    if (url.pathname.endsWith("/feed")) return { items: [], hasMore: false };
    if (url.pathname.includes("creators")) return { creators: [] };
    if (url.pathname.includes("tags")) return { tags: [] };
    return { users: [], tags: [] };
  };
  open("/discover");
  await screen.findByRole("button", { name: "Bonds" });
  expect(screen.getAllByRole("button", { name: "Atoms" })).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Get: Bonds" }));
  await waitFor(() => expect(gets).toBe(1));
  await waitFor(() => expect(screen.getByRole("button", { name: "Get: Bonds" }).getAttribute("aria-busy")).toBe("false"));
  fireEvent.click(screen.getByRole("button", { name: "Get: Bonds" }));
  await screen.findByRole("button", { name: "Added: Bonds" });
});

const discover = (feed: (url: URL) => Answer, over: (url: URL, init?: RequestInit) => Answer | undefined = () => undefined) => {
  answer = (url, init) => {
    const other = over(url, init);
    if (other !== undefined) return other;
    if (url.pathname.endsWith("/feed")) return feed(url);
    if (url.pathname.includes("creators")) return { creators: [{ id: "jo", displayName: "Jo", avatarUrl: null, marketplaceDeckCount: 1, matchingTags: [] }] };
    if (url.pathname.includes("trending")) return { tags: [{ tag: "Biology", count: 3 }] };
    if (url.pathname.endsWith("/following")) return { users: [], tags: [] };
    return { decks: [] };
  };
};
const item = (name: string) => ({ type: "deck_published", deck: { ...deck(name), cardCount: 3 }, creator: { id: "c", displayName: "Jo", avatarUrl: null }, matchReason: "followed_user", publishedAt: "2026-12-01T00:00:00.000Z", createdAt: "2026-12-01T00:00:00.000Z" });
const feeds = () => asked.filter((url) => url.pathname.endsWith("/feed"));

test("Discover asks for its feed once, and a slow filter never replaces a newer one", async () => {
  let slow!: (body: object) => void;
  discover((url) => {
    const filter = url.searchParams.get("filter");
    if (filter === "users") return new Promise<object>((resolve) => (slow = resolve));
    return { items: [item(filter === "tags" ? "by topic" : "everything")], hasMore: false };
  });
  open("/discover");
  await screen.findByText("everything");
  await new Promise((r) => setTimeout(r, 50));
  expect(feeds()).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Creators" }));
  await waitFor(() => expect(slow).toBeDefined());
  fireEvent.click(screen.getByRole("button", { name: "Tags" }));
  await screen.findByText("by topic");
  slow({ items: [item("late")], hasMore: false });
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByText("late")).toBeNull();
  expect(screen.getByRole("button", { name: "Tags" }).getAttribute("aria-pressed")).toBe("true");
});

test("Discover keeps the list and its filter when another one cannot be loaded, and says so", async () => {
  discover((url) => (url.searchParams.get("filter") === "users" ? 500 : { items: [item("everything")], hasMore: false }));
  open("/discover");
  await screen.findByText("everything");
  fireEvent.click(screen.getByRole("button", { name: "Creators" }));
  await screen.findByRole("alertdialog");
  screen.getByText("everything");
  const all = screen.getAllByRole("button", { name: "All", hidden: true })[0]!;
  expect(all.getAttribute("aria-pressed")).toBe("true");
});

test("Discover cannot add more to a list whose filter is still changing", async () => {
  let answerCreators!: (body: object) => void;
  discover((url) =>
    url.searchParams.get("filter") === "users"
      ? new Promise<object>((resolve) => (answerCreators = resolve))
      : { items: [item("everything")], hasMore: true }
  );
  open("/discover");
  await screen.findByText("everything");
  const more = screen.getByRole<HTMLButtonElement>("button", { name: "Show More" });
  fireEvent.click(screen.getByRole("button", { name: "Creators" }));
  await waitFor(() => expect(more.disabled).toBe(true));
  answerCreators({ items: [item("by creators")], hasMore: true });
  await screen.findByText("by creators");
  expect(screen.queryByText("everything")).toBeNull();
  expect(more.disabled).toBe(false);
});

test("Discover goes back to the filter of the list on screen, not to one that never arrived", async () => {
  discover((url) => {
    const filter = url.searchParams.get("filter");
    if (filter === "users") return new Promise<object>(() => {});
    return filter === "tags" ? 500 : { items: [item("everything")], hasMore: false };
  });
  open("/discover");
  await screen.findByText("everything");
  fireEvent.click(screen.getByRole("button", { name: "Creators" }));
  fireEvent.click(screen.getByRole("button", { name: "Tags" }));
  await screen.findByRole("alertdialog");
  const pressed = (name: string) => screen.getAllByRole("button", { name, hidden: true })[0]!.getAttribute("aria-pressed");
  expect([pressed("All"), pressed("Creators"), pressed("Tags")]).toEqual(["true", "false", "false"]);
});

test("Discover sends one request per follow, and takes it back when it is refused", async () => {
  let follows = 0;
  discover(() => ({ items: [], hasMore: false }), (_url, init) => (init?.method === "POST" ? (follows++, 500) : undefined));
  open("/discover");
  await screen.findByText("1 deck");
  const topic = await screen.findByRole("button", { name: "#Biology" });
  fireEvent.click(topic);
  expect(topic.getAttribute("aria-pressed")).toBe("true");
  await waitFor(() => expect(topic.getAttribute("aria-pressed")).toBe("false"));
  expect(follows).toBe(1);
});

test("Discover says when nothing could be loaded", async () => {
  answer = () => 500;
  open("/discover");
  await screen.findByRole("alert");
});

test("old /market links open the same deck in Community", async () => {
  answer = () => detail();
  open("/market/cells");
  await screen.findByRole("heading", { name: "Cells" });
  expect(asked.at(-1)!.pathname).toBe("/api/marketplace/cells");
});
