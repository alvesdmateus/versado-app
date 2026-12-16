/** What happens to text typed in the deck and card dialogs when it cannot be saved, or is left unsaved. */
import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import i18n from "@/i18n";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { ErrorNotificationProvider } from "@/contexts/ErrorNotificationContext";
import { ToastProvider } from "@/contexts/ToastContext";
import type { DeckResponse } from "@/lib/deck-api";
import { DeckDetailPage } from "@/pages/DeckDetailPage";
import { CreateDeckModal } from "./CreateDeckModal";
import { EditDeckModal } from "./EditDeckModal";

const text = (key: string, options?: Record<string, unknown>) => String(i18n.t(key, { ns: "decks", ...options }));

const deck = {
  id: "d1", name: "Spanish", description: "Verbs", coverImageUrl: null, tags: [], visibility: "private",
  stats: { totalCards: 0, newCards: 0, learningCards: 0, reviewCards: 0, masteredCards: 0 },
  createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
} as unknown as DeckResponse;
const card = { id: "c0", deckId: "d1", front: "hola", back: "hello", tags: [], difficulty: "medium", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" };

const realFetch = globalThis.fetch;
/** How the server answers writes. */
let answer: "ok" | "fail" | "CARD_LIMIT_REACHED" | "DECK_LIMIT_REACHED";
let saved: Array<{ front: string; back: string }>;

beforeEach(async () => {
  await i18n.changeLanguage("en");
  answer = "ok";
  saved = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (init?.method === "POST" || init?.method === "PATCH") {
      if (answer === "fail") return json({}, 500);
      if (answer !== "ok") return json({ code: answer }, 403);
      const body = JSON.parse(String(init.body));
      if (!body.cards) return json({ ...deck, ...body });
      saved.push(...body.cards);
      return json(body.cards.map((c: object, i: number) => ({ ...card, ...c, id: `new-${saved.length}-${i}` })));
    }
    if (path.endsWith("/cards") || path.includes("flashcards")) return json([card]);
    if (path.includes("/billing/")) return json({ prices: [] });
    return json(deck);
  }) as typeof fetch;
});
afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

const auth = { user: { id: "u1", tier: "free" } } as unknown as AuthContextValue;

function show(element: React.ReactElement, path = "/decks/:deckId", at = "/decks/d1") {
  const router = createMemoryRouter(
    [{ path: "/decks", element: <p>All decks</p> }, { path: "/billing", element: <p>Plans</p> }, { path, element }],
    { initialEntries: ["/decks", at] }
  );
  render(
    <AuthContext.Provider value={auth}>
      <ToastProvider>
        <ErrorNotificationProvider>
          <RouterProvider router={router} />
        </ErrorNotificationProvider>
      </ToastProvider>
    </AuthContext.Provider>
  );
  return router;
}

// hidden: skips a visibility check that takes most of the time in happy-dom.
const button = (key: string) => screen.getByRole("button", { name: text(key), hidden: true });
const click = (key: string) => userEvent.click(button(key));
const fields = () => [...document.querySelectorAll("textarea")];
/** In one change: typing letter by letter makes these tests several times slower. */
const write = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const typed = () => fields().map((f) => f.value);
const asks = () => screen.queryByText(text("draft.title"));
const escape = () => fireEvent.keyDown(document.activeElement ?? document, { key: "Escape" });
const submit = () => userEvent.click(document.querySelector('form button[type="submit"]')!);

