import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { StrictMode, useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import type { PublicProfile } from "@versado/auth";
import i18n from "@/i18n";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { OriPerch, OriProvider, useOri } from ".";
import type { Outcome } from "./machine";

const real = { fetch: globalThis.fetch, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };
/** What the server holds, by account. */
let server: Record<string, { oriCompanion?: string }>;
let reads: number;
let answer: () => Promise<void>;
/** Ori's own timers still running, by length. */
let timers: Map<unknown, number>;
let userId: string;

beforeEach(async () => {
  await i18n.changeLanguage("en");
  localStorage.clear();
  server = { ana: {}, bo: { oriCompanion: "hidden" } };
  userId = "ana";
  reads = 0;
  answer = async () => {};
  globalThis.fetch = (async () => {
    reads++;
    const mine = server[userId];
    await answer();
    return new Response(JSON.stringify(mine));
  }) as unknown as typeof fetch;
  timers = new Map();
  globalThis.setTimeout = ((run: () => void, ms?: number) => {
    const id = real.setTimeout(() => (timers.delete(id), run()), ms);
    if (ms === 1600 || ms === 8000) timers.set(id, ms);
    return id;
  }) as never;
  globalThis.clearTimeout = ((id: never) => (timers.delete(id), real.clearTimeout(id))) as never;
});
afterEach(() => {
  cleanup();
  Object.assign(globalThis, real);
});
afterAll(() => localStorage.clear());

let setOutcome: (outcome: Outcome | null) => void;
let choose: NonNullable<ReturnType<typeof useOri>>["setMode"];

function Lesson() {
  const [outcome, set] = useState<Outcome | null>(null);
  setOutcome = set;
  return <OriPerch thinking={!outcome} outcome={outcome} answer="Read the board" />;
}
function Root() {
  choose = useOri()!.setMode;
  return <Outlet />;
}
const routes = [
  {
    element: <OriProvider><Root /></OriProvider>,
    children: [
      { path: "/", element: <OriPerch answer="Pick a lesson" /> },
      { path: "/guide", element: <OriPerch pose="wave" /> },
      { path: "/lesson", element: <Lesson /> },
      { path: "/profile", element: <p>Profile</p> },
    ],
  },
];

const app = (router: ReturnType<typeof createMemoryRouter>) => (
  <StrictMode>
    <AuthContext.Provider value={{ user: { id: userId } as PublicProfile } as AuthContextValue}>
      <RouterProvider router={router} />
    </AuthContext.Provider>
  </StrictMode>
);
function open(path = "/") {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  return { router, ...render(app(router)) };
}
const birds = () => [...document.querySelectorAll("svg.ori")].map((el) => el.getAttribute("data-mood"));
const ori = () => screen.findByRole("button", { name: "Ask Ori what to do here" });
const said = () => screen.queryByRole("status")?.textContent;

describe("one Ori across screens, in Strict Mode", () => {
  it("stands on the open screen's perch, and nowhere on a screen without one", async () => {
    const { router } = open();
    await ori();
    for (const [path, mood] of [["/guide", "wave"], ["/lesson", "think"], ["/", "ready"]] as const) {
      await act(() => router.navigate(path));
      expect(birds()).toEqual([mood]);
    }
    await act(() => router.navigate("/profile"));
    expect(birds()).toEqual([]);
    expect(reads).toBeLessThanOrEqual(2); // Strict Mode asks twice; moving between screens never asks again.
  });

  it("an answer replaces a reaction, and leaves with the screen", async () => {
    const { router } = open("/lesson");
    await ori();
    act(() => setOutcome("correct"));
    expect(birds()).toEqual(["cheer"]);
    expect([...timers.values()]).toEqual([1600]);
    await userEvent.click(await ori());
    expect(said()).toBe("Read the board");
    expect([...timers.values()]).toEqual([8000]);
    await act(() => router.navigate("/"));
    expect(said()).toBe("");
    expect(birds()).toEqual(["ready"]);
    expect(timers.size).toBe(0);
  });

  it("rapid navigation leaves one Ori and no timer behind", async () => {
    const { router } = open();
    await ori();
    for (let i = 0; i < 10; i++) {
      await act(() => router.navigate("/lesson"));
      act(() => setOutcome("miss"));
      expect(timers.size).toBe(1);
      await act(() => router.navigate("/"));
      fireEvent.click(await ori());
    }
    expect(birds()).toHaveLength(1);
    expect(timers.size).toBe(1);
  });

  it("works from the keyboard, and is off while the learner thinks", async () => {
    open("/lesson");
    const button = (await ori()) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    act(() => setOutcome("miss"));
    await userEvent.tab();
    expect(document.activeElement === button).toBe(true);
    await userEvent.keyboard("{Enter}");
    expect(said()).toBe("Read the board");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    await userEvent.keyboard(" ");
    expect(said()).toBe("");
  });
});

describe("the learner's choice", () => {
  it("hidden: no Ori and no room kept for him; hints only: still until asked", async () => {
    const { container } = open("/lesson");
    await ori();
    act(() => choose("hidden"));
    expect(birds()).toEqual([]);
    expect(container.innerHTML).toBe("");
    act(() => choose("hints"));
    act(() => setOutcome("correct"));
    expect(birds()).toEqual(["ready"]);
    await userEvent.click(await ori());
    expect(birds()).toEqual(["hint"]);
  });

  it("belongs to the account", async () => {
    const { router, rerender } = open();
    await ori();
    userId = "bo";
    rerender(app(router));
    await waitFor(() => expect(birds()).toEqual([]));
    await waitFor(() => expect(localStorage.getItem("versado:ori:bo")).toBe("hidden"));
    userId = "ana";
    rerender(app(router));
    await ori();
    expect(localStorage.getItem("versado:ori:ana")).toBe("full");
  });

  it("is known at once on the next start, and corrected by the server", async () => {
    localStorage.setItem("versado:ori:ana", "hidden");
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    answer = () => held;
    open();
    await act(async () => {});
    expect(birds()).toEqual([]);
    server.ana = { oriCompanion: "hints" };
    await act(async () => release());
    await ori(); // Hidden here, but another device changed it.
  });

  it("is not undone by a slower answer about the old one", async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    answer = () => held;
    open();
    act(() => choose("hidden"));
    await act(async () => release());
    await act(async () => {});
    expect(birds()).toEqual([]);
    expect(localStorage.getItem("versado:ori:ana")).toBe("hidden");
  });

  it("falls back to what the device knows, or full, when it cannot be read", async () => {
    answer = () => Promise.reject(new Error("offline"));
    localStorage.setItem("versado:ori:ana", "hidden");
    open();
    await act(async () => {});
    expect(birds()).toEqual([]);
    cleanup();
    localStorage.clear();
    open();
    await ori();
  });
});
