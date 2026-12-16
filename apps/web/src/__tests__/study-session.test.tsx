/** The flashcard study screen against a small fake of the study API. */
import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { PublicProfile } from "@versado/auth";
import { scheduleReview, type ReviewRating } from "@versado/algorithms";
import i18n from "@/i18n";
import english from "@/i18n/locales/en/study.json";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import type { DueCard } from "@/lib/study-api";
import { StudySessionPage } from "@/pages/StudySessionPage";

const DAY = 86_400_000;
const realFetch = globalThis.fetch;

interface Sent {
  reviewId: string;
  sessionId: string;
  progressId: string;
  version: number;
  rating: ReviewRating;
  practice?: boolean;
  forceMaster?: boolean;
}

let cards: DueCard[];
let sent: Sent[];
/** Replaces the answer of a path, e.g. to fail it. */
let override: Record<string, (body: string) => Response | Promise<Response>>;

function card(name: string, dueInDays: number, schedule = { interval: 6, repetitions: 2, easeFactor: 2.5 }): DueCard {
  return {
    progress: {
      id: `p-${name}`,
      userId: "u1",
      cardId: name,
      deckId: "d1",
      status: "review",
      dueDate: new Date(Date.now() + dueInDays * DAY).toISOString(),
      lastReviewedAt: null,
      version: 1,
      ...schedule,
    },
    flashcard: { id: name, deckId: "d1", front: `${name}?`, back: `${name}!`, tags: [] } as unknown as DueCard["flashcard"],
  };
}

const isDue = (c: DueCard) => new Date(c.progress.dueDate) <= new Date();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function applyReview(review: Sent): Response {
  sent.push(review);
  const found = cards.find((c) => c.progress.id === review.progressId)!;
  if (!review.practice) {
    if (found.progress.version !== review.version) return json({ code: "REVIEW_CONFLICT" }, 409);
    const next = scheduleReview(found.progress, review.rating, { forceMaster: review.forceMaster });
    found.progress = {
      ...found.progress,
      interval: next.interval,
      dueDate: next.nextReviewDate.toISOString(),
      version: review.version + 1,
    };
  }
  return json({ updatedProgress: found.progress, nextReviewDate: found.progress.dueDate });
}

function answer(path: string, body: string | undefined): Response {
  if (path.endsWith("/due")) return json(cards.filter(isDue));
  if (path.endsWith("/practice")) return json(cards.filter((c) => !isDue(c)));
  if (path.endsWith("/stats")) {
    const later = cards.filter((c) => !isDue(c)).map((c) => c.progress.dueDate).sort();
    return json({ total: cards.length, dueToday: cards.length - later.length, nextDueAt: later[0] ?? null });
  }
  if (path === "/api/study/review") return applyReview(JSON.parse(body!) as Sent);
  if (path === "/api/study/sessions") return json({ id: "s1" }, 201);
  return json({});
}

beforeEach(async () => {
  await i18n.changeLanguage("en");
  localStorage.setItem("versado:study-onboard-seen", "true");
  sent = [];
  override = {};
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    return override[path] ? override[path](init?.body as string) : answer(path, init?.body as string | undefined);
  }) as typeof fetch;
});

afterEach(cleanup);
afterAll(() => {
  globalThis.fetch = realFetch;
});

function open(path = "/study/d1") {
  const auth = { user: { id: "u1", tier: "free" } as PublicProfile, isAuthenticated: true } as AuthContextValue;
  const router = createMemoryRouter(
    [
      { path: "/study/:deckId", element: <StudySessionPage /> },
      { path: "*", element: <p>elsewhere</p> },
    ],
    { initialEntries: [path] }
  );
  render(
    <AuthContext.Provider value={auth}>
      <RouterProvider router={router} />
    </AuthContext.Provider>
  );
  return router;
}

async function reveal() {
  fireEvent.click(await screen.findByText(english.card.tapToReveal));
  return screen.findByRole("group");
}

const choices = (group: HTMLElement) => within(group).getAllByRole("button").map((b) => b.textContent);

describe("due study", () => {
  test("offers Again and shows the intervals the scheduler will store", async () => {
    cards = [card("a", -1)];
    open();
    expect(choices(await reveal())).toEqual(["Again1 day", "Hard15 days", "Good15 days", "Easy15 days"]);
  });

  test("a card that is not due is never offered", async () => {
    cards = [card("later", 3), card("now", -1)];
    open();
    expect(await screen.findByText("now?")).toBeTruthy();
    expect(screen.getByText("1 / 1")).toBeTruthy();
    expect(screen.queryByText("later?")).toBeNull();
  });

  test("Again is sent as a lapse, by button or by the key 1", async () => {
    cards = [card("a", -2), card("b", -1)];
    open();
    fireEvent.click(within(await reveal()).getByText("Again"));
    await screen.findByText("b?");
    await reveal();
    fireEvent.keyDown(window, { key: "1" });
    expect(await screen.findByText(english.complete.heading)).toBeTruthy();
    expect(sent).toMatchObject([
      { progressId: "p-a", version: 1, rating: 1, practice: false },
      { progressId: "p-b", version: 1, rating: 1, practice: false },
    ]);
  });

  test("a double tap sends one rating", async () => {
    cards = [card("a", -1)];
    open();
    const good = within(await reveal()).getByText("Good");
    fireEvent.click(good);
    fireEvent.click(good);
    await screen.findByText(english.complete.heading);
    expect(sent).toHaveLength(1);
  });

  test("the summary offers the cards that are still due", async () => {
    cards = [card("a", -1)];
    override["/api/study/decks/d1/stats"] = () => json({ total: 30, dueToday: 4, nextDueAt: null });
    open();
    fireEvent.click(within(await reveal()).getByText("Good"));
    expect(await screen.findByText("Review 4 more due cards")).toBeTruthy();
  });
});

