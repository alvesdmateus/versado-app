import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { StrictMode, useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import type { PublicProfile } from "@versado/auth";
import i18n from "@/i18n";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { cue, muteCues, setCuesEnabled, useLessonFeedback } from "@/components/learning/feedback";
import { cuesEnabled } from "@/components/learning/feedback/cues";
import { finishSounds, live, plugIn, sfxFile, sounds, unplug } from "@/components/learning/feedback/feedback-probe";
import { OriPerch, OriProvider, useOri } from ".";
import type { Outcome } from "./machine";

const real = { fetch: globalThis.fetch, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };
/** What the server holds, by account. */
let server: Record<string, { oriCompanion?: string; soundFeedback?: boolean }>;
let reads: number;
let answer: () => Promise<void>;
/** Ori's own timers still running, by length. */
let timers: Map<unknown, number>;
let userId: string | null;

beforeEach(async () => {
  await i18n.changeLanguage("en");
  plugIn();
  setCuesEnabled(false);
  localStorage.clear();
  server = { ana: {}, bo: { oriCompanion: "hidden" } };
  userId = "ana";
  reads = 0;
  answer = async () => {};
  globalThis.fetch = (async () => {
    reads++;
    const mine = server[userId!];
    await answer();
    return new Response(JSON.stringify(mine));
  }) as unknown as typeof fetch;
  timers = new Map();
  globalThis.setTimeout = ((run: () => void, ms?: number) => {
    const id = real.setTimeout(() => (timers.delete(id), run()), ms);
    if (ms === 700 || ms === 1600 || ms === 8000) timers.set(id, ms);
    return id;
  }) as never;
  globalThis.clearTimeout = ((id: never) => (timers.delete(id), real.clearTimeout(id))) as never;
});
afterEach(() => {
  cleanup();
  setCuesEnabled(false);
  unplug();
  Object.assign(globalThis, real);
});
afterAll(() => localStorage.clear());

let setOutcome: (outcome: Outcome | null) => void;
let choose: NonNullable<ReturnType<typeof useOri>>["setMode"];
let speak: NonNullable<ReturnType<typeof useOri>>["speak"];

function Lesson() {
  const [outcome, set] = useState<Outcome | null>(null);
  setOutcome = set;
  return <OriPerch thinking={!outcome} outcome={outcome} answer="Read the board" />;
}
let setExploring: (on: boolean) => void;
function Opening() {
  const [exploring, set] = useState(false);
  setExploring = set;
  return <OriPerch thinking={!exploring} answer="Try it" />;
}
let hop: (peg: number) => void;
/** The guide's board: he gets a new perch on every peg, which plays his hop from the start. */
function Pegs() {
  const [peg, set] = useState(1);
  hop = (n) => {
    speak("travel");
    set(n);
  };
  return <OriPerch key={peg} pose={peg === 1 ? "idle" : "travel"} />;
}
function Sample() {
  const { soundOn, toggleSound } = useLessonFeedback({ account: false });
  return <button aria-pressed={soundOn} onClick={toggleSound}>Sound</button>;
}
function Root() {
  ({ setMode: choose, speak } = useOri()!);
  return <Outlet />;
}
const routes = [
  {
    element: <OriProvider><Root /></OriProvider>,
    children: [
      { path: "/", element: <OriPerch answer="Pick a lesson" /> },
      { path: "/guide", element: <OriPerch pose="wave" /> },
      { path: "/pegs", element: <Pegs /> },
      { path: "/sample", element: <Sample /> },
      { path: "/lesson", element: <Lesson /> },
      { path: "/opening", element: <Opening /> },
      { path: "/profile", element: <p>Profile</p> },
    ],
  },
];

const app = (router: ReturnType<typeof createMemoryRouter>) => (
  <StrictMode>
    <AuthContext.Provider value={{ user: userId ? ({ id: userId } as PublicProfile) : null } as AuthContextValue}>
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
    for (const [path, mood] of [["/guide", "wave"], ["/lesson", "thinking"], ["/", "idle"]] as const) {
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
    expect(birds()).toEqual(["discovery"]);
    expect([...timers.values()]).toEqual([1600]);
    await userEvent.click(await ori());
    expect(said()).toBe("Read the board");
    expect([...timers.values()]).toEqual([8000]);
    await act(() => router.navigate("/"));
    expect(said()).toBe("");
    expect(birds()).toEqual(["idle"]);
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
    expect(birds()).toEqual(["folding"]);
  });
});

