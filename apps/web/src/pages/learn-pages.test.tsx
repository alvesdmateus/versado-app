import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, configure, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider } from "react-router";
import type { PublicProfile } from "@versado/auth";
import { createMemoryLearningRepositories, LearningService, type LearningChapter, type LearningModule, type LearningTrack, type ModuleProgress } from "@versado/core";
import i18n from "@/i18n";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { closeTab, openTab } from "@/__tests__/browser-history";
import { clearCachedUserData } from "@/lib/signed-out";
import { ChapterPage } from "./ChapterPage";
import { LearnHubPage } from "./LearnHubPage";
import { TrackPage } from "./TrackPage";

configure({ asyncUtilTimeout: 4000 });

/** The Learn hub, a course and a chapter, reading a real LearningService through a fake `fetch`. */
const course = (id: string, domain: LearningTrack["domain"], title: string): LearningTrack => ({
  id, domain, title, subtitle: `About ${title}`, description: "", colorToken: "blue", position: 0, status: "published",
}) as LearningTrack;
const chapter = (id: string, position: number, title: string): LearningChapter => ({
  id, trackId: "math", position, title, subtitle: "", description: "", status: "published",
});
const lesson = (id: string, chapterId: string, position: number, title: string, prerequisites: string[] = [], trackId = "math"): LearningModule => ({
  id, trackId, chapterId, position, title, interactive: "x", estimatedMinutes: 4, prerequisites, status: "published", spec: {} as LearningModule["spec"],
});
const tracks = [course("math", "mathematics", "Mathematics"), course("code", "software", "Programming")];
const chapters = [chapter("algebra", 0, "Algebra"), chapter("vectors", 1, "Vectors"), { ...chapter("names", 0, "Names"), trackId: "code" }];
const modules = [
  lesson("a1", "algebra", 0, "Area"), lesson("a2", "algebra", 1, "Squares"), lesson("a3", "algebra", 2, "Lines"),
  lesson("v1", "vectors", 0, "Points", ["a1"]), lesson("v2", "vectors", 1, "Moves"),
  lesson("c1", "names", 0, "Boxes", [], "code"),
];

const DAY = 86_400_000;
const row = (moduleId: string, over: Partial<ModuleProgress>): ModuleProgress => ({
  userId: "u", moduleId, stage: 4, predictionAttempts: 1, predictionCorrect: 1, completedAt: null,
  easeFactor: 2.5, interval: 1, repetitions: 1, nextReviewAt: null, lastReviewedAt: null, ...over,
});
/** Finished `ago` days back, with its next check `due` days from now. */
const done = (id: string, ago: number, due: number, over: Partial<ModuleProgress> = {}) =>
  row(id, { completedAt: new Date(Date.now() - ago * DAY), nextReviewAt: new Date(Date.now() + due * DAY), ...over });
const started = (id: string, stage: 2 | 3) => row(id, { stage, updatedAt: new Date() } as Partial<ModuleProgress>);

let service: LearningService;
/** Paths that answer 500. */
let down: string[];
const realFetch = globalThis.fetch;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

async function server(input: RequestInfo | URL): Promise<Response> {
  const path = new URL(String(input), "http://localhost").pathname;
  if (down.includes(path)) return json(500, { message: "boom" });
  if (path === "/api/learn/tracks") return json(200, { tracks: await service.listTracks("u") });
  if (path === "/api/learn/reviews/due") return json(200, await service.getReviewQueue("u"));
  const track = path.match(/^\/api\/learn\/tracks\/(.+)$/);
  if (track) return json(200, await service.getTrack("u", track[1]!));
  return json(200, { onboardingCompleted: true, activeLearningTrackId: "math" });
}

function open(path: string, progress: ModuleProgress[]) {
  service = new LearningService(createMemoryLearningRepositories({ tracks, chapters, modules, progress }));
  const at = (name: string) => ({ path: name, element: <p>at {name}</p> });
  const router = openTab(
    [
      { path: "/", element: <LearnHubPage /> },
      { path: "/tracks/:trackId", element: <TrackPage /> },
      { path: "/tracks/:trackId/chapters/:chapterId", element: <ChapterPage /> },
      at("/review"),
      at("/tracks/:trackId/chapters/:chapterId/lessons/:lessonId"),
    ],
    path
  );
  const user = { id: "u" } as PublicProfile;
  render(
    <AuthContext.Provider value={{ user, isAuthenticated: true, isLoading: false } as AuthContextValue}>
      <RouterProvider router={router} />
    </AuthContext.Provider>
  );
  return router;
}

const region = (name: string) => screen.findByRole("region", { name });

