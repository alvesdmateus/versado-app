import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { PublicProfile } from "@versado/auth";
import {
  createMemoryLearningRepositories,
  createModuleProgress,
  LearningError,
  LearningService,
  type LearningChapter,
  type LearningModule,
  type LearningTrack,
  type ModuleProgress,
} from "@versado/core";
import i18n from "@/i18n";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { lessonPath } from "@/lib/learn-routes";
import { LessonPage } from "./LessonPage";

configure({ asyncUtilTimeout: 5000 });

const user = { id: "u", email: "u@example.test", displayName: "U", emailVerified: true, tier: "free" } as unknown as PublicProfile;

/**
 * The real lesson page talking to the real LearningService through a fake `fetch`, so a test can
 * break the connection at any write and still ask the "server" what it really stored.
 */
type Course = { track: LearningTrack; chapters: LearningChapter[]; modules: LearningModule[] };
// A variable keeps the API's sources out of the web type check.
const contentPath = "../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => Course[] };
const [math] = loadLearningContent();
const AREA = math!.modules.find((m) => m.id === "math-area-product-01")!; // gate: height 4
const POINT = math!.modules.find((m) => m.id === "math-point-01")!; // guided, across preset, on your own
const DAY = 86_400_000;

type Body = { stage: number; predictionAttempt?: { correct: boolean; number: number }; completed?: boolean };
/** "500": refused. "lost": stored, but the answer never arrives. "hang": never reaches the server. */
type Fault = "500" | "lost" | "hang" | undefined;

const real = { fetch: globalThis.fetch, timeout: AbortSignal.timeout, setTimeout: globalThis.setTimeout, matchMedia: window.matchMedia };
let service: LearningService;
let repos: ReturnType<typeof createMemoryLearningRepositories>;
let fault: (body: Body) => Fault;
let posts: Body[];

const stored = (id = AREA.id) => repos.progress.find("u", id) as Promise<ModuleProgress>;

function setup(progress: Partial<ModuleProgress>[] = []) {
  repos = createMemoryLearningRepositories({
    tracks: [math!.track],
    chapters: math!.chapters,
    modules: math!.modules,
    progress: progress.map((p) => ({ ...createModuleProgress("u", p.moduleId ?? AREA.id), ...p })),
  });
  service = new LearningService(repos);
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const hang = (signal?: AbortSignal | null) =>
  new Promise<Response>((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason)));

async function server(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const path = new URL(String(input), "http://localhost").pathname;
  const [, id, write] = path.match(/^\/api\/learn\/modules\/([^/]+)(\/progress)?$/) ?? [];
  if (!id) return json(200, {});
  try {
    if (!write) return json(200, { module: await service.getModule("u", id) });
    const body = JSON.parse(String(init!.body)) as Body;
    posts.push(body);
    const broken = fault(body);
    if (broken === "500") return json(500, { message: "boom" });
    if (broken === "hang") return hang(init?.signal);
    const progress = await service.updateProgress("u", id, body as Parameters<LearningService["updateProgress"]>[2]);
    return broken === "lost" ? hang(init?.signal) : json(200, { progress });
  } catch (err) {
    if (!(err instanceof LearningError)) throw err;
    return json(err.kind === "locked" ? 403 : err.kind === "not_found" ? 404 : 400, { message: err.message, code: `LEARNING_${err.kind.toUpperCase()}` });
  }
}

function open(module: LearningModule = AREA) {
  const router = createMemoryRouter(
    [
      { path: "/tracks/:trackId/chapters/:chapterId/lessons/:lessonId", element: <LessonPage /> },
      { path: "*", element: <p>elsewhere</p> },
    ],
    { initialEntries: [lessonPath(module)] }
  );
  return render(
    <AuthContext.Provider value={{ user, isAuthenticated: true, isLoading: false } as AuthContextValue}>
      <RouterProvider router={router} />
    </AuthContext.Provider>
  );
}