describe("his voice", () => {
  /** Strict Mode runs an effect twice, so what counts is what sounds at the end of it. */
  const sounding = () => live.size;

  it("answers a tap with a chirp, folds away with a rustle, and is silent when the answer runs out", async () => {
    open();
    const button = await ori();
    expect(sounds).toEqual([]);
    fireEvent.click(button);
    expect(sounding()).toBe(2);
    expect(new Set(sounds)).toEqual(new Set(["tone"]));
    fireEvent.click(button);
    expect(birds()).toEqual(["folding"]);
    expect(sounding()).toBe(1);
    expect(sounds.at(-1)).toBe("noise");
    await waitFor(() => expect(birds()).toEqual(["idle"]));
    expect(sounding()).toBe(0);
  });

  it("leaves every verdict to the lesson, in sight and without a sound of his own", async () => {
    open("/lesson");
    await ori();
    for (const [outcome, mood] of [["miss", "encouragement"], ["correct", "discovery"], ["done", "celebration"]] as const) {
      act(() => setOutcome(outcome));
      expect(birds()).toEqual([mood]);
    }
    expect(sounds).toEqual([]);
  });

  it("chirps when the board becomes the learner's, and stops as they start to predict", async () => {
    open("/opening");
    await ori();
    act(() => setExploring(true));
    expect(birds()).toEqual(["curious"]);
    expect(sounding()).toBe(2);
    act(() => setExploring(false));
    expect(birds()).toEqual(["thinking"]);
    expect(sounding()).toBe(0);
  });

  it("rapid taps never sound together", async () => {
    open();
    const button = await ori();
    for (let i = 0; i < 12; i++) {
      fireEvent.click(button);
      expect(sounding()).toBeLessThanOrEqual(2);
    }
  });

  it("ends with the screen, with sound off and with the companion hidden", async () => {
    const { router } = open();
    const ends: (() => unknown)[] = [() => router.navigate("/profile"), () => muteCues(), () => choose("hidden")];
    for (const end of ends) {
      await act(() => router.navigate("/"));
      act(() => choose("full"));
      setCuesEnabled(true);
      fireEvent.click(await ori());
      expect(sounding()).toBe(2);
      await act(async () => void (await end()));
      expect(sounding()).toBe(0);
      await act(() => router.navigate("/profile"));
    }
  });

  it("a muted learner hears nothing and still sees every gesture", async () => {
    server.ana = { soundFeedback: false };
    open();
    fireEvent.click(await ori());
    expect(birds()).toEqual(["pointing"]);
    expect(said()).toBe("Pick a lesson");
    expect(sounds).toEqual([]);
  });

  it("works the same on a device without audio", async () => {
    unplug();
    open();
    fireEvent.click(await ori());
    expect(birds()).toEqual(["pointing"]);
    expect(said()).toBe("Pick a lesson");
  });

  it("speaks for the guide only while he is drawn there", async () => {
    const { router } = open("/guide");
    await waitFor(() => expect(birds()).toEqual(["wave"]));
    expect(sounds).toEqual([]);
    expect(speak("travel")).toBe(true);
    expect(sounding()).toBe(1);
    await act(() => router.navigate("/profile"));
    expect(sounding()).toBe(0);
    expect(speak("travel")).toBe(false);
    await act(() => router.navigate("/guide"));
    act(() => choose("hidden"));
    expect(speak("travel")).toBe(false);
    expect(sounds).toHaveLength(1);
  });

  it("keeps his wings sounding from one peg to the next, and stops them with the guide", async () => {
    const { router } = open("/pegs");
    await waitFor(() => expect(birds()).toEqual(["idle"]));
    await act(async () => hop(2));
    expect(birds()).toEqual(["travel"]);
    expect(sounding()).toBe(1);
    await act(() => router.navigate("/profile"));
    expect(sounding()).toBe(0);
  });

  it("leaves the sample lesson's own switch alone when the account arrives late", async () => {
    const asked = globalThis.fetch;
    globalThis.fetch = (async (url: string) => sfxFile(url) ?? asked(url)) as unknown as typeof fetch;
    userId = null;
    const { router, rerender } = open("/sample");
    userId = "ana";
    rerender(app(router));
    await waitFor(() => expect(localStorage.getItem("versado:ori:ana")).toBe("full"));
    expect(screen.getByRole("button", { name: "Sound" }).getAttribute("aria-pressed")).toBe("false");
    expect(cuesEnabled()).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Sound" }));
    expect(cuesEnabled()).toBe(true);
    // Turned on for the sample only: the next screen starts silent until the account's own choice is read.
    await act(() => router.navigate("/profile"));
    expect(cuesEnabled()).toBe(false);
  });

  it("gives way to the lesson's cues", async () => {
    const asked = globalThis.fetch;
    globalThis.fetch = (async (url: string) => sfxFile(url) ?? asked(url)) as unknown as typeof fetch;
    open();
    const button = await ori();
    fireEvent.click(button);
    expect(sounding()).toBe(2);
    cue("correct");
    await waitFor(() => expect(sounds.at(-1)).toBe("correct"));
    expect(sounding()).toBe(1);
    fireEvent.click(button); // Over the verdict: he folds up without a sound.
    fireEvent.click(button);
    expect(sounds.at(-1)).toBe("correct");
    finishSounds();
    fireEvent.click(button);
    expect(sounds.at(-1)).toBe("noise");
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
    expect(birds()).toEqual(["rest"]);
    await userEvent.click(await ori());
    expect(birds()).toEqual(["pointing"]);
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
