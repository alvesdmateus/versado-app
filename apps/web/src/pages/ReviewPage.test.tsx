import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { PublicProfile } from "@versado/auth";
import { createMemoryLearningRepositories, LearningError, LearningService, type LearningChapter, type LearningModule, type LearningTrack, type ModuleProgress } from "@versado/core";
import i18n from "@/i18n";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { TrackProvider } from "@/contexts/TrackContext";
import { setAccessToken } from "@/lib/api-client";
import { formatDueDate } from "@/lib/due-date";
import { AppLayout } from "@/layouts/AppLayout";
import { plugIn, sfxFile, sounds, unplug, vibrations } from "@/components/learning/feedback/feedback-probe";
import { senderOf, tokenOf } from "@/__tests__/access-token";
import { readFirst, restoreClock, usePressClock } from "@/__tests__/press-clock";
import { ReviewPage } from "./ReviewPage";

configure({ asyncUtilTimeout: 4000 });

const user = { id: "u", email: "u@example.test", displayName: "U", emailVerified: true, tier: "free" } as unknown as PublicProfile;

/**
 * The real layout and page talking to the real LearningService through a fake `fetch`, so a test
 * can break the connection at any point and still ask the "server" what it really stored.
 */
const SLOPE = "math-linear-slope-01"; // review target: m = 1.5, three steps up from flat
const SQUARE = "math-binomial-square-01";
const PARABOLA = "math-quad-shape-01";
type Course = { track: LearningTrack; chapters: LearningChapter[]; modules: LearningModule[] };
// A variable keeps the API's sources out of the web type check.
const contentPath = "../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => Course[] };
const courses = loadLearningContent();
const [math] = courses;
const DAY = 86_400_000;
const realFetch = globalThis.fetch;
const realTimeout = AbortSignal.timeout;
const realMatchMedia = window.matchMedia;

type Fault = "500" | "lost" | "hang";
let service: LearningService;
let repos: ReturnType<typeof createMemoryLearningRepositories>;
/** How the next review submissions fail; "lost" stores the review but never answers. */
let faults: Fault[];
let submissions: number;
/** What each submission said. */
let sent: { correct: boolean; attempts: number }[];
/** Answers the next loads of the queue instead of the service, one each. */
let loads: ((signal?: AbortSignal | null) => Promise<Response>)[];
/** The limits the app set on its requests, in ms. */
let limits: number[];
let preferences: { soundFeedback?: boolean; hapticFeedback?: boolean };

const stored = (id: string) => repos.progress.find("u", id) as Promise<ModuleProgress>;

function setup(due: string[]) {
  const row = (moduleId: string, i: number): ModuleProgress => ({
    userId: "u", moduleId, stage: 4, predictionAttempts: 1, predictionCorrect: 1, completedAt: new Date(Date.now() - DAY),
    easeFactor: 2.5, interval: 1, repetitions: 1, nextReviewAt: new Date(Date.now() - DAY + i), lastReviewedAt: null,
  });
  repos = createMemoryLearningRepositories({
    tracks: courses.map((c) => c.track),
    chapters: courses.flatMap((c) => c.chapters),
    modules: courses.flatMap((c) => c.modules),
    progress: due.map(row),
  });
  service = new LearningService(repos);
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const hang = (signal?: AbortSignal | null) =>
  new Promise<Response>((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason)));

async function server(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const path = new URL(String(input), "http://localhost").pathname;
  const file = sfxFile(path);
  if (file) return file;
  if (path === "/api/profile/preferences") return json(200, { onboardingCompleted: true, ...preferences });
  if (path === "/api/learn/reviews/due") return loads.shift()?.(init?.signal) ?? json(200, await service.getReviewQueue(senderOf(init)));
  const review = path.match(/^\/api\/learn\/modules\/(.+)\/review$/);
  if (review) {
    submissions++;
    sent.push(JSON.parse(String(init!.body)));
    const fault = faults.shift();
    if (fault === "500") return json(500, { message: "boom" });
    if (fault === "hang") return hang(init?.signal);
    try {
      const progress = await service.submitReview(senderOf(init), review[1]!, JSON.parse(String(init!.body)));
      return fault === "lost" ? hang(init?.signal) : json(200, { progress });
    } catch (err) {
      return json((err as LearningError).kind === "conflict" ? 409 : 400, { message: "no" });
    }
  }
  const module = path.match(/^\/api\/learn\/modules\/([^/]+)$/);
  if (module) return json(200, { module: { ...math!.modules.find((m) => m.id === module[1]), progress: await stored(module[1]!) } });
  return json(200, { onboardingCompleted: true });
}

