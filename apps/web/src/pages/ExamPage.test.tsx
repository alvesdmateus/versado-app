import { afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { TRACKS, type TrackId } from "@versado/core";
import type { PublicProfile } from "@versado/auth";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { TrackContext, type TrackContextValue } from "@/contexts/TrackContext";
import i18n from "@/i18n";
import { ExamPage } from "./ExamPage";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const card = (id: string) => ({ id, front: `Question ${id}`, back: `Answer ${id}`, tags: [] });
const result = { id: "e1", passed: true, correctCount: 2, questionCount: 2, passingScore: 66, timeSpentSeconds: 5, score: 100 };

/** Every request in order, and what the next call to a path answers instead of its normal reply. */
let calls: string[];
let next: Record<string, (() => Response | Promise<Response>)[]>;
let timeLimitSeconds: number;
let fetchSpy: ReturnType<typeof spyOn>;

beforeAll(async () => {
  await i18n.changeLanguage("en");
});

beforeEach(() => {
  calls = [];
  next = {};
  timeLimitSeconds = 600;
  fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input)).pathname.replace("/api/exam/", "");
    const sent = init?.body ? JSON.parse(String(init.body)) : {};
    calls.push(path === "answer" ? `answer ${sent.cardId} ${sent.knew}` : path);
    const override = next[path]?.shift();
    if (override) return override();
    if (path === "start") return json({ id: "e1", cards: [card("a"), card("b")], timeLimitSeconds, questionCount: 2, passingScore: 66 });
    if (path === "e1/complete") return json(result);
    if (path === "history") return json({ sessions: [{ ...result, trackId: "cka", completedAt: "2026-12-17T00:00:00Z" }] });
    return json({ answersSubmitted: 1 });
  }) as typeof fetch);
});

afterEach(() => {
  cleanup();
  fetchSpy.mockRestore();
});

function open(trackId: TrackId | null) {
  const track = { trackId, track: trackId && TRACKS[trackId] } as TrackContextValue;
  const auth = { user: { id: "u1", tier: "free" } as PublicProfile, isAuthenticated: true, isLoading: false } as AuthContextValue;
  return render(
    <AuthContext.Provider value={auth}>
      <TrackContext.Provider value={track}>
        <MemoryRouter initialEntries={["/exam"]}>
          <Routes>
            <Route path="/exam" element={<ExamPage />} />
            <Route path="/flashcards" element={<p>Flashcards home</p>} />
          </Routes>
        </MemoryRouter>
      </TrackContext.Provider>
    </AuthContext.Provider>
  );
}

const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const down = () => json({ error: "Internal server error" }, 500);

async function answer(id: string) {
  fireEvent.click(await screen.findByText(`Question ${id}`));
  click("I know this");
}

/** The results screen may only speak of a score once the server sent one. */
function expectNoScore() {
  expect(screen.queryByText(/%/)).toBeNull();
  expect(screen.queryByText("Not Yet")).toBeNull();
  expect(screen.queryByText("You Passed!")).toBeNull();
}

describe("opening /exam", () => {
  for (const trackId of [null, "custom"] as const) {
    test(`says there is no exam and leads back, with ${trackId ?? "no"} track`, async () => {
      open(trackId);
      expect(screen.queryByText("Preparing your exam...")).toBeNull();
      expect(screen.getByRole("heading", { name: "No exam here" })).toBeTruthy();
      expect(calls).toEqual([]);
      click("Back to flashcards");
      expect(screen.getByText("Flashcards home")).toBeTruthy();
    });
  }

  test("starts the exam of a track that has one", async () => {
    open("cka");
    expect(await screen.findByText("Question a")).toBeTruthy();
  });

  test("a spent free exam shows the offer, not the exam or a spinner", async () => {
    next = { start: [() => json({ error: "limit", code: "EXAM_LIMIT_REACHED" }, 403)] };
    open("cka");
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.queryByText("Preparing your exam...")).toBeNull();
  });

  test("a failed start explains itself and can be retried", async () => {
    next = { start: [down] };
    open("cka");
    expect((await screen.findByRole("alert")).textContent).not.toContain("Internal server error");
    expect(screen.getByRole("button", { name: "Back to flashcards" })).toBeTruthy();
    click("Try Again");
    expect(await screen.findByText("Question a")).toBeTruthy();
  });

  test("a track without cards says so", async () => {
    next = { start: [() => json({ error: "No cards", code: "NO_CARDS" }, 404)] };
    open("cka");
    expect((await screen.findByRole("alert")).textContent).toContain("No exam cards available yet");
  });
});

describe("finishing the exam", () => {
  test("waits for the last answer before asking for the score", async () => {
    let arrive!: (r: Response) => void;
    next = { answer: [() => json({}), () => new Promise<Response>((resolve) => (arrive = resolve))] };
    open("cka");
    await answer("a");
    await answer("b");
    await waitFor(() => expect(arrive).toBeDefined());
    expect(calls).not.toContain("e1/complete");
    arrive(json({}));
    expect(await screen.findByText("100%")).toBeTruthy();
    expect(calls).toEqual(["start", "answer a true", "answer b true", "e1/complete"]);
  });

  test("a failed completion shows no score, and a retry brings the real one", async () => {
    next = { "e1/complete": [down] };
    open("cka");
    await answer("a");
    await answer("b");
    expect(await screen.findByRole("alert")).toBeTruthy();
    expectNoScore();
    click("Try Again");
    expect(await screen.findByText("100%")).toBeTruthy();
    expect(calls.filter((c) => c === "start")).toHaveLength(1);
  });

  test("the retry sends the answers that never arrived", async () => {
    next = { answer: [down, down] };
    open("cka");
    await answer("a");
    await answer("b");
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(calls).not.toContain("e1/complete");
    calls = [];
    click("Try Again");
    expect(await screen.findByText("100%")).toBeTruthy();
    expect(calls).toEqual(["answer a true", "answer b true", "e1/complete"]);
  });

  test("reads the stored result when the exam was already closed on the server", async () => {
    next = { "e1/complete": [() => Promise.reject(new TypeError("offline")), () => json({ code: "SESSION_COMPLETED" }, 400)] };
    open("cka");
    await answer("a");
    await answer("b");
    await screen.findByRole("alert");
    click("Try Again");
    expect(await screen.findByText("100%")).toBeTruthy();
    expect(calls.at(-1)).toBe("history");
  });

  test("time running out closes the exam once, with a retry if that fails", async () => {
    timeLimitSeconds = 1;
    next = { "e1/complete": [down] };
    open("cka");
    await screen.findByText("Question a");
    expect(await screen.findByRole("alert", {}, { timeout: 3000 })).toBeTruthy();
    expectNoScore();
    expect(calls.filter((c) => c === "e1/complete")).toHaveLength(1);
    click("Try Again");
    expect(await screen.findByText("100%")).toBeTruthy();
  });
});