/** Whether the browser would ask before leaving the app (a reload, or Stripe's payment page). */
const reload = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe("add cards", () => {
  async function openWith(...sides: string[]) {
    const router = show(<DeckDetailPage />);
    await waitFor(() => button("flashcards:deck.add"));
    await click("flashcards:deck.add");
    await userEvent.click(screen.getByRole("menuitem", { name: text("flashcards:deck.write"), hidden: true }));
    for (let i = 2; i < sides.length; i += 2) await click("addCardModal.addAnother");
    for (const [i, side] of sides.entries()) if (side) write(fields()[i]!, side);
    return router;
  }

  test("a mixed batch saves the finished cards and keeps the unfinished ones, marked", async () => {
    await openWith("uno", "one", "dos", "", "", "", "", "four");
    await submit();
    await waitFor(() => expect(saved).toEqual([{ front: "uno", back: "one" }]));
    await waitFor(() => expect(typed()).toEqual(["dos", "", "", "four"]));
    expect(fields().map((f) => f.getAttribute("aria-invalid"))).toEqual([null, "true", "true", null]);
    expect(screen.getByText(text("addCardModal.backMissing"))).toBeTruthy();
    expect(screen.getByText(text("addCardModal.frontMissing"))).toBeTruthy();
    expect(document.activeElement).toBe(fields()[1]!);
  });

  test("finishing the kept cards clears the marks, saves only them and closes the dialog", async () => {
    await openWith("uno", "one", "dos", "", "", "four");
    await submit();
    await waitFor(() => expect(typed()).toEqual(["dos", "", "", "four"]));
    write(fields()[1]!, "two");
    write(fields()[2]!, "cuatro");
    expect(fields().some((f) => f.hasAttribute("aria-invalid"))).toBe(false);
    await submit();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(saved.map((c) => c.front)).toEqual(["uno", "dos", "cuatro"]);
  });

  test("with no finished card, nothing is sent and the empty side is marked", async () => {
    await openWith("uno", "");
    await submit();
    expect(saved).toEqual([]);
    expect(typed()).toEqual(["uno", ""]);
    expect(fields()[1]!.getAttribute("aria-invalid")).toBe("true");
  });

  test("rows discarded while a save is running do not come back", async () => {
    let release!: () => void;
    await openWith("uno", "one", "dos", "");
    const respond = globalThis.fetch;
    globalThis.fetch = (async (...args: Parameters<typeof fetch>) => {
      await new Promise<void>((r) => (release = r));
      return respond(...args);
    }) as typeof fetch;
    await submit();
    escape();
    await click("draft.discard");
    release();
    await waitFor(() => expect(saved).toHaveLength(1));
    await click("flashcards:deck.add");
    await userEvent.click(screen.getByRole("menuitem", { name: text("flashcards:deck.write"), hidden: true }));
    expect(typed()).toEqual(["", ""]);
  });

  test("a failed save keeps every row, and trying again saves them", async () => {
    answer = "fail";
    await openWith("uno", "one", "dos", "");
    await submit();
    await waitFor(() => expect(screen.getByText(text("addCardModal.failed"))).toBeTruthy());
    expect(typed()).toEqual(["uno", "one", "dos", ""]);
    answer = "ok";
    await submit();
    await waitFor(() => expect(saved).toHaveLength(1));
    await waitFor(() => expect(typed()).toEqual(["dos", ""]));
  });

  test("a reached limit keeps every row for after the offer, and leaving to pay asks first", async () => {
    answer = "CARD_LIMIT_REACHED";
    const router = await openWith("uno", "one", "dos", "");
    await submit();
    await waitFor(() => expect(screen.getByText("Maybe Later")).toBeTruthy());
    expect(screen.getAllByRole("dialog")).toHaveLength(1); // one dialog at a time
    await userEvent.click(screen.getByText("Maybe Later"));
    await userEvent.click(screen.getByText("Continue without Fluent")); // asked once, then straight back
    expect(typed()).toEqual(["uno", "one", "dos", ""]);
    expect(screen.getByText(text("addCardModal.limitReached"))).toBeTruthy();

    await submit();
    await waitFor(() => expect(screen.getByText("Maybe Later")).toBeTruthy());
    expect(reload()).toBe(true);
    expect(router.state.location.pathname).toBe("/decks/d1");
    await userEvent.click(screen.getByText("Maybe Later"));
    expect(typed()).toEqual(["uno", "one", "dos", ""]);
  });

  test("closing with text asks first; without text it just closes", async () => {
    await openWith("uno", "");
    escape();
    expect(asks()).toBeTruthy();
    await click("draft.keep");
    expect(typed()).toEqual(["uno", ""]);
    escape();
    await click("draft.discard");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button("flashcards:deck.add"));

    await click("flashcards:deck.add");
    await userEvent.click(screen.getByRole("menuitem", { name: text("flashcards:deck.write"), hidden: true }));
    expect(typed()).toEqual(["", ""]);
    escape();
    expect(asks()).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("going back with text asks first", async () => {
    const router = await openWith("uno", "");
    await act(() => router.navigate(-1));
    expect(asks()).toBeTruthy();
    await click("draft.keep");
    expect(router.state.location.pathname).toBe("/decks/d1");
    expect(typed()).toEqual(["uno", ""]);

    await act(() => router.navigate(-1));
    await click("draft.discard");
    await waitFor(() => expect(screen.getByText("All decks")).toBeTruthy());
  });

  test("reloading with text triggers the browser's own question", async () => {
    await openWith("", "");
    expect(reload()).toBe(false);
    write(fields()[0]!, "uno");
    expect(reload()).toBe(true);
  });
});

describe("edit a card", () => {
  test("a failed save keeps the edit and closing asks", async () => {
    answer = "fail";
    show(<DeckDetailPage />);
    await waitFor(() => screen.getByText("hola"));
    await userEvent.click(screen.getByText("hola"));
    await waitFor(() => expect(typed()).toEqual(["hola", "hello"]));
    write(fields()[1]!, "hello!");
    await submit();
    await waitFor(() => expect(screen.getByText(text("editCardModal.failed"))).toBeTruthy());
    expect(typed()).toEqual(["hola", "hello!"]);
    escape();
    expect(asks()).toBeTruthy();
  });
});

describe("create a deck", () => {
  function Page() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>New</button>
        <CreateDeckModal isOpen={open} onClose={() => setOpen(false)} onCreated={() => setOpen(false)} />
      </>
    );
  }
  const name = () => screen.getByRole("textbox", { name: text("createModal.nameLabel") }) as HTMLInputElement;

  test("a failed save and a reached limit keep the text", async () => {
    show(<Page />);
    await userEvent.click(screen.getByText("New"));
    write(name(), "French");
    answer = "fail";
    await submit();
    await waitFor(() => expect(screen.getByText(text("createModal.failed"))).toBeTruthy());
    expect(name().value).toBe("French");

    answer = "DECK_LIMIT_REACHED";
    await submit();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await userEvent.click(screen.getByText("New"));
    expect(name().value).toBe("French");
    expect(screen.getByText(text("createModal.limitReached"))).toBeTruthy();
    escape();
    expect(asks()).toBeTruthy();
  });
});

describe("edit a deck", () => {
  test("a deck that refreshes meanwhile does not overwrite the edit; an unchanged form closes at once", async () => {
    let refresh!: () => void;
    function Page() {
      const [open, setOpen] = useState(true);
      const [current, setCurrent] = useState(deck);
      refresh = () => setCurrent({ ...deck, visibility: "marketplace" });
      return <EditDeckModal isOpen={open} onClose={() => setOpen(false)} deck={current} onUpdated={() => {}} />;
    }
    show(<Page />);
    const name = () => screen.getByRole("textbox", { name: text("editModal.nameLabel") }) as HTMLInputElement;
    write(name(), "Spanish verbs");
    act(refresh);
    expect(name().value).toBe("Spanish verbs");
    escape();
    expect(asks()).toBeTruthy();
    await click("draft.keep");

    fireEvent.change(name(), { target: { value: "Spanish" } });
    escape();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