/** Where else in the app the learner is, once they leave the review page. */
let router: ReturnType<typeof createMemoryRouter>;

function open() {
  router = createMemoryRouter([{ path: "/", element: <AppLayout />, children: [{ path: "review", element: <ReviewPage /> }, { path: "*", element: <p>elsewhere</p> }] }], {
    initialEntries: ["/review"],
  });
  return render(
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
}

/** A button the learner has found and read. */
const button = (name: RegExp | string) => {
  readFirst();
  return screen.getByRole("button", { name }) as HTMLButtonElement;
};
const badge = () => screen.getByRole("button", { name: /^Review/ }).textContent;
const move = (dir: "Increase" | "Decrease", label: string, times: number) => {
  for (let i = 0; i < times; i++) fireEvent.click(button(`${dir} ${label}`));
};
const answerSlope = async () => {
  await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
  move("Increase", "m", 3);
  fireEvent.click(button("Check my prediction"));
};

beforeEach(async () => {
  usePressClock();
  await i18n.changeLanguage("en");
  faults = [];
  submissions = 0;
  sent = [];
  localStorage.clear();
  setAccessToken(tokenOf("u"));
  loads = [];
  limits = [];
  preferences = {};
  globalThis.fetch = server as typeof fetch;
  AbortSignal.timeout = (ms) => {
    limits.push(ms);
    const c = new AbortController();
    setTimeout(() => c.abort(new DOMException("timeout", "TimeoutError")), ms >= 15_000 ? 800 : 30);
    return c.signal;
  };
  // Reduced motion: the worked correction is shown at once instead of playing for seconds.
  window.matchMedia = ((query: string) => ({ matches: query.includes("reduce"), addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
});
afterEach(() => {
  cleanup();
  restoreClock();
});
afterAll(() => {
  setAccessToken(null);
  globalThis.fetch = realFetch;
  AbortSignal.timeout = realTimeout;
  window.matchMedia = realMatchMedia;
});

describe("ReviewPage", () => {
  it("saves a right answer, shows its real next date and clears the badge", async () => {
    setup([SLOPE]);
    open();
    await answerSlope();
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    // Second check in a row answered first try: six days on, not "a week".
    const due = (await stored(SLOPE)).nextReviewAt!;
    expect(Math.round((due.getTime() - Date.now()) / DAY)).toBe(6);
    const date = new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long" }).format(due);
    expect(screen.getByRole("status").textContent).toContain(`Next check: ${date}`);
    await waitFor(() => expect(badge()).toBe("Review"));
    fireEvent.click(button("Next"));
    await screen.findByText("All checks done");
    expect(screen.getByText(new RegExp(`Next check: ${date}`))).toBeTruthy();
  });

  it("asks the square again with other sides, gives nothing away, and says when it returns", async () => {
    setup([SQUARE]);
    // Finished yesterday and never checked since.
    await repos.progress.save({ ...(await stored(SQUARE)), repetitions: 0 });
    open();
    await screen.findByText("a is 5, b is 1. Predict the total area.", { selector: "h2" });
    const board = document.querySelector("[data-board] svg")!;
    expect(board.textContent).not.toMatch(/25|36/); // Its spoken text names the four answers on offer, no more.
    const predict = (total: string) => {
      fireEvent.click(screen.getByRole("radio", { name: total }));
      fireEvent.click(button("Check my prediction"));
    };
    predict("26"); // 25 + 1: both strips forgotten
    await waitFor(() => expect(board.textContent).toContain("5 missing"));
    expect(submissions).toBe(0); // A miss may still be put right: nothing is sent yet.
    predict("36");
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    expect(sent).toEqual([{ correct: true, attempts: 2 }]);
    expect(board.textContent).toContain("25 + 5 + 5 + 1 = 36");
    const due = (await stored(SQUARE)).nextReviewAt!;
    expect(Math.round((due.getTime() - Date.now()) / DAY)).toBe(1);
    expect(screen.getByRole("status").textContent).toContain(`Next check: ${formatDueDate(due.toISOString(), "en")}`);
  });

  it("keeps the answer and offers Retry when the save fails, without claiming the check is done", async () => {
    setup([SLOPE]);
    faults = ["500", "500"];
    open();
    await answerSlope();
    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByRole("alert").textContent).toContain("Your answer is kept");
    expect(screen.queryByText("All checks done")).toBeNull();
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    expect(screen.getByText("Up 3 over 2 steps: m is 1.5.", { selector: "h2" })).toBeTruthy();
    expect((document.querySelector("input[type=range]") as HTMLInputElement).value).toBe("1.5");
    expect(badge()).toContain("1");

    readFirst();
    fireEvent.click(retry);
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    expect(screen.queryByRole("alert")).toBeNull();
    expect((await stored(SLOPE)).repetitions).toBe(2);
    await waitFor(() => expect(badge()).toBe("Review"));
  });

  it("counts a check once when its first save timed out after reaching the server", async () => {
    setup([SLOPE]);
    faults = ["lost"];
    open();
    await answerSlope();
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    expect(submissions).toBe(2);
    expect((await stored(SLOPE)).repetitions).toBe(2);
    // The date still comes from what the server stored.
    expect(screen.getByRole("status").textContent).toContain("Next check:");
  });

  it("gives up on a connection that never answers and lets the learner retry", async () => {
    setup([SLOPE]);
    faults = ["hang", "hang"];
    open();
    await answerSlope();
    await screen.findByRole("button", { name: "Try again" });
    fireEvent.click(button("Try again"));
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    expect((await stored(SLOPE)).repetitions).toBe(2);
  });

  it("says so when the queue takes more than 15 seconds, loads it on Retry and ignores the late reply", async () => {
    setup([SLOPE]);
    const late: ((r: Response) => void)[] = [];
    const slow = () => new Promise<Response>((r) => late.push(r)); // deaf to the abort
    loads = [slow, slow]; // the page and the tab's badge both ask
    open();
    await screen.findByText("We couldn't load your checks.");
    expect(limits).toEqual(expect.arrayContaining([15_000]));
    fireEvent.click(button("Try again"));
    await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
    await act(async () => late.forEach((reply) => reply(json(200, { reviews: [], nextReviewAt: null }))));
    expect(screen.getByText("Tilt the line through the ringed point.", { selector: "h2" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/review");
  });

  it("ignores double taps on Check, Retry and Next", async () => {
    setup([SLOPE, PARABOLA]);
    faults = ["500", "500"];
    open();
    await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
    move("Increase", "m", 3);
    const doubleTap = (name: string) => {
      const b = button(name);
      fireEvent.click(b);
      fireEvent.click(b);
    };
    doubleTap("Check my prediction");
    await screen.findByRole("button", { name: "Try again" });
    expect(submissions).toBe(2); // one save and its quiet retry
    doubleTap("Try again");
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    expect(submissions).toBe(3);
    expect((await stored(SLOPE)).repetitions).toBe(2);
    fireEvent.click(button("Next"));
    // The second tap lands on the next check's button: untouched, it must not spend a try.
    await screen.findByText("Bend the curve through the ringed point.", { selector: "h2" });
    expect(button("Check my prediction").disabled).toBe(true);
    fireEvent.click(button("Check my prediction"));
    expect(screen.queryByText(/tries left/)).toBeNull();
    await act(async () => {});
    expect(submissions).toBe(3);
  });

  it("keeps the result of a double-tapped Check on screen, even when the save is instant", async () => {
    setup([SLOPE, PARABOLA]);
    open();
    await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
    move("Increase", "m", 3);
    const check = button("Check my prediction");
    fireEvent.click(check);
    await waitFor(() => expect(check.disabled).toBe(false)); // saved: the same button now says Next
    expect(check.textContent).toBe("Next");
    fireEvent.click(check);
    expect(screen.getByText("Up 3 over 2 steps: m is 1.5.", { selector: "h2" })).toBeTruthy();
    fireEvent.click(button("Next"));
    await screen.findByText("Bend the curve through the ringed point.", { selector: "h2" });
  });

  it("keeps the third miss's diagnosis when its Check is double-tapped", async () => {
    setup([SLOPE]);
    open();
    await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
    for (const _ of [1, 2, 3]) {
      move("Decrease", "m", 1);
      const check = button(/^Check/);
      fireEvent.click(check);
      fireEvent.click(check);
    }
    expect(screen.getByText(/Your line falls to the right/, { selector: "h2" })).toBeTruthy();
    expect(button("Show the answer")).toBeTruthy();
  });

  it("counts the misses made before a reload", async () => {
    setup([SLOPE]);
    const page = open();
    await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
    for (const _ of [1, 2]) {
      move("Decrease", "m", 1);
      fireEvent.click(button(/^Check/));
    }
    page.unmount();
    open();
    await screen.findByText("1 try left");
    await answerSlope();
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    expect(sent).toEqual([{ correct: true, attempts: 3 }]);
  });

  it("sends an answer it could not save after a refresh, instead of asking again", async () => {
    setup([SLOPE]);
    faults = ["500", "500"];
    const page = open();
    await answerSlope();
    await screen.findByRole("button", { name: "Try again" });
    page.unmount();
    open();
    await screen.findByText("Nothing due");
    expect(screen.getByText(/^Next check: /)).toBeTruthy();
    expect(badge()).toBe("Review");
    expect(submissions).toBe(3);
    expect((await stored(SLOPE)).repetitions).toBe(2);
  });

  it("does not ask an answered check again while it still cannot be saved", async () => {
    setup([SLOPE, PARABOLA]);
    faults = Array<Fault>(9).fill("500");
    const page = open();
    await answerSlope();
    await screen.findByRole("button", { name: "Try again" });
    page.unmount();
    open();
    await screen.findByText("Bend the curve through the ringed point.", { selector: "h2" });
    expect(screen.getByText("1 / 1")).toBeTruthy();
    faults = [];
    await act(async () => void window.dispatchEvent(new Event("online")));
    await waitFor(async () => expect((await stored(SLOPE)).repetitions).toBe(2));
    expect((await stored(PARABOLA)).repetitions).toBe(1);
  });

  it("never gives an old answer to the module's next check", async () => {
    setup([SLOPE]);
    faults = ["lost", "500"]; // counted, but nobody heard
    const page = open();
    await answerSlope();
    await screen.findByRole("button", { name: "Try again" });
    page.unmount();
    // Days later the module is due again.
    const row = await stored(SLOPE);
    await repos.progress.save({ ...row, nextReviewAt: new Date(Date.now() - DAY / 2) });
    open();
    await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
    expect(screen.queryByText(/left/)).toBeNull();
    expect(submissions).toBe(2);
    expect((await stored(SLOPE)).repetitions).toBe(2);
  });

  it("shows a worked correction after the third miss, then comes back tomorrow", async () => {
    setup([SLOPE]);
    open();
    await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
    for (const left of ["2 tries left", "1 try left", null]) {
      move("Decrease", "m", 1);
      fireEvent.click(screen.getByRole("button", { name: /^Check/ }));
      expect(screen.getByText(/Your line falls to the right/, { selector: "h2" })).toBeTruthy();
      if (left) expect(screen.getByText(left)).toBeTruthy();
    }
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    fireEvent.click(button("Show the answer"));
    expect(screen.getByText("Up 3 over 2 steps: m is 1.5.", { selector: "h2" })).toBeTruthy();
    expect((document.querySelector("input[type=range]") as HTMLInputElement).value).toBe("1.5");
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    expect(screen.getByRole("status").textContent).toContain("Next check: tomorrow");
    expect(await stored(SLOPE)).toMatchObject({ repetitions: 0, interval: 1 });
  });

  describe("after a missed check", () => {
    /** Three wrong answers and the worked correction. */
    const missThrice = async () => {
      await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
      for (const _ of [1, 2, 3]) {
        move("Decrease", "m", 1);
        fireEvent.click(button(/^Check/));
      }
      fireEvent.click(button("Show the answer"));
      await waitFor(() => expect(button("Try a new one").disabled).toBe(false));
    };
    const slider = () => (document.querySelector("input[type=range]") as HTMLInputElement).value;

    it("offers a fresh question whose answer never touches the schedule", async () => {
      setup([SLOPE]);
      open();
      await missThrice();
      const missed = await stored(SLOPE);
      expect(missed).toMatchObject({ repetitions: 0, interval: 1 });
      fireEvent.click(button("Try a new one"));
      // Another ring (down 4 over 2), a clean board and three tries of its own.
      expect(slider()).toBe("0");
      expect(document.activeElement?.tagName).toBe("H2");
      expect(screen.getByRole("status").textContent).toBe("Extra try: your schedule stays the same.");
      expect(button("Check my prediction").disabled).toBe(true);
      move("Decrease", "m", 4);
      fireEvent.click(button("Check my prediction"));
      expect(screen.getByText("Down 4 over 2 steps: m is −2.", { selector: "h2" })).toBeTruthy();
      expect(screen.getByRole("status").textContent).toContain("Next check: tomorrow");
      expect(screen.queryByRole("button", { name: "Try a new one" })).toBeNull();
      await act(async () => {});
      expect(sent).toEqual([{ correct: false, attempts: 3 }]);
      expect(await stored(SLOPE)).toEqual(missed);
      expect(localStorage.getItem("versado:unsaved:u")).toBeNull();
      fireEvent.click(button("Next"));
      await screen.findByText("All checks done");
    });

    it("corrects a missed fresh question too, then only moves on", async () => {
      setup([SLOPE, PARABOLA]);
      open();
      await missThrice();
      fireEvent.click(button("Try a new one"));
      for (const left of ["2 tries left", "1 try left", null]) {
        move("Increase", "m", 1);
        fireEvent.click(button(/^Check/));
        if (left) expect(screen.getByText(left)).toBeTruthy();
      }
      fireEvent.click(button("Show the answer"));
      expect(slider()).toBe("-2");
      expect(screen.queryByRole("button", { name: "Try a new one" })).toBeNull();
      expect(submissions).toBe(1);
      fireEvent.click(button("Next"));
      // The next check is a scheduled one again: its answer counts.
      await screen.findByText("Bend the curve through the ringed point.", { selector: "h2" });
      expect(screen.getByRole("status").textContent).toBe("");
      move("Increase", "a", 1);
      fireEvent.click(button(/^Check/));
      move("Increase", "a", 1);
      fireEvent.click(button(/^Check/));
      await waitFor(() => expect(submissions).toBe(2));
      expect(sent[1]).toEqual({ correct: true, attempts: 2 });
    });

    it("waits for the miss to be saved before offering it", async () => {
      setup([SLOPE]);
      faults = ["500", "500", "500", "500"];
      open();
      await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
      for (const _ of [1, 2, 3]) {
        move("Decrease", "m", 1);
        fireEvent.click(button(/^Check/));
      }
      await waitFor(() => expect(submissions).toBe(2));
      await act(async () => {});
      fireEvent.click(button("Show the answer"));
      await screen.findByRole("button", { name: "Try again" });
      expect(screen.queryByRole("button", { name: "Try a new one" })).toBeNull();
      expect((await stored(SLOPE)).repetitions).toBe(1);
      fireEvent.click(button("Try again"));
      await waitFor(() => expect(button("Try a new one").disabled).toBe(false));
      expect((await stored(SLOPE)).repetitions).toBe(0);
    });

    it("ignores the second tap of a double tap on Show the answer and on Try a new one", async () => {
      setup([SLOPE]);
      open();
      await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
      for (const _ of [1, 2, 3]) {
        move("Decrease", "m", 1);
        fireEvent.click(button(/^Check/));
      }
      await waitFor(async () => expect((await stored(SLOPE)).repetitions).toBe(0));
      await act(async () => {});
      const show = button("Show the answer");
      fireEvent.click(show);
      fireEvent.click(screen.getByRole("button", { name: "Next" })); // Under the same finger by now.
      expect(slider()).toBe("1.5");
      fireEvent.click(button("Try a new one"));
      fireEvent.click(screen.getByRole("button", { name: "Check my prediction" }));
      expect(screen.queryByText(/tries left/)).toBeNull();
    });
  });

  it("asks the same question after a reload, and another one when the check comes back", async () => {
    const VARIABLE = "py-variable-01"; // 9 then 2; next time 7 then 3
    setup([VARIABLE]);
    const options = async () => (await screen.findAllByRole("radio")).map((r) => r.getAttribute("aria-label") ?? r.textContent);
    let page = open();
    const first = await options();
    page.unmount();
    page = open();
    expect(await options()).toEqual(first);
    page.unmount();
    await repos.progress.save({ ...(await stored(VARIABLE)), repetitions: 2, nextReviewAt: new Date(Date.now() - 1000) });
    open();
    const second = await options();
    expect(second).not.toEqual(first);
    // Right for this question, and wrong for the one before.
    fireEvent.click(screen.getByRole("radio", { name: "3" }));
    fireEvent.click(button("Check my prediction"));
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    expect(sent).toEqual([{ correct: true, attempts: 1 }]);
  });

  it("asks for checks from different chapters in turn", async () => {
    setup(["math-linear-slope-01", "math-quad-shape-01", "math-point-01"]);
    const { reviews } = await service.getReviewQueue("u");
    expect(reviews.map((r) => r.module.chapterId)).toEqual(["math-algebra", "math-vectors", "math-algebra"]);
    open();
    await screen.findByText("1 / 3");
    await answerSlope();
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    fireEvent.click(button("Next"));
    expect(screen.getByText(math!.modules.find((m) => m.id === "math-point-01")!.title)).toBeTruthy();
  });

  it("reserves the prompt's height for every text, so a miss never moves the board", async () => {
    setup([SLOPE]);
    open();
    await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
    const hidden = [...document.querySelectorAll("p[aria-hidden].invisible")].map((p) => p.textContent);
    move("Decrease", "m", 1);
    fireEvent.click(button("Check my prediction"));
    expect(hidden).toContain(document.querySelector("h2")!.textContent);
    expect(hidden).toContain("Up 3 over 2 steps: m is 1.5.");
  });

  it("says the checks could not load, and loads them by itself when the connection returns", async () => {
    setup([SLOPE]);
    loads = [async () => json(500, {}), async () => json(500, {}), async () => json(500, {}), async () => json(500, {})];
    open();
    expect((await screen.findByText("We couldn't load your checks.")).closest('[role="alert"]')!.textContent).toContain("Check your connection and try again.");
    loads = [];
    window.dispatchEvent(new Event("online"));
    await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
    expect(screen.queryByText("We couldn't load your checks.")).toBeNull();
    // Open and working: the connection coming back again must not take the check away.
    move("Increase", "m", 1);
    window.dispatchEvent(new Event("online"));
    screen.getByText("Tilt the line through the ringed point.", { selector: "h2" });
  });

  it("invites a learner with nothing finished to finish a module", async () => {
    setup([]);
    open();
    await screen.findByText("Nothing due");
    expect(screen.getByText(/Finish a module and it comes back/)).toBeTruthy();
  });
});

describe("ReviewPage: sound and haptics", () => {
  beforeEach(async () => {
    await new Promise((r) => setTimeout(r, 500)); // the last test's save may still owe its cue
    plugIn();
  });
  afterEach(() => {
    cleanup();
    unplug();
  });
  const wait = (ms: number) => act(() => new Promise<void>((r) => void setTimeout(r, ms)));
  const ready = async () => {
    await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
    await wait(50);
    fireEvent.pointerDown(document.body);
    await wait(20);
  };
  const check = (steps: number) => {
    move("Increase", "m", steps);
    sounds.length = vibrations.length = 0;
    fireEvent.click(button(/^Check/));
  };

  it("tells a right answer, then its confirmed save, once each", async () => {
    setup([SLOPE]);
    open();
    await ready();
    check(3);
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    expect(sounds).toEqual(["correct"]);
    fireEvent.click(button("Next")); // moving on does not swallow the save's cue
    await wait(600);
    expect(sounds).toEqual(["correct", "snap"]);
    expect(vibrations).toEqual([[10, 50, 20], [10]]);
  });

  it("never signals a rejected save, and signals the retry that worked once", async () => {
    setup([SLOPE]);
    faults = ["500", "500"];
    open();
    await ready();
    check(3);
    await screen.findByRole("alert");
    await wait(600);
    expect(sounds).toEqual(["correct"]);
    fireEvent.click(button("Try again"));
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    await wait(600);
    expect(sounds).toEqual(["correct", "snap"]);
    expect(vibrations).toHaveLength(2);
  });

  it("gives every miss one cue, and the correction none of its own", async () => {
    setup([SLOPE]);
    open();
    await ready();
    for (const turn of [1, 2, 3]) {
      check(1);
      await wait(20);
      expect(sounds).toEqual(["miss"]);
      expect(vibrations).toEqual([[20]]);
      if (turn < 3) move("Decrease", "m", 1);
    }
    await wait(600);
    expect(sounds).toEqual(["miss", "snap"]);
    fireEvent.click(button("Show the answer"));
    await wait(50);
    expect(sounds).toEqual(["miss", "snap"]);
  });

  describe("on a board that runs the answer", () => {
    const VARIABLE = "py-variable-01"; // review: x = 9, x = 2 prints 2
    const { spacedReviewPrompt, reviewOnSuccess } = courses.flatMap((c) => c.modules).find((m) => m.id === VARIABLE)!.spec.retentionHooks;
    beforeEach(() => {
      window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
    });
    /** Let time pass while the board moves; `act` would hold on until it stopped. */
    const watch = (ms: number) => {
      const until = performance.now() + ms;
      return waitFor(() => expect(performance.now()).toBeGreaterThanOrEqual(until), { interval: 10 });
    };
    const prompt = () => document.querySelector("h2")!.textContent;
    const verdicts = () => sounds.filter((s) => ["correct", "miss"].includes(s));
    const pick = async (label: string) => {
      fireEvent.click(await screen.findByRole("radio", { name: label }));
      await wait(50);
      fireEvent.pointerDown(document.body);
      await wait(20);
      sounds.length = 0;
      fireEvent.click(button(/^Check/));
    };

    it("says how it went, and what comes next, only when the run ends", async () => {
      setup([VARIABLE]);
      open();
      await pick("9");
      await watch(300);
      expect(prompt()).toBe(spacedReviewPrompt);
      expect(screen.queryByText(/left$/)).toBeNull();
      expect(verdicts()).toEqual([]);
      await waitFor(() => expect(prompt()).not.toBe(spacedReviewPrompt));
      expect(screen.getByText("2 tries left")).toBeTruthy();
      await waitFor(() => expect(verdicts()).toEqual(["miss"]), { timeout: 60 });

      await pick("2");
      await watch(300); // saved by now, but the program is still running
      expect((await stored(VARIABLE)).repetitions).toBe(2);
      expect(prompt()).toBe(spacedReviewPrompt);
      expect(screen.getByRole("status").textContent).toBe("2 tries left");
      expect(button("Check my prediction").getAttribute("aria-disabled")).toBe("true");
      expect(verdicts()).toEqual([]);
      await waitFor(() => expect(prompt()).toBe(reviewOnSuccess));
      expect(button("Next").disabled).toBe(false);
      expect(screen.getByRole("status").textContent).toContain("Next check:");
      await waitFor(() => expect(verdicts()).toEqual(["correct"]), { timeout: 60 });
    });

    it("makes no sound after the learner left the page", async () => {
      setup([VARIABLE]);
      open();
      await pick("2");
      await watch(100);
      await act(() => router.navigate("/profile"));
      await screen.findByText("elsewhere");
      sounds.length = 0;
      await watch(2000); // past the run, and past the cue of the save
      expect(sounds).toEqual([]);
    });
  });

  it("respects sound and haptics separately", async () => {
    for (const [sound, motor] of [[true, false], [false, true], [false, false]] as const) {
      plugIn();
      localStorage.clear(); // The same question each time.
      preferences = { soundFeedback: sound, hapticFeedback: motor };
      setup([SLOPE]);
      open();
      await ready();
      check(3);
      await waitFor(() => expect(button("Next").disabled).toBe(false));
      await wait(600);
      expect([sounds.length, vibrations.length]).toEqual([sound ? 2 : 0, motor ? 2 : 0]);
      expect(screen.getByRole("status").textContent).toContain("Next check:");
      cleanup();
    }
  });

  it("says Saved when the next date is not known", async () => {
    setup([SLOPE]);
    faults = ["lost"]; // stored; the retry gets a 409 and the lesson's own date cannot be read
    const answer = globalThis.fetch;
    globalThis.fetch = ((url: string, init?: RequestInit) =>
      /modules\/[^/]+$/.test(String(url)) ? Promise.resolve(json(500, {})) : answer(url, init)) as typeof fetch;
    open();
    await answerSlope();
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    expect(screen.getByRole("status").textContent).toBe("Saved.");
  });
});