beforeEach(async () => {
  await i18n.changeLanguage("en");
  down = [];
  globalThis.fetch = server as typeof fetch;
});
afterEach(() => {
  cleanup();
  closeTab();
  clearCachedUserData(); // Every test is another learner.
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

describe("Learn hub", () => {
  it("shows the next lesson's picture, and the track's mark when that lesson has none", async () => {
    const drawn = lesson("math-area-product-01", "algebra", -1, "Tiles");
    modules.push(drawn);
    try {
      open("/", []);
      expect((await region("Tiles")).querySelector('[data-thumbnail="math-area-product-01"]')).not.toBeNull();
    } finally {
      modules.splice(modules.indexOf(drawn), 1);
      cleanup();
    }
    open("/", []);
    expect((await region("Area")).querySelector("[data-thumbnail]")).toBeNull();
  });

  it("leads with the next lesson, where it sits and one button", async () => {
    const router = open("/", [done("a1", 3, 1), started("a2", 2)]);
    const panel = within(await region("Squares"));
    panel.getByText("Mathematics · Algebra");
    panel.getByText("Stage 2 of 4 · about 4 min");
    panel.getByText("1 of 5 modules");
    expect(screen.getAllByRole("button")).toHaveLength(1);
    await userEvent.click(panel.getByRole("button", { name: "Continue" }));
    expect(router.state.location.pathname).toBe("/tracks/math/chapters/algebra/lessons/a2");
  });

  it("says Start for a lesson never opened, even late in a course", async () => {
    open("/", [done("a1", 3, 1)]);
    within(await region("Squares")).getByRole("button", { name: "Start" });
  });

  it("counts due checks once, and hands them the button when no lesson is left", async () => {
    open("/", [done("a1", 3, -1), done("a2", 3, -1)]);
    expect(await screen.findAllByText(/checks due/)).toHaveLength(1);
    cleanup();
    const router = open("/", ["a1", "a2", "a3", "v1", "v2"].map((id) => done(id, 3, id === "a1" ? -1 : 1)));
    await userEvent.click(await screen.findByRole("button", { name: "Review now · 1 check due" }));
    expect(router.state.location.pathname).toBe("/review");
  });

  it("names the domains without a course in one line", async () => {
    open("/", []);
    await screen.findByText("On the way: Science and Engineering");
    expect(screen.queryByRole("heading", { name: "Science" })).toBeNull();
  });

  it("splits today's estimate into lessons and checks", async () => {
    open("/", [done("a1", 3, 1, { lastReviewedAt: new Date() }), done("a2", 0, 1)]);
    await screen.findByText("5 of 15 min today");
    screen.getByText("Estimated: lessons 4 min, checks 1 min");
  });

  it("says what could not be loaded instead of showing zero", async () => {
    down = ["/api/learn/tracks/code", "/api/learn/reviews/due"];
    open("/", [done("a1", 3, -1)]);
    await screen.findByText("Today’s minutes are unavailable");
    screen.getByText("due checks unavailable");
    expect(screen.queryByText(/min today/)).toBeNull();
  });
});

describe("Course and chapter", () => {
  it("names the lesson that opens a locked chapter, and the chapter it is in", async () => {
    open("/tracks/math", []);
    within(await region("Chapter 2")).getByText("Opens after “Area” in Algebra");
  });

  it("opens a chapter at its own current lesson when Continue is elsewhere", async () => {
    open("/tracks/math/chapters/vectors", [done("a1", 1, 1), started("a2", 2)]);
    const row = await screen.findByRole("button", { name: /^Points/ });
    expect(row.getAttribute("aria-expanded")).toBe("true");
    expect(row.getAttribute("aria-current")).toBe("step");
  });

  it("says each lesson's status and length on its row, whatever the peg looks like", async () => {
    const names = async () => (await screen.findAllByRole("button", { expanded: undefined })).map((b) => b.textContent).filter((text) => /min/.test(text ?? ""));
    open("/tracks/math/chapters/algebra", [done("a1", 1, 1), started("a2", 3)]);
    await screen.findByRole("button", { name: /^Squares/ });
    expect(await names()).toEqual(["AreaCompleteAbout 4 min", "SquaresCurrentStage 3 of 4 · about 4 min", "LineslockedAbout 4 min"]);
    cleanup();
    // Progress moves the words; a check that is due says so instead of Complete.
    open("/tracks/math/chapters/algebra", [done("a1", 3, -1), done("a2", 1, 1)]);
    await screen.findByRole("button", { name: /^Squares/ });
    expect(await names()).toEqual(["AreaCheck dueAbout 4 min", "SquaresCompleteAbout 4 min", "LinesCurrentAbout 4 min"]);
  });

  it("says a failed load, and loads by itself when the connection returns", async () => {
    for (const [path, failing, title, arrives] of [
      ["/", "/api/learn/tracks", "We couldn't load the tracks", /Your next lesson|Programming/],
      ["/tracks/math", "/api/learn/tracks/math", "We couldn't load your track", /Mathematics/],
      ["/tracks/math/chapters/algebra", "/api/learn/tracks/math", "We couldn't load your track", /Algebra/],
    ] as const) {
      down = [failing];
      open(path, []);
      const alert = await screen.findByRole("alert");
      within(alert).getByRole("heading", { name: title });
      screen.getByRole("button", { name: "Try again" });
      down = [];
      window.dispatchEvent(new Event("online"));
      await screen.findAllByText(arrives);
      expect(screen.queryByRole("alert")).toBeNull();
      cleanup();
      clearCachedUserData(); // A lesson left moments ago, in another test file too, would bring the last page back.
    }
  });

  it("tells a screen reader that the page is loading", async () => {
    open("/tracks/math", []);
    expect(screen.getAllByRole("status").map((s) => s.textContent)).toContain("Loading...");
    await screen.findByRole("heading", { name: "Mathematics" });
  });

  it("offers Replay on a finished lesson and links to what opens a locked one", async () => {
    open("/tracks/math/chapters/algebra", [done("a1", 1, 1), done("a2", 1, 1)]);
    const row = await screen.findByRole("button", { name: /^Area/ });
    await userEvent.click(row);
    within(document.getElementById(row.getAttribute("aria-controls")!)!).getByRole("button", { name: "Replay" });
    cleanup();
    // a3 waits for a2, which the page already offers: no second link to it.
    open("/tracks/math/chapters/algebra", [done("a1", 1, 1)]);
    await userEvent.click(await screen.findByRole("button", { name: /^Lines/ }));
    screen.getByText("Opens after “Squares”");
    expect(screen.queryByRole("link", { name: /Go to/ })).toBeNull();
  });
});
