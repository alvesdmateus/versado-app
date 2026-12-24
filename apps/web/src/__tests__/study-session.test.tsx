/** The flashcard study screen against a small fake of the study API. */
import { afterAll, afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RouterProvider } from "react-router";
import type { PublicProfile } from "@versado/auth";
import { scheduleReview, type ReviewRating } from "@versado/algorithms";
import i18n from "@/i18n";
import english from "@/i18n/locales/en/study.json";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import * as feedback from "@/lib/feedback";
import type { DueCard } from "@/lib/study-api";
import { StudySessionPage } from "@/pages/StudySessionPage";
import { closeTab, openTab } from "./browser-history";
import { readFirst, restoreClock, usePressClock } from "./press-clock";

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
/** The other decks, as the dashboard counts them. */
let decks: Array<{ id: string; name: string; cardCount: number; dueCount: number }>;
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
  if (path === "/api/dashboard") return json({ decks });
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
  usePressClock();
  await i18n.changeLanguage("en");
  localStorage.setItem("versado:study-onboard-seen", "true");
  sent = [];
  decks = [];
  override = {};
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    return override[path] ? override[path](init?.body as string) : answer(path, init?.body as string | undefined);
  }) as typeof fetch;
});

afterEach(() => {
  cleanup();
  closeTab();
  restoreClock();
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

function open(path = "/study/d1") {
  const auth = { user: { id: "u1", tier: "free" } as PublicProfile, isAuthenticated: true } as AuthContextValue;
  closeTab();
  const router = openTab(
    [
      { path: "/study/:deckId", element: <StudySessionPage /> },
      { path: "*", element: <p>elsewhere</p> },
    ],
    path
  );
  render(
    <AuthContext.Provider value={auth}>
      <RouterProvider router={router} />
    </AuthContext.Provider>
  );
  return router;
}

async function reveal() {
  const show = await screen.findByRole("button", { name: english.card.showAnswer });
  readFirst();
  fireEvent.click(show);
  const group = await screen.findByRole("group");
  readFirst();
  return group;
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

  test("once this deck is done, the summary leads to the next one that is due", async () => {
    cards = [card("a", -1)];
    decks = [
      { id: "d1", name: "This", cardCount: 1, dueCount: 1 },
      { id: "d2", name: "Rivers", cardCount: 9, dueCount: 2 },
      { id: "d3", name: "Bones", cardCount: 9, dueCount: 5 },
    ];
    const router = open();
    fireEvent.click(within(await reveal()).getByText("Good"));
    const next = await screen.findByText("Study Bones next");
    readFirst();
    fireEvent.click(next);
    expect(router.state.location.pathname).toBe("/study/d3");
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

describe("Back after a session", () => {
  const back = () => act(async () => window.history.back());

  for (const [from, after] of [
    ["/flashcards", "/decks"],
    ["/decks/d1", "/decks/d1"],
  ] as const) {
    test(`closed, when it was opened from ${from}: never the session again`, async () => {
      cards = [card("a", -1)];
      const router = open("/decks");
      await act(() => router.navigate(from));
      await act(() => router.navigate("/study/d1"));
      fireEvent.click(await screen.findByRole("button", { name: english.session.closeSession }));
      await waitFor(() => expect(router.state.location.pathname).toBe("/flashcards"));
      await back();
      expect(router.state.location.pathname).toBe(after);
    });
  }

  test("finished, then back to the deck it came from: the page before the deck", async () => {
    cards = [card("a", -1)];
    const router = open("/decks");
    await act(() => router.navigate("/decks/d1"));
    await act(() => router.navigate("/study/d1"));
    fireEvent.click(within(await reveal()).getByText("Good"));
    const leave = await screen.findByText(english.complete.backToDeck);
    readFirst();
    fireEvent.click(leave);
    await waitFor(() => expect(router.state.location.pathname).toBe("/decks/d1"));
    await back();
    expect(router.state.location.pathname).toBe("/decks");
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

describe("card controls", () => {
  const question = () => screen.getByText("a?").closest("section")!;
  const solution = () => screen.getByText("a!").closest("section")!;
  const isOpen = () => screen.queryByRole("group") !== null;

  /** The card has the focus, so the page is ready for keys as well. */
  const ready = (text: string) => waitFor(() => expect(document.activeElement?.textContent).toBe(text));

  function swipe(dx: number, dy: number) {
    const face = solution();
    fireEvent.pointerDown(face, { clientX: 200, clientY: 300, pointerId: 1 });
    fireEvent.pointerMove(face, { clientX: 200 + dx / 2, clientY: 300 + dy / 2, pointerId: 1 });
    fireEvent.pointerMove(face, { clientX: 200 + dx, clientY: 300 + dy, pointerId: 1 });
    fireEvent.pointerUp(face, { clientX: 200 + dx, clientY: 300 + dy, pointerId: 1 });
    fireEvent.click(face); // browsers send one after a short drag
  }

  function preferReducedMotion() {
    const real = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("reduce"),
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
    return () => {
      window.matchMedia = real;
    };
  }

  test("turning the phone decides again whether the answer scrolls under the finger", async () => {
    const real = globalThis.ResizeObserver;
    const seen: Array<() => void> = [];
    globalThis.ResizeObserver = class {
      constructor(changed: () => void) {
        seen.push(changed);
      }
      observe() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    try {
      cards = [card("a", -1)];
      open();
      const answer = await screen.findByText("a!");
      expect(answer.style.touchAction).toBe("none");
      const turn = (room: number) => {
        Object.defineProperty(answer, "scrollHeight", { configurable: true, value: 300 });
        Object.defineProperty(answer, "clientHeight", { configurable: true, value: room });
        act(() => seen.forEach((changed) => changed()));
      };
      turn(200);
      expect(answer.style.touchAction).toBe("pan-y");
      turn(300);
      expect(answer.style.touchAction).toBe("none");
    } finally {
      globalThis.ResizeObserver = real;
    }
  });

  test("only the side facing the learner can be read, and it has the focus", async () => {
    cards = [card("a", -1)];
    open();
    await ready("a?");
    expect(solution().getAttribute("aria-hidden")).toBe("true");
    expect(solution().hasAttribute("inert")).toBe(true);
    expect(question().hasAttribute("aria-hidden")).toBe(false);
    await ready("a?");

    await reveal();
    expect(question().getAttribute("aria-hidden")).toBe("true");
    expect(question().hasAttribute("inert")).toBe(true);
    expect(solution().hasAttribute("aria-hidden")).toBe(false);
    await ready("a!");
  });

  test("Space and Enter turn the card, unless a control has the focus", async () => {
    cards = [card("a", -1)];
    open();
    await ready("a?");
    for (const key of [" ", "Enter"]) {
      fireEvent.keyDown(screen.getByRole("button", { name: english.session.closeSession }), { key });
      fireEvent.keyDown(screen.getByRole("button", { name: english.card.showAnswer }), { key });
      expect(isOpen()).toBe(false);
    }
    fireEvent.keyDown(document.activeElement!, { key: " ", repeat: true });
    fireEvent.keyDown(document.activeElement!, { key: "Enter", ctrlKey: true });
    expect(isOpen()).toBe(false);

    fireEvent.keyDown(document.activeElement!, { key: " " });
    expect(isOpen()).toBe(true);
    fireEvent.keyDown(screen.getByRole("button", { name: /^Good/ }), { key: " " });
    expect(isOpen()).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: "Enter" });
    expect(isOpen()).toBe(false);
  });

  test("the keys do nothing behind the first-time introduction", async () => {
    localStorage.removeItem("versado:study-onboard-seen");
    cards = [card("a", -1)];
    open();
    fireEvent.keyDown(await screen.findByText(english.onboard.tapToFlip), { key: " " });
    expect(screen.queryByText("a?")).toBeNull();
    fireEvent.click(screen.getByText(english.onboard.skip));
    await ready("a?");
    expect(isOpen()).toBe(false);
  });

  test("a second tap right after the turn does not rate the card", async () => {
    cards = [card("a", -1)];
    open();
    const show = await screen.findByRole("button", { name: english.card.showAnswer });
    readFirst();
    fireEvent.click(show);
    fireEvent.click(screen.getByRole("button", { name: /^Good/ }));
    await Bun.sleep(50);
    expect(sent).toEqual([]);
  });

  test("a second tap on a rating does not show the next card's answer", async () => {
    cards = [card("a", -2), card("b", -1)];
    open();
    fireEvent.click(within(await reveal()).getByText("Good"));
    await screen.findByText("b?");
    const show = screen.getByRole("button", { name: english.card.showAnswer });
    fireEvent.click(show);
    expect(isOpen()).toBe(false);
    readFirst();
    fireEvent.click(show);
    expect(isOpen()).toBe(true);
    expect(sent).toHaveLength(1);
  });

  test("a second tap on the last rating does not leave the summary", async () => {
    cards = [card("a", -1)];
    const router = open();
    fireEvent.click(within(await reveal()).getByText("Good"));
    const back = await screen.findByText(english.complete.backToDeck);
    fireEvent.click(back);
    expect(router.state.location.pathname).toBe("/study/d1");
    readFirst();
    fireEvent.click(back);
    expect(router.state.location.pathname).toBe("/decks/d1");
  });

  for (const [name, dx, dy, sound, review] of [
    ["left is Hard", -120, 0, "swipeLeft", { rating: 2, forceMaster: false }],
    ["right is Easy", 120, 0, "swipeRight", { rating: 4, forceMaster: false }],
    ["up is Mastered", 0, -120, "swipeUp", { rating: 4, forceMaster: true }],
  ] as const) {
    test(`a swipe ${name}: one rating, one vibration, one sound`, async () => {
      cards = [card("a", -1), card("b", -0.5)];
      open();
      await reveal();
      const sounds = spyOn(feedback, "playSound");
      const vibrations = spyOn(feedback, "haptic");
      try {
        swipe(dx, dy);
        await screen.findByText("2 / 2");
        expect(sounds.mock.calls).toEqual([[sound]]);
        expect(vibrations).toHaveBeenCalledTimes(1);
      } finally {
        sounds.mockRestore();
        vibrations.mockRestore();
      }
      expect(sent).toMatchObject([{ progressId: "p-a", ...review }]);
      expect(isOpen()).toBe(false);
    });
  }

  test("a drag that is too short, or that the system interrupts, rates nothing and turns nothing", async () => {
    cards = [card("a", -1)];
    open();
    await reveal();
    const face = solution();
    fireEvent.pointerDown(face, { clientX: 200, clientY: 300, pointerId: 1 });
    await Bun.sleep(150); // slow, so it is not a flick
    fireEvent.pointerMove(face, { clientX: 240, clientY: 300, pointerId: 1 });
    expect(screen.getByText("Easy · 15 days")).toBeTruthy();
    fireEvent.pointerUp(face, { clientX: 240, clientY: 300, pointerId: 1 });
    fireEvent.click(face);

    fireEvent.pointerDown(face, { clientX: 200, clientY: 300, pointerId: 1 });
    fireEvent.pointerMove(face, { clientX: 330, clientY: 300, pointerId: 1 });
    fireEvent.pointerCancel(face, { pointerId: 1 });
    await Bun.sleep(50);
    expect(sent).toEqual([]);
    expect(isOpen()).toBe(true);
    expect(screen.queryByText("Easy · 15 days")).toBeNull();
  });

  test("a swiped card comes back when its rating is not saved", async () => {
    cards = [card("a", -1)];
    override["/api/study/review"] = () => json({ error: "Internal server error" }, 500);
    open();
    await reveal();
    swipe(120, 0);
    const outer = solution().closest(".flip-card")!;
    expect(outer.className).toContain("swipe-exit-right");
    await screen.findByRole("alert");
    expect(outer.className).not.toContain("swipe-exit");
  });

  test("with reduced motion a swiped card does not fly away", async () => {
    const restore = preferReducedMotion();
    try {
      cards = [card("a", -1), card("b", -0.5)];
      open();
      await reveal();
      swipe(120, 0);
      expect(solution().closest(".flip-card")!.className).not.toContain("swipe-exit");
      expect(await screen.findByText("b?")).toBeTruthy();
    } finally {
      restore();
    }
  });

  test("practice has no swipe for mastered", async () => {
    cards = [card("a", 3)];
    open("/study/d1?mode=practice");
    await reveal();
    swipe(0, -120);
    await Bun.sleep(50);
    expect(sent).toEqual([]);
    swipe(-120, 0);
    await screen.findByText(english.complete.practiceHeading);
    expect(sent).toMatchObject([{ rating: 1, practice: true }]);
  });
});