const button = (name: RegExp | string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const press = async (name: RegExp | string) => fireEvent.click(await screen.findByRole("button", { name }));
const rail = (label: string) => document.querySelector(`.gb-rail[aria-label="${label}"]`)!;
const climb = (times: number) => {
  for (let i = 0; i < times; i++) fireEvent.keyDown(rail("Height"), { key: "ArrowUp" });
};
/** Commit the right height (4, from 1) at the gate. */
const answerArea = async () => {
  await screen.findByText(AREA.spec.stage3Prediction.challengePrompt, { selector: "h1" });
  climb(3);
  fireEvent.click(button("Check my prediction"));
};
const AT_GATE: Partial<ModuleProgress> = { moduleId: AREA.id, stage: 3 };

beforeEach(async () => {
  localStorage.clear();
  await i18n.changeLanguage("en");
  fault = () => undefined;
  posts = [];
  globalThis.fetch = server as typeof fetch;
  // Retry delays (lib/retry.ts) and request timeouts are seconds long: run them in milliseconds.
  globalThis.setTimeout = ((fn: () => void, ms = 0) => real.setTimeout(fn, [500, 1000, 1500, 4000].includes(ms) ? 10 : ms)) as typeof setTimeout;
  AbortSignal.timeout = () => {
    const c = new AbortController();
    real.setTimeout(() => c.abort(new DOMException("timeout", "TimeoutError")), 30);
    return c.signal;
  };
  window.matchMedia = ((query: string) => ({ matches: query.includes("reduce"), addEventListener() {}, removeEventListener() {} })) as never;
});
afterEach(() => {
  cleanup();
  globalThis.setTimeout = real.setTimeout;
});
afterAll(() => {
  globalThis.fetch = real.fetch;
  AbortSignal.timeout = real.timeout;
  window.matchMedia = real.matchMedia;
});

describe("LessonPage: finishing over a bad connection", () => {
  it("sends a lost right answer again with the next save", async () => {
    setup([AT_GATE]);
    fault = (b) => (b.stage === 3 ? "500" : undefined); // every try of the answer's own write
    open();
    await answerArea();
    await press("Continue");
    await waitFor(async () => expect(await stored()).toMatchObject({ stage: 4, predictionAttempts: 1, predictionCorrect: 1 }));
    await press("Finish module");
    await screen.findByText("Module complete");
    expect(await stored()).toMatchObject({ predictionAttempts: 1, predictionCorrect: 1 });
  });

  it("carries the answer inside Finish when nothing before it arrived", async () => {
    setup([AT_GATE]);
    fault = (b) => (b.completed ? undefined : "500");
    open();
    await answerArea();
    await press("Continue");
    await press("Finish module");
    await screen.findByText("Module complete");
    const row = await stored();
    expect(row.completedAt).not.toBeNull();
    expect(row).toMatchObject({ predictionAttempts: 1, predictionCorrect: 1 });
  });

  it("keeps the answer on screen while offline and finishes on the first try that arrives", async () => {
    setup([AT_GATE]);
    let offline = true;
    fault = () => (offline ? "hang" : undefined);
    open();
    await answerArea();
    await press("Continue");
    await press("Finish module");
    const retry = await screen.findByRole("button", { name: "Try again" });
    // Nothing is stored yet, so the message must not claim saved progress.
    expect(screen.getByRole("alert").textContent).toBe("We couldn't save this module. Your answer is kept on this screen; try again.");
    expect(await stored()).toMatchObject({ predictionCorrect: 0, completedAt: null });
    expect(screen.queryByText("Module complete")).toBeNull();

    offline = false;
    fireEvent.click(retry);
    await screen.findByText("Module complete");
    expect(await stored()).toMatchObject({ predictionAttempts: 1, predictionCorrect: 1, stage: 4 });
  });

  it("finishes once when the server stored it but its reply timed out, even with double taps", async () => {
    setup([AT_GATE]);
    let first = true;
    fault = (b) => {
      if (!b.completed || !first) return undefined;
      first = false;
      return "lost";
    };
    open();
    await answerArea();
    await press("Continue");
    const finish = await screen.findByRole("button", { name: "Finish module" });
    fireEvent.click(finish);
    fireEvent.click(finish);
    const accepted = await waitFor(async () => {
      const row = await stored();
      expect(row.nextReviewAt).not.toBeNull();
      return row;
    });
    await screen.findByText("Module complete");
    expect(posts.filter((b) => b.completed)).toHaveLength(2); // the lost one and its quiet retry
    // One completion, one scheduled check, one counted answer.
    expect(await stored()).toEqual({ ...accepted, updatedAt: expect.any(Date) });
    expect(accepted).toMatchObject({ predictionAttempts: 1, predictionCorrect: 1, repetitions: 0 });
    const later = await service.getReviewQueue("u", new Date(Date.now() + 2 * DAY));
    expect(later.reviews.map((r) => r.module.id)).toEqual([AREA.id]);
  });

  it("counts a miss and the right answer once each when their replies are lost", async () => {
    setup([AT_GATE]);
    let replies = 0;
    fault = () => (replies++ % 2 === 0 ? "lost" : undefined);
    open();
    await screen.findByText(AREA.spec.stage3Prediction.challengePrompt, { selector: "h1" });
    climb(1);
    fireEvent.click(button("Check my prediction"));
    climb(2);
    fireEvent.click(button(/^Check/));
    await press("Continue");
    await waitFor(async () => expect((await stored()).stage).toBe(4));
    expect(await stored()).toMatchObject({ predictionAttempts: 2, predictionCorrect: 1 });
  });

  it("returns to Predict when neither side has a right answer, instead of a Finish that cannot work", async () => {
    setup([{ ...AT_GATE, stage: 4, predictionAttempts: 1, predictionCorrect: 1 }]);
    open();
    await screen.findByRole("button", { name: "Finish module" });
    await repos.progress.save(createModuleProgress("u", AREA.id)); // the row was reset elsewhere
    await press("Finish module");
    await screen.findByText(AREA.spec.stage3Prediction.challengePrompt, { selector: "h1" });
    expect(screen.getByRole("alert").textContent).toBe("Your prediction did not save. Check it once more to finish.");
    await answerArea();
    await press("Continue");
    await press("Finish module");
    await screen.findByText("Module complete");
  });
});

describe("LessonPage: reload after each write", () => {
  const reopen = async (progress: Partial<ModuleProgress>) => {
    setup([{ ...AT_GATE, ...progress }]);
    open();
    await screen.findByRole("heading", { level: 1 });
  };

  it("after a stage-4 save without a right answer: Predict", async () => {
    await reopen({ stage: 4, predictionAttempts: 1 });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(AREA.spec.stage3Prediction.challengePrompt);
    expect(button("Check my prediction").disabled).toBe(false);
  });

  it("after a saved miss: Predict", async () => {
    await reopen({ predictionAttempts: 1 });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(AREA.spec.stage3Prediction.challengePrompt);
  });

  it("after a saved right answer, before Continue: the gate stays passed and Finish works", async () => {
    await reopen({ predictionAttempts: 1, predictionCorrect: 1 });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(AREA.spec.stage4Formalization.caption);
    await press("Finish module");
    await screen.findByText("Module complete");
  });

  it("after completion: repeating the lesson does not move its scheduled check", async () => {
    const at = new Date(Date.now() - DAY / 2);
    await reopen({ stage: 4, predictionAttempts: 1, predictionCorrect: 1, completedAt: at, nextReviewAt: new Date(at.getTime() + DAY) });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(AREA.spec.stage1Anchoring.caption);
    const before = await stored();
    await act(() => service.updateProgress("u", AREA.id, { stage: 4, completed: true, predictionAttempt: { correct: true, number: 2 } }));
    expect(await stored()).toMatchObject({ completedAt: before.completedAt, nextReviewAt: before.nextReviewAt });
  });
});

describe("LessonPage: coming back to unfinished work", () => {
  const heading = () => screen.getByRole("heading", { level: 1 }).textContent;
  const items = POINT.spec.practice!.items;
  const openPoint = async () => {
    const page = open(POINT);
    await screen.findByRole("heading", { level: 1 });
    return page;
  };
  const AFTER_GATE = [
    { moduleId: AREA.id, stage: 4 as const, predictionCorrect: 1, completedAt: new Date() },
    { moduleId: POINT.id, stage: 4 as const, predictionAttempts: 1, predictionCorrect: 1 },
  ];
  const steps = (label: string, key: "ArrowUp" | "ArrowDown", times: number) => {
    for (let i = 0; i < times; i++) fireEvent.keyDown(rail(label), { key });
  };
  const label = (name: string) => POINT.spec.stage2Exploration.controls.find((c) => c.variableName === name)!.label;

  it("restores the practice item the learner left, and forgets it once the module is finished", async () => {
    setup(AFTER_GATE);
    let page = await openPoint();
    expect(heading()).toBe(POINT.spec.stage4Formalization.caption);
    fireEvent.click(button("Practice"));
    expect(heading()).toBe(items[0]!.prompt);
    page.unmount();

    page = await openPoint();
    expect(heading()).toBe(items[0]!.prompt);
    while (screen.queryByRole("button", { name: "Continue" }) === null || button("Continue").disabled) await act(async () => {});
    fireEvent.click(button("Continue"));
    expect(heading()).toBe(items[1]!.prompt);
    page.unmount();

    // Assisted item: its preset is in place again, and solving it is remembered before Next is pressed.
    page = await openPoint();
    expect(heading()).toBe(items[1]!.prompt);
    expect(rail(label("x")).getAttribute("aria-valuenow")).toBe("4");
    steps(label("y"), "ArrowDown", 3);
    fireEvent.click(button("Check my prediction"));
    expect(screen.queryByRole("button", { name: /^Check/ })).toBeNull();
    page.unmount();

    page = await openPoint();
    expect(heading()).toBe(items[2]!.prompt);
    steps(label("x"), "ArrowDown", 4);
    steps(label("y"), "ArrowDown", 1);
    fault = () => "500";
    fireEvent.click(button("Check my prediction"));
    await press("Finish module");
    await screen.findByRole("button", { name: "Try again" });
    page.unmount();

    // All solved but never saved: only Finish is left, not the practice again.
    fault = () => undefined;
    await openPoint();
    await press("Finish module");
    await screen.findByText("Module complete");
    expect(localStorage.getItem("versado:practice:u")).toBeNull();
  });

  it("ignores a damaged or foreign practice position", async () => {
    setup(AFTER_GATE);
    for (const bad of ["{", "null", '{"math-point-01":"2"}', '{"math-point-01":-1}']) {
      localStorage.setItem("versado:practice:u", bad);
      const page = await openPoint();
      expect(button("Practice")).toBeTruthy();
      page.unmount();
    }
    localStorage.setItem("versado:practice:someone-else", '{"math-point-01":2}');
    localStorage.removeItem("versado:practice:u");
    await openPoint();
    expect(button("Practice")).toBeTruthy();
  });

  it("goes back to Explore from the gate and keeps the attempts made", async () => {
    setup([AT_GATE]);
    open();
    await screen.findByText(AREA.spec.stage3Prediction.challengePrompt, { selector: "h1" });
    fireEvent.click(button("Check my prediction"));
    fireEvent.click(button("Explore again"));
    expect(heading()).toBe(AREA.spec.stage2Exploration.prompt);
    // Explored before: the way back to the gate is open at once, and holds the keyboard focus.
    expect(button("Continue").disabled).toBe(false);
    await waitFor(() => expect(document.activeElement === button("Continue")).toBe(true));
    fireEvent.click(button("Continue"));
    await answerArea();
    expect(screen.queryByRole("button", { name: "Explore again" })).toBeNull();
    await waitFor(async () => expect(await stored()).toMatchObject({ stage: 3, predictionAttempts: 2, predictionCorrect: 1 }));
  });
});
