import { afterAll, afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18next from "i18next";
import { createMemoryRouter, RouterProvider } from "react-router";
import { createMemoryLearningRepositories, LearningError, LearningService, type LearningChapter, type LearningModule, type LearningTrack, type ModuleProgress } from "@versado/core";
import en from "@/i18n/locales/en/learn.json";

configure({ asyncUtilTimeout: 4000 });

const i18n = i18next.createInstance();
await i18n.init({ lng: "en", fallbackLng: "en", resources: { en: { learn: en } }, interpolation: { escapeValue: false } });

mock.module("react-i18next", () => ({ useTranslation: () => ({ t: i18n.getFixedT("en", "learn"), i18n }) }));
mock.module("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u", tier: "free" } }) }));
mock.module("@/hooks/useTrack", () => ({ useTrack: () => ({ initFromPreferences: () => {} }) }));
mock.module("@/contexts/ThemeContext", () => ({ useTheme: () => ({ setDarkMode: () => {}, setThemePreference: () => {} }) }));
for (const name of ["SyncStatusIndicator", "UpdatePrompt", "OfflineBanner", "EmailVerificationBanner"])
  mock.module(`@/components/shared/${name}`, () => ({ [name]: () => null }));

const { AppLayout } = await import("@/layouts/AppLayout");
const { ReviewPage } = await import("./ReviewPage");

/**
 * The real layout and page talking to the real LearningService through a fake `fetch`, so a test
 * can break the connection at any point and still ask the "server" what it really stored.
 */
const SLOPE = "math-linear-slope-01"; // review target: m = 1.5, three steps up from flat
const PARABOLA = "math-quad-shape-01";
type Course = { track: LearningTrack; chapters: LearningChapter[]; modules: LearningModule[] };
// A variable keeps the API's sources out of the web type check.
const contentPath = "../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => Course[] };
const [math] = loadLearningContent();
const DAY = 86_400_000;
const realFetch = globalThis.fetch;
const realTimeout = AbortSignal.timeout;

type Fault = "500" | "lost" | "hang";
let service: LearningService;
let repos: ReturnType<typeof createMemoryLearningRepositories>;
/** How the next review submissions fail; "lost" stores the review but never answers. */
let faults: Fault[];
let submissions: number;

const stored = (id: string) => repos.progress.find("u", id) as Promise<ModuleProgress>;

function setup(due: string[]) {
  const row = (moduleId: string, i: number): ModuleProgress => ({
    userId: "u", moduleId, stage: 4, predictionAttempts: 1, predictionCorrect: 1, completedAt: new Date(Date.now() - DAY),
    easeFactor: 2.5, interval: 1, repetitions: 1, nextReviewAt: new Date(Date.now() - DAY + i), lastReviewedAt: null,
  });
  repos = createMemoryLearningRepositories({ tracks: [math!.track], chapters: math!.chapters, modules: math!.modules, progress: due.map(row) });
  service = new LearningService(repos);
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const hang = (signal?: AbortSignal | null) =>
  new Promise<Response>((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason)));

async function server(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const path = new URL(String(input)).pathname;
  if (path === "/api/learn/reviews/due") return json(200, await service.getReviewQueue("u"));
  const review = path.match(/^\/api\/learn\/modules\/(.+)\/review$/);
  if (review) {
    submissions++;
    const fault = faults.shift();
    if (fault === "500") return json(500, { message: "boom" });
    if (fault === "hang") return hang(init?.signal);
    try {
      const progress = await service.submitReview("u", review[1]!, JSON.parse(String(init!.body)));
      return fault === "lost" ? hang(init?.signal) : json(200, { progress });
    } catch (err) {
      return json((err as LearningError).kind === "conflict" ? 409 : 400, { message: "no" });
    }
  }
  const module = path.match(/^\/api\/learn\/modules\/([^/]+)$/);
  if (module) return json(200, { module: { ...math!.modules.find((m) => m.id === module[1]), progress: await stored(module[1]!) } });
  return json(200, { onboardingCompleted: true });
}

function open() {
  const router = createMemoryRouter([{ path: "/", element: <AppLayout />, children: [{ path: "review", element: <ReviewPage /> }] }], {
    initialEntries: ["/review"],
  });
  return render(<RouterProvider router={router} />);
}

const button = (name: RegExp | string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const badge = () => screen.getByRole("button", { name: /^Review/ }).textContent;
const move = (dir: "Increase" | "Decrease", label: string, times: number) => {
  for (let i = 0; i < times; i++) fireEvent.click(button(`${dir} ${label}`));
};
const answerSlope = async () => {
  await screen.findByText("Tilt the line through the ringed point.", { selector: "h2" });
  move("Increase", "m", 3);
  fireEvent.click(button("Check my prediction"));
};

beforeEach(() => {
  faults = [];
  submissions = 0;
  globalThis.fetch = server as typeof fetch;
  AbortSignal.timeout = () => {
    const c = new AbortController();
    setTimeout(() => c.abort(new DOMException("timeout", "TimeoutError")), 30);
    return c.signal;
  };
  // Reduced motion: the worked correction is shown at once instead of playing for seconds.
  window.matchMedia = ((query: string) => ({ matches: query.includes("reduce"), addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
});
afterEach(cleanup);
afterAll(() => {
  globalThis.fetch = realFetch;
  AbortSignal.timeout = realTimeout;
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
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    expect((await stored(SLOPE)).repetitions).toBe(2);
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

  it("brings an unsaved check back after a refresh, and a saved one not", async () => {
    setup([SLOPE]);
    faults = ["500", "500"];
    const page = open();
    await answerSlope();
    await screen.findByRole("button", { name: "Try again" });
    page.unmount();
    const again = open();
    await answerSlope();
    await waitFor(() => expect(button("Next").disabled).toBe(false));
    again.unmount();
    open();
    await screen.findByText("Nothing due");
    expect(screen.getByText(/^Next check: /)).toBeTruthy();
    expect(badge()).toBe("Review");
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

  it("invites a learner with nothing finished to finish a module", async () => {
    setup([]);
    open();
    await screen.findByText("Nothing due");
    expect(screen.getByText(/Finish a module and it comes back/)).toBeTruthy();
  });
});