describe("nothing due", () => {
  test("says when the next card comes back and offers practice, which changes no date", async () => {
    cards = [card("later", 3)];
    const before = structuredClone(cards);
    open();
    expect(await screen.findByText(english.empty.heading)).toBeTruthy();
    expect(screen.getByText(/^Next card: /)).toBeTruthy();

    fireEvent.click(screen.getByText(english.empty.practice));
    expect(await screen.findByText(english.session.practiceNote)).toBeTruthy();
    const group = await reveal();
    expect(choices(group)).toEqual(["Not yet", "Got it"]);
    fireEvent.click(within(group).getByText("Got it"));

    expect(await screen.findByText(english.complete.practiceHeading)).toBeTruthy();
    expect(sent).toMatchObject([{ rating: 3, practice: true }]);
    expect(cards).toEqual(before);
  });

  test("practice in a deck where every card is due leads to the due cards", async () => {
    cards = [card("a", -1)];
    open("/study/d1?mode=practice");
    fireEvent.click(await screen.findByText(english.empty.studyDue));
    expect(await screen.findByText("a?")).toBeTruthy();
  });

  test("a deck without cards says so", async () => {
    cards = [];
    open();
    expect(await screen.findByText(english.empty.noCardsHeading)).toBeTruthy();
    expect(screen.queryByText(english.empty.practice)).toBeNull();
  });
});

describe("when something fails", () => {
  const serverError = () => json({ error: "Internal server error" }, 500);
  const noConnection = () => {
    throw new TypeError("Failed to fetch");
  };

  test("a deck that fails to load says so, and loads on a second try", async () => {
    cards = [card("a", -1)];
    override["/api/study/decks/d1/due"] = serverError;
    open();
    expect(await screen.findByText(english.saving.errorHeading)).toBeTruthy();
    expect(screen.queryByText(english.empty.heading)).toBeNull();

    override = {};
    fireEvent.click(screen.getByText(english.saving.tryAgain));
    expect(await screen.findByText("a?")).toBeTruthy();
  });

  test("offline without a copy of the deck looks different from an empty one, and recovers by itself", async () => {
    cards = [card("a", -1)];
    override["/api/study/decks/d1/init-progress"] = noConnection;
    open();
    expect(await screen.findByText(english.saving.offlineHeading)).toBeTruthy();

    override = {};
    fireEvent(window, new Event("online"));
    expect(await screen.findByText("a?")).toBeTruthy();
  });

  test("a failed rating keeps the card, is not counted, and is sent again under the same id", async () => {
    cards = [card("a", -2), card("b", -1)];
    const ids: string[] = [];
    const lost = async (body: string) => {
      ids.push((JSON.parse(body) as Sent).reviewId);
      return serverError();
    };
    override["/api/study/review"] = lost;
    open();
    fireEvent.click(within(await reveal()).getByText("Hard"));
    expect((await screen.findByRole("alert")).textContent).toContain(english.saving.unsaved);
    expect(screen.getByText("1 / 2")).toBeTruthy();
    expect(sent).toEqual([]);

    override = {};
    fireEvent.click(within(screen.getByRole("alert")).getByRole("button"));
    expect(await screen.findByText("2 / 2")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(sent).toMatchObject([{ rating: 2, reviewId: ids[0] }]);

    fireEvent.click(within(await reveal()).getByText("Good"));
    expect(await screen.findByText("You reviewed 2 cards")).toBeTruthy();
    expect(sent[1]!.reviewId).not.toBe(sent[0]!.reviewId);
    expect(sent[1]!.sessionId).toBe(sent[0]!.sessionId);
  });

  test("an unsaved rating is sent when the connection returns", async () => {
    cards = [card("a", -1)];
    override["/api/study/review"] = noConnection;
    open();
    fireEvent.click(within(await reveal()).getByText("Good"));
    expect((await screen.findByRole("alert")).textContent).toContain(english.saving.unsavedOffline);

    override = {};
    fireEvent(window, new Event("online"));
    expect(await screen.findByText(english.complete.heading)).toBeTruthy();
    expect(sent).toMatchObject([{ rating: 3 }]);
  });

  test("a card rated on another device meanwhile is passed over and not counted", async () => {
    cards = [card("a", -2), card("b", -1)];
    override["/api/study/review"] = () => json({ code: "REVIEW_CONFLICT" }, 409);
    open();
    fireEvent.click(within(await reveal()).getByText("Good"));
    expect(await screen.findByText(english.saving.elsewhere)).toBeTruthy();
    override = {};
    fireEvent.click(within(await reveal()).getByText("Good"));
    expect(await screen.findByText("You reviewed 1 card")).toBeTruthy();
  });
});
