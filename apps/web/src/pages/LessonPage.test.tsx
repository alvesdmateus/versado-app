import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RouterProvider, useLocation } from "react-router";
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
import { ToastProvider } from "@/contexts/ToastContext";
import { setAccessToken, setUnauthorizedHandler } from "@/lib/api-client";
import { clearCachedUserData } from "@/lib/signed-out";
import { chapterPath, lessonPath, trackPath } from "@/lib/learn-routes";
import { LessonPage as LessonFile } from "@/components/learning/lesson-file";
import { device, plugIn, sfxFile, sounds, unplug, vibrations } from "@/components/learning/feedback/feedback-probe";
import { senderOf, tokenOf } from "@/__tests__/access-token";
import { closeTab, openTab, reloadTab } from "@/__tests__/browser-history";
import { readFirst, restoreClock, usePressClock } from "@/__tests__/press-clock";
import { ChapterPage } from "./ChapterPage";
import { LessonPage } from "./LessonPage";

configure({ asyncUtilTimeout: 4500 }); // Not 5000: a test shortens the app's timers of that length, and would shorten this one too.

const user = { id: "u", email: "u@example.test", displayName: "U", emailVerified: true, tier: "free" } as unknown as PublicProfile;

/**
 * The real lesson page talking to the real LearningService through a fake `fetch`, so a test can
 * break the connection at any write and still ask the "server" what it really stored.
 */
type Course = { track: LearningTrack; chapters: LearningChapter[]; modules: LearningModule[] };
// A variable keeps the API's sources out of the web type check.
const contentPath = "../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => Course[] };
const courses = loadLearningContent();
const [math] = courses;
const AREA = math!.modules.find((m) => m.id === "math-area-product-01")!; // gate: height 4
delete AREA.spec.practice; // Finish comes right after the formula; the practice tests use POINT.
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
/** Whose each of the posts was. */
let senders: string[];
/** Answers the next loads of a lesson instead of the service, one each. */
let loads: ((signal?: AbortSignal | null) => Promise<Response>)[];
/** The limits the app set on its requests, in ms. */
let limits: number[];
/** What `/api/profile/preferences` answers; a pending or failing promise breaks it. */
let preferences: () => Promise<{ soundFeedback?: boolean; hapticFeedback?: boolean }>;
/** Preferences the page tried to save. */
let patches: unknown[];

const stored = (id = AREA.id) => repos.progress.find("u", id) as Promise<ModuleProgress>;

function setup(progress: Partial<ModuleProgress>[] = []) {
  repos = createMemoryLearningRepositories({
    tracks: courses.map((c) => c.track),
    chapters: courses.flatMap((c) => c.chapters),
    modules: courses.flatMap((c) => c.modules),
    progress: progress.map((p) => ({ ...createModuleProgress("u", p.moduleId ?? AREA.id), ...p })),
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
  if (path === "/api/profile/preferences") {
    if (init?.method === "PATCH") patches.push(JSON.parse(String(init.body)));
    return preferences().then((p) => json(200, p), () => json(500, { message: "boom" }));
  }
  const who = senderOf(init);
  if (path === "/api/learn/tracks") return json(200, { tracks: await service.listTracks(who) });
  if (path === `/api/learn/tracks/${AREA.trackId}`) return json(200, await service.getTrack(who, AREA.trackId));
  if (path === "/api/learn/reviews/due") return json(200, await service.getReviewQueue(who));
  const [, id, write] = path.match(/^\/api\/learn\/modules\/([^/]+)(\/progress)?$/) ?? [];
  if (!id) return json(200, {});
  try {
    if (!write) return loads.shift()?.(init?.signal) ?? json(200, { module: await service.getModule(who, id) });
    const body = JSON.parse(String(init!.body)) as Body;
    posts.push(body);
    senders.push(who);
    const broken = fault(body);
    if (broken === "500") return json(500, { message: "boom" });
    if (broken === "hang") return hang(init?.signal);
    const progress = await service.updateProgress(who, id, body as Parameters<LearningService["updateProgress"]>[2]);
    return broken === "lost" ? hang(init?.signal) : json(200, { progress });
  } catch (err) {
    if (!(err instanceof LearningError)) throw err;
    return json(err.kind === "locked" ? 403 : err.kind === "not_found" ? 404 : 400, { message: err.message, code: `LEARNING_${err.kind.toUpperCase()}` });
  }
}

let router: ReturnType<typeof openTab>;

function Elsewhere() {
  return <p>at {useLocation().pathname}</p>;
}

function open(module: LearningModule = AREA, { from = lessonPath(module), modern = true, chapter = false } = {}) {
  closeTab();
  router = openTab(
    [
      { path: "/tracks/:trackId/chapters/:chapterId/lessons/:lessonId", element: <LessonPage /> },
      { path: "/learn/:moduleId", element: <LessonPage /> },
      ...(chapter ? [{ path: "/tracks/:trackId/chapters/:chapterId", element: <ChapterPage /> }] : []),
      { path: "*", element: <Elsewhere /> },
    ],
    from,
    { modern }
  );
  return show();
}

const show = () =>
  render(
    <AuthContext.Provider value={{ user, isAuthenticated: true, isLoading: false } as AuthContextValue}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </AuthContext.Provider>
  );

/** A button the learner has found and read. */
const button = (name: RegExp | string) => {
  readFirst();
  return screen.getByRole("button", { name }) as HTMLButtonElement;
};
const press = async (name: RegExp | string) => {
  const found = await screen.findByRole("button", { name });
  readFirst();
  fireEvent.click(found);
};
/** Two presses on the same spot, whatever the button there says by the second one. */
const doubleTap = (name: RegExp | string) => {
  const footer = button(name).parentElement!;
  fireEvent.click(footer.lastElementChild!);
  fireEvent.click(footer.lastElementChild!);
};
const rail = (label: string) => document.querySelector(`.gb-rail[aria-label="${label}"]`)!;
const climb = (times: number) => {
  for (let i = 0; i < times; i++) fireEvent.keyDown(rail("Height"), { key: "ArrowUp" });
};
/** Commit the right height (4, from 1) at the gate. */
const answerArea = async () => {
  await screen.findByText(AREA.spec.stage3Prediction.challengePrompt, { selector: "h2" });
  climb(3);
  fireEvent.click(button("Check my prediction"));
};
const AT_GATE: Partial<ModuleProgress> = { moduleId: AREA.id, stage: 3 };

/** A lesson at one of its stages, with every lesson it needs already done. */
const openAt = (module: LearningModule, stage: 1 | 2 | 3 | 4) => {
  const done = math!.modules.filter((m) => m.id !== module.id).map((m) => ({ moduleId: m.id, stage: 4 as const, predictionCorrect: 1, completedAt: new Date() }));
  setup([{ moduleId: module.id, stage, predictionCorrect: stage === 4 ? 1 : 0 }, ...done]);
  return open(module);
};

describe("prompt", () => {
  it("never breaks an equation at its sign", async () => {
    const general = math!.modules.find((m) => m.id === "math-quad-general-01")!;
    expect(general.spec.stage3Prediction.adaptiveFeedback.onSuccess).toContain("c = 3");
    openAt(general, 3);
    await screen.findByText(general.spec.stage3Prediction.challengePrompt, { selector: "h2" });
    const texts = [...document.querySelectorAll("h1, h1 ~ p, .grid > p")].map((p) => p.textContent ?? "");
    expect(texts.some((text) => text.includes("c\u00a0=\u00a03"))).toBe(true);
    for (const text of texts) expect(text).not.toContain(" = ");
  });

  it("holds room for the same texts in every stage and in practice, so the board below never moves", async () => {
    const secant = math!.modules.find((m) => m.id === "math-secant-01")!;
    const { stage1Anchoring, stage2Exploration, stage3Prediction, stage4Formalization, practice } = secant.spec;
    const held: string[][] = [];
    const read = async (text: string) => {
      const title = await screen.findByText(text, { selector: "h2" });
      held.push([...title.parentElement!.firstElementChild!.children].map((p) => p.textContent!).sort());
    };
    for (const [stage, text] of [
      [1, stage1Anchoring.caption],
      [2, stage2Exploration.prompt],
      [3, stage3Prediction.challengePrompt],
      [4, stage4Formalization.caption],
    ] as const) {
      openAt(secant, stage);
      await read(text);
      if (stage < 4) cleanup();
    }
    fireEvent.click(button("Practice"));
    await read(practice!.items[0]!.prompt);
    expect(held[0]).toEqual(expect.arrayContaining([stage3Prediction.adaptiveFeedback.onSuccess, practice!.items[2]!.prompt]));
    for (const texts of held) expect(texts).toEqual(held[0]!);
  });
});

beforeEach(async () => {
  usePressClock();
  localStorage.clear();
  window.dispatchEvent(new Event("offline")); // Forgets that the last test got its connection back.
  await i18n.changeLanguage("en");
  fault = () => undefined;
  posts = [];
  senders = [];
  setAccessToken(tokenOf("u"));
  loads = [];
  limits = [];
  patches = [];
  preferences = async () => ({});
  globalThis.fetch = server as typeof fetch;
  // Retry delays (lib/retry.ts) and request timeouts are seconds long: run them in milliseconds.
  globalThis.setTimeout = ((fn: () => void, ms = 0) => real.setTimeout(fn, [500, 1000, 1500, 4000].includes(ms) ? 10 : ms)) as typeof setTimeout;
  AbortSignal.timeout = (ms) => {
    limits.push(ms);
    const c = new AbortController();
    real.setTimeout(() => c.abort(new DOMException("timeout", "TimeoutError")), ms >= 15_000 ? 800 : 30);
    return c.signal;
  };
  window.matchMedia = ((query: string) => ({ matches: query.includes("reduce"), addEventListener() {}, removeEventListener() {} })) as never;
});
afterEach(() => {
  cleanup();
  closeTab();
  restoreClock();
  globalThis.setTimeout = real.setTimeout;
});
afterAll(() => {
  setAccessToken(null);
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
    readFirst();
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
    await screen.findByText(AREA.spec.stage3Prediction.challengePrompt, { selector: "h2" });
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
    await screen.findByText(AREA.spec.stage3Prediction.challengePrompt, { selector: "h2" });
    expect(screen.getByRole("alert").textContent).toBe("Your prediction did not save. Check it once more to finish.");
    await answerArea();
    await press("Continue");
    await press("Finish module");
    await screen.findByText("Module complete");
  });
});

describe("LessonPage: answers the server does not have yet", () => {
  let offline: boolean;
  beforeEach(() => {
    offline = true;
    fault = () => (offline ? "500" : undefined);
  });
  const waiting = (userId = "u") => localStorage.getItem(`versado:unsaved:${userId}`);
  /** Every quiet retry is over and nothing more is coming. */
  const quiet = async () => {
    for (let n = -1; n !== posts.length; ) {
      n = posts.length;
      await act(() => new Promise<void>((r) => void real.setTimeout(r, 120)));
    }
  };
  const online = async () => {
    offline = false;
    await act(async () => void window.dispatchEvent(new Event("online")));
    await quiet();
  };
  const title = () => screen.findByText(AREA.spec.stage4Formalization.caption, { selector: "h2" });

  it("keep the gate passed when the app is closed offline and opened again", async () => {
    setup([AT_GATE]);
    open();
    await screen.findByText(AREA.spec.stage3Prediction.challengePrompt, { selector: "h2" });
    climb(1);
    fireEvent.click(button("Check my prediction")); // a miss first: attempts stay counted
    climb(2);
    fireEvent.click(button(/^Check/));
    cleanup(); // closed before any retry
    await quiet();
    expect(await stored()).toMatchObject({ predictionAttempts: 0, predictionCorrect: 0 });

    offline = false;
    open();
    await title();
    expect(await stored()).toMatchObject({ predictionAttempts: 2, predictionCorrect: 1 });
    expect(waiting()).toBeNull();
    await press("Finish module");
    await screen.findByText("Module complete");
  });

  it("keep the gate passed also while saving still fails", async () => {
    setup([AT_GATE]);
    open();
    await answerArea();
    cleanup();
    open();
    await title();
    expect((await stored()).predictionCorrect).toBe(0);
    offline = false;
    await press("Finish module");
    await screen.findByText("Module complete");
    expect(await stored()).toMatchObject({ predictionAttempts: 1, predictionCorrect: 1 });
  });

  it("go out once when the connection returns, without another press", async () => {
    setup([AT_GATE]);
    open();
    await answerArea();
    await press("Continue");
    await press("Finish module");
    await screen.findByRole("button", { name: "Try again" });
    cleanup();
    await quiet();
    posts = [];
    await online();
    expect(posts).toEqual([{ stage: 4, predictionAttempt: { correct: true, number: 1 }, completed: true }]);
    expect((await stored()).completedAt).not.toBeNull();
    expect(waiting()).toBeNull();
    await online();
    expect(posts).toHaveLength(1);
  });

  it("are never sent for another account, and wait for their own", async () => {
    setup([AT_GATE]);
    open();
    await answerArea();
    cleanup();
    await quiet();
    posts = [];
    senders = [];
    setAccessToken(tokenOf("someone-else"));
    await online();
    open();
    // Their own lesson, from the start.
    await screen.findByText(AREA.spec.stage1Anchoring.caption, { selector: "h2" });
    expect(posts).toEqual([]);
    cleanup();
    setAccessToken(tokenOf("u"));
    await online();
    expect(senders).toEqual(["u"]);
    expect((await stored()).predictionCorrect).toBe(1);
  });

  it("are not sent for an account that took over while they travelled", async () => {
    setup([AT_GATE]);
    const answered = globalThis.fetch;
    // The token has expired, and the session this browser renews is by now another person's.
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method !== "POST") return answered(input, init);
      senders.push(senderOf(init));
      return senderOf(init) === "u" ? json(401, {}) : answered(input, init);
    }) as typeof fetch;
    setUnauthorizedHandler(async () => {
      setAccessToken(tokenOf("someone-else"));
      return tokenOf("someone-else");
    });
    open();
    await answerArea();
    await quiet();
    setUnauthorizedHandler(null);
    expect(senders).not.toContain("someone-else");
    expect(waiting()).not.toBeNull();
  });

  it("survive a device that refuses to store them, for as long as the app is open", async () => {
    setup([AT_GATE]);
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    try {
      open();
      await answerArea();
      cleanup();
      offline = false;
      open();
      await title();
      expect((await stored()).predictionCorrect).toBe(1);
    } finally {
      Storage.prototype.setItem = setItem;
    }
  });

  it("ignores damaged storage", async () => {
    for (const bad of ["{", "null", "[1]", `{"lessons":{"${AREA.id}":{"stage":9}},"reviews":3}`]) {
      setup([AT_GATE]);
      localStorage.setItem("versado:unsaved:u", bad);
      open();
      await screen.findByText(AREA.spec.stage3Prediction.challengePrompt, { selector: "h2" });
      cleanup();
    }
    expect(posts).toEqual([]);
  });

  describe("after Finish is left on a slow connection", () => {
    const passed = { ...AT_GATE, stage: 4 as const, predictionAttempts: 1, predictionCorrect: 1 };
    const finishAndLeave = async () => {
      setup([passed]);
      open(AREA, { chapter: true });
      await press("Finish module");
      await waitFor(() => expect(posts).toHaveLength(1));
      fireEvent.click(button("Close lesson"));
    };
    const finished = (n: number) => screen.findByText(new RegExp(`${n} of \\d+`));

    it("the chapter shows the finished lesson", async () => {
      let arrive = () => {};
      const reply = new Promise<void>((r) => (arrive = r));
      const answered = globalThis.fetch;
      offline = false;
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method !== "POST") return answered(input, init);
        posts.push(JSON.parse(String(init.body)));
        await reply;
        return answered(input, init);
      }) as typeof fetch;
      await finishAndLeave();
      await act(() => new Promise<void>((r) => void real.setTimeout(r, 60)));
      arrive();
      await finished(1);
      expect(screen.queryByText(/is not saved yet/)).toBeNull();
    });

    it("the learner is told when it could not be saved, and the chapter catches up later", async () => {
      await finishAndLeave();
      expect((await screen.findAllByText(`"${AREA.title}" is not saved yet. It is kept on this device and will be sent when the connection works.`))).toHaveLength(1);
      await finished(0);
      await online();
      await finished(1);
    });

    it("the learner is told with the chapter when the save is still under way by then", async () => {
      const scaled = globalThis.setTimeout;
      globalThis.setTimeout = ((fn: () => void, ms = 0) => scaled(fn, ms === 5000 ? 50 : ms)) as typeof setTimeout;
      const answered = globalThis.fetch;
      let arrive = () => {};
      const reply = new Promise<void>((r) => (arrive = r));
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method !== "POST") return answered(input, init);
        posts.push(JSON.parse(String(init.body)));
        await reply;
        return answered(input, init);
      }) as typeof fetch;
      offline = false;
      await finishAndLeave();
      await screen.findByText(/is not saved yet/);
      await finished(0);
      arrive();
      await finished(1);
      await quiet();
      expect(screen.getAllByText(/is not saved yet/)).toHaveLength(1);
    });

    it("the learner is told when they leave after seeing it fail", async () => {
      setup([passed]);
      open(AREA, { chapter: true });
      await press("Finish module");
      await screen.findByRole("button", { name: "Try again" });
      expect(screen.queryByText(/is not saved yet/)).toBeNull();
      fireEvent.click(button("Close lesson"));
      await screen.findByText(/is not saved yet/);
    });
  });
});

describe("LessonPage: reload after each write", () => {
  const reopen = async (progress: Partial<ModuleProgress>) => {
    setup([{ ...AT_GATE, ...progress }]);
    open();
    await screen.findByRole("heading", { level: 2 });
  };

  it("after a stage-4 save without a right answer: Predict", async () => {
    await reopen({ stage: 4, predictionAttempts: 1 });
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(AREA.spec.stage3Prediction.challengePrompt);
    expect(button("Check my prediction").disabled).toBe(false);
  });

  it("after a saved miss: Predict", async () => {
    await reopen({ predictionAttempts: 1 });
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(AREA.spec.stage3Prediction.challengePrompt);
  });

  it("after a saved right answer, before Continue: the gate stays passed and Finish works", async () => {
    await reopen({ predictionAttempts: 1, predictionCorrect: 1 });
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(AREA.spec.stage4Formalization.caption);
    await press("Finish module");
    await screen.findByText("Module complete");
  });

  it("after completion: repeating the lesson does not move its scheduled check", async () => {
    const at = new Date(Date.now() - DAY / 2);
    await reopen({ stage: 4, predictionAttempts: 1, predictionCorrect: 1, completedAt: at, nextReviewAt: new Date(at.getTime() + DAY) });
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(AREA.spec.stage1Anchoring.caption);
    const before = await stored();
    await act(() => service.updateProgress("u", AREA.id, { stage: 4, completed: true, predictionAttempt: { correct: true, number: 2 } }));
    expect(await stored()).toMatchObject({ completedAt: before.completedAt, nextReviewAt: before.nextReviewAt });
  });
});

describe("LessonPage: coming back to unfinished work", () => {
  const heading = () => screen.getByRole("heading", { level: 2 }).textContent;
  const items = POINT.spec.practice!.items;
  const openPoint = async () => {
    const page = open(POINT);
    await screen.findByRole("heading", { level: 2 });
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
    for (let i = 1; i <= 3; i++) fireEvent.click(button("Next step"));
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
    await screen.findByText(AREA.spec.stage3Prediction.challengePrompt, { selector: "h2" });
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

describe("LessonPage: one control before both", () => {
  const SQUARE = math!.modules.find((m) => m.id === "math-binomial-square-01")!;
  const { first, prompt } = SQUARE.spec.stage2Exploration;
  const sliders = () => ["a", "b"].filter((name) => screen.queryByRole("slider", { name }));
  const board = () => document.querySelector("[data-board] svg")!.getAttribute("aria-label");

  it("offers b alone, then both from where the learner left it, then the gate", async () => {
    openAt(SQUARE, 2);
    await screen.findByText(first!.prompt, { selector: "h2" });
    expect(sliders()).toEqual(["b"]);
    expect(button("Move a control first").disabled).toBe(true);
    const start = board();
    fireEvent.click(button("Increase b"));
    const moved = board();
    expect(moved).not.toBe(start);

    await press("Continue");
    expect(screen.getByText(prompt, { selector: "h2" })).toBeTruthy();
    expect(sliders()).toEqual(["a", "b"]);
    expect(board()).toBe(moved);
    expect(button("Continue").disabled).toBe(false); // They have explored: more is their choice.

    await press("Continue");
    await screen.findByText(SQUARE.spec.stage3Prediction.challengePrompt, { selector: "h2" });
  });

  it("opens with both when coming back from the gate", async () => {
    openAt(SQUARE, 3);
    await press("Explore again");
    expect(screen.getByText(prompt, { selector: "h2" })).toBeTruthy();
    expect(sliders()).toEqual(["a", "b"]);
  });
});

describe("LessonPage: carrying an arrow while exploring", () => {
  for (const id of ["math-vector-01", "math-vector-sum-01"]) {
    it(`${id}: a carry is a move, so Continue opens`, async () => {
      openAt(math!.modules.find((m) => m.id === id)!, 2);
      const bead = await screen.findByRole("button", { name: /^Carry this arrow/ });
      expect(button("Move a control first").disabled).toBe(true);
      fireEvent.keyDown(bead, { key: "Enter" });
      expect(button("Continue").disabled).toBe(false);
    });
  }
});

describe("LessonPage: loading over a bad connection", () => {
  const caption = () => screen.findByText(AREA.spec.stage1Anchoring.caption, { selector: "h2" });

  it("says so after 15 seconds, and Retry loads the same lesson on the same page", async () => {
    setup();
    loads = [hang, hang];
    open();
    expect(await screen.findByRole("button", { name: "Close lesson" })).toBeTruthy();
    const said = await screen.findByRole("alert");
    expect(said.textContent).toContain("We couldn't load this module");
    expect(limits[0]).toBe(15_000);

    await press("Try again");
    expect(screen.queryByRole("alert")).toBeNull(); // trying, not failed
    await screen.findByRole("alert"); // the second try took too long as well
    const address = window.location.pathname;
    await press("Try again");
    await caption();
    expect(window.location.pathname).toBe(address);
    fireEvent.click(button("Close lesson"));
    await screen.findByText(`at ${chapterPath(AREA.trackId, AREA.chapterId)}`);
  });

  it("offers Retry at once when there is no connection, and none for a locked lesson", async () => {
    setup();
    loads = [() => Promise.reject(new TypeError("Failed to fetch"))];
    open();
    await press("Try again");
    await caption();
    cleanup();
    open(POINT); // opens after the first lesson
    await screen.findByText("This module is locked");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("opens by itself when the connection returns, and never restarts a lesson that is open", async () => {
    setup();
    loads = [() => Promise.reject(new TypeError("Failed to fetch"))];
    open();
    await screen.findByRole("button", { name: "Try again" });
    act(() => void window.dispatchEvent(new Event("online")));
    await caption();
    const board = document.querySelector("svg");
    act(() => void window.dispatchEvent(new Event("online")));
    expect(document.querySelector("svg")).toBe(board);
  });

  it("ignores a reply that arrives after the learner tried again", async () => {
    setup();
    const late: ((r: Response) => void)[] = [];
    const slow = () => new Promise<Response>((r) => late.push(r)); // deaf to the abort
    loads = [slow, slow];
    open();
    await screen.findByRole("alert");
    const reply = async () => json(200, { module: { ...(await service.getModule("u", AREA.id)), title: "late" } });
    await act(async () => late[0]!(await reply()));
    expect(screen.getByRole("alert")).toBeTruthy(); // the message stays until the learner moves on
    await press("Try again");
    await waitFor(() => expect(late).toHaveLength(2));
    await act(async () => late[1]!(json(200, { module: await service.getModule("u", AREA.id) })));
    await caption();
    expect(screen.getByRole("heading", { level: 1, name: AREA.title })).toBeTruthy();
    expect(screen.queryByText("late")).toBeNull();
  });
});

describe("LessonPage: Back", () => {
  const CHAPTER = chapterPath(AREA.trackId, AREA.chapterId);
  const TRACK = trackPath(AREA.trackId);
  const at = (path: string) => screen.findByText(`at ${path}`);
  const go = (path: string) => act(() => router.navigate(path));
  const back = () => act(async () => window.history.back());
  const inLesson = (text = AREA.spec.stage3Prediction.challengePrompt) => screen.findByText(text, { selector: "h2" });
  const finish = async () => {
    await answerArea();
    await press("Continue");
    await press("Finish module");
    await screen.findByText("Module complete");
    await press("Back to track");
  };

  for (const [name, leave] of [
    ["X", async () => void fireEvent.click(button("Close lesson"))],
    ["a double tap on X", async () => {
      const close = button("Close lesson");
      fireEvent.click(close);
      fireEvent.click(close);
    }],
    ["Finish", finish],
  ] as const) {
    it(`after ${name}, leads to the page before the chapter`, async () => {
      setup([AT_GATE]);
      open(AREA, { from: "/" });
      await go(TRACK);
      await go(CHAPTER);
      await go(lessonPath(AREA));
      await inLesson();
      await leave();
      await at(CHAPTER);
      await back();
      await at(TRACK);
    });
  }

  it("after a lesson opened from the hub, goes to the chapter and then the hub", async () => {
    for (const close of [true, false]) {
      setup([AT_GATE]);
      open(AREA, { from: "/" });
      await go(lessonPath(AREA));
      await inLesson();
      if (close) fireEvent.click(button("Close lesson"));
      else await back(); // the phone's own Back, in the middle of the lesson
      await at(CHAPTER);
      await back();
      await at("/");
      cleanup();
    }
  });

  describe("a lesson opened from its chapter", () => {
    const START = /^(Start|Continue)$/;
    beforeEach(async () => {
      clearCachedUserData(); // Every test is another learner.
      await LessonFile.preload();
    });
    /** Counts the times the server is asked for one lesson. */
    const lessonReads = () => {
      let reads = 0;
      const answer = async () => {
        reads++;
        return json(200, { module: await service.getModule("u", AREA.id) });
      };
      loads.push(...Array.from({ length: 5 }, () => answer));
      return () => reads;
    };

    it("is there at once, at the stage it was left, and Back shows the chapter at once", async () => {
      setup([AT_GATE]);
      const reads = lessonReads();
      open(AREA, { from: CHAPTER, chapter: true });
      await press(START);
      expect(screen.getByText(AREA.spec.stage3Prediction.challengePrompt, { selector: "h2" })).toBeTruthy();
      expect(reads()).toBe(0);
      climb(1);
      fireEvent.click(button("Check my prediction")); // a miss
      await waitFor(async () => expect((await stored()).predictionAttempts).toBe(1));
      fireEvent.click(button("Close lesson"));
      await waitFor(() => expect(window.location.pathname).toBe(CHAPTER));
      expect(screen.queryByRole("status")).toBeNull();
      expect(screen.getByText(AREA.title)).toBeTruthy();
      // Opened again before the chapter has heard from the server: the miss just made must not be forgotten.
      fireEvent.click(button(START));
      await inLesson();
      climb(1);
      fireEvent.click(button("Check my prediction"));
      await waitFor(async () => expect((await stored()).predictionAttempts).toBe(2));
    });

    it("is asked for again when the chapter has been on screen for long", async () => {
      setup([AT_GATE]);
      const reads = lessonReads();
      open(AREA, { from: CHAPTER, chapter: true });
      await screen.findByRole("button", { name: START });
      const later = Date.now;
      Date.now = () => later() + 6 * 60_000;
      await press(START);
      await inLesson();
      expect(reads()).toBe(1);
    });

    it("goes into the history once when it is tapped twice before it shows", async () => {
      setup([AT_GATE]);
      open(AREA, { from: CHAPTER, chapter: true });
      const start = await screen.findByRole("button", { name: START });
      await act(async () => {
        start.click();
        for (let i = 0; i < 50 && window.location.pathname === CHAPTER; i++) await Promise.resolve();
        expect(window.location.pathname).toBe(lessonPath(AREA));
        expect(start.isConnected).toBe(true); // The chapter is still on screen.
        start.click();
      });
      await inLesson();
      expect(window.history.state.idx).toBe(1);
      fireEvent.click(button("Close lesson"));
      await waitFor(() => expect(window.location.pathname).toBe(CHAPTER));
    });

    it("catches up when the connection returns, if Back found none", async () => {
      setup([{ moduleId: AREA.id, stage: 2 }]);
      open(AREA, { from: CHAPTER, chapter: true });
      await press(START);
      const read = service.getTrack.bind(service);
      let refused = 0;
      service.getTrack = async () => (refused++, Promise.reject(new LearningError("not_found", "no connection")));
      fireEvent.click(button("Close lesson"));
      await waitFor(() => expect(window.location.pathname).toBe(CHAPTER));
      await waitFor(() => expect(refused).toBeGreaterThan(0));
      await act(async () => {});
      expect(screen.getByText(AREA.title)).toBeTruthy(); // As it was, rather than an error.
      // Meanwhile it was finished on another device.
      await repos.progress.save({ ...(await stored()), stage: 4, completedAt: new Date() });
      service.getTrack = read;
      window.dispatchEvent(new Event("online"));
      expect(await screen.findByText(/1 of \d+/)).toBeTruthy();
    });

    it("leaves a chapter that waits for the server once the lesson is finished", async () => {
      setup([{ ...AT_GATE, stage: 4, predictionAttempts: 1, predictionCorrect: 1 }]);
      open(AREA, { from: CHAPTER, chapter: true });
      await press(START);
      await press("Finish module");
      await screen.findByText("Module complete");
      let answer = () => {};
      const read = service.getTrack.bind(service);
      service.getTrack = (...of) => new Promise<void>((go) => (answer = go)).then(() => read(...of));
      await press("Back to track");
      await waitFor(() => expect(window.location.pathname).toBe(CHAPTER));
      // Not the lesson just finished as the one to do next.
      expect(screen.getByRole("status")).toBeTruthy();
      expect(screen.queryByRole("button", { name: START })).toBeNull();
      answer();
      expect(await screen.findByText(/1 of \d+/)).toBeTruthy();
    });
  });

  it("during a lesson goes to the chapter, also from a direct link, and keeps the stage", async () => {
    for (const from of [lessonPath(AREA), `/learn/${AREA.id}`]) {
      setup([{ moduleId: AREA.id, stage: 2 }]);
      open(AREA, { from });
      await inLesson(AREA.spec.stage2Exploration.prompt);
      expect(window.location.pathname).toBe(lessonPath(AREA));
      climb(1);
      await press("Continue");
      await waitFor(async () => expect((await stored()).stage).toBe(3));
      await back();
      await at(CHAPTER);
      await go(lessonPath(AREA));
      await inLesson();
      fireEvent.click(button("Close lesson"));
      await at(CHAPTER);
      expect(window.history.state.idx).toBe(0); // nothing of the lesson is left under it
      cleanup();
    }
  });

  it("does not stack the chapter again when the lesson is reloaded", async () => {
    setup([AT_GATE]);
    open(AREA, { from: "/" });
    await go(lessonPath(AREA));
    await inLesson();
    expect(window.history.state.idx).toBe(2); // hub, chapter, lesson
    cleanup();
    router = reloadTab();
    show();
    await inLesson();
    expect(window.history.state.idx).toBe(2); // hub, chapter, lesson
    fireEvent.click(button("Close lesson"));
    await at(CHAPTER);
    await back();
    await at("/");
  });

  it("never falls into the closed lesson in a browser that cannot say what is below", async () => {
    setup([AT_GATE]);
    open(AREA, { from: "/", modern: false });
    await go(CHAPTER);
    await go(lessonPath(AREA));
    await inLesson();
    fireEvent.click(button("Close lesson"));
    await at(CHAPTER);
    await back();
    expect(screen.queryByRole("button", { name: "Close lesson" })).toBeNull();
  });
});

describe("LessonPage: double taps", () => {
  const heading = () => screen.getByRole("heading", { level: 2 }).textContent;
  const { challengePrompt, adaptiveFeedback } = AREA.spec.stage3Prediction;

  it("on Continue shows the question and answers nothing", async () => {
    openAt(AREA, 2);
    await screen.findByText(AREA.spec.stage2Exploration.prompt, { selector: "h2" });
    climb(1);
    doubleTap("Continue");
    expect(heading()).toBe(challengePrompt);
    await waitFor(async () => expect((await stored()).stage).toBe(3));
    expect((await stored()).predictionAttempts).toBe(0);
    expect(posts.filter((b) => b.predictionAttempt)).toEqual([]);
  });

  it("on a right Check leaves the explanation and the reveal on screen", async () => {
    setup([AT_GATE]);
    open();
    await screen.findByText(challengePrompt, { selector: "h2" });
    climb(3);
    doubleTap("Check my prediction");
    expect(heading()).toBe(adaptiveFeedback.onSuccess);
    fireEvent.click(button("Continue")); // once read, it moves on
    expect(heading()).toBe(AREA.spec.stage4Formalization.caption);
  });

  it("on a held Enter key stops at the question too", async () => {
    openAt(AREA, 2);
    await screen.findByText(AREA.spec.stage2Exploration.prompt, { selector: "h2" });
    climb(1);
    const primary = button("Continue");
    const now = Date.now;
    let held = 0;
    Date.now = () => now() + held;
    for (let i = 0; i < 40; i++, held += 33) fireEvent.click(primary); // a button clicks on every repeat
    expect(heading()).toBe(challengePrompt);
    expect(posts.filter((b) => b.predictionAttempt)).toEqual([]);
  });

  it("on Next in practice does not answer the next item, and on Check does not skip the result", async () => {
    const { items } = POINT.spec.practice!;
    localStorage.setItem("versado:practice:u", JSON.stringify({ [POINT.id]: 1 }));
    openAt(POINT, 4);
    await screen.findByText(items[1]!.prompt, { selector: "h2" });
    const y = POINT.spec.stage2Exploration.controls.find((c) => c.variableName === "y")!.label;
    for (let i = 0; i < 3; i++) fireEvent.keyDown(rail(y), { key: "ArrowDown" });
    doubleTap("Check my prediction");
    expect(heading()).toBe(i18n.t("learn:practice.correct"));
    expect(screen.getByRole("heading", { level: 2 }).lang).toBe(""); // The app's own words, not the lesson's English.
    doubleTap(i18n.t("learn:practice.next"));
    expect(heading()).toBe(items[2]!.prompt);
  });

  it("still takes an untouched starting value as the answer, when it is chosen on purpose", async () => {
    setup([AT_GATE]);
    open();
    await screen.findByText(challengePrompt, { selector: "h2" });
    const check = button("Check my prediction");
    expect(check.disabled).toBe(false);
    expect(check.getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(check);
    await waitFor(async () => expect((await stored()).predictionAttempts).toBe(1));
    expect(heading()).not.toBe(challengePrompt);
  });
});

describe("LessonPage: demonstrations and reduced motion", () => {
  const raf = { request: globalThis.requestAnimationFrame, cancel: globalThis.cancelAnimationFrame, now: performance.now };
  let frames: Map<number, FrameRequestCallback>;
  let clock: number;
  let reduced: boolean;
  let listeners: Set<() => void>;

  beforeEach(() => {
    frames = new Map();
    clock = 0;
    let id = 0;
    globalThis.requestAnimationFrame = (fn) => (frames.set(++id, fn), id);
    globalThis.cancelAnimationFrame = (n) => void frames.delete(n);
    performance.now = () => clock;
    listeners = new Set();
    reduced = false;
    window.matchMedia = ((query: string) => ({
      get matches() {
        return query.includes("reduce") && reduced;
      },
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    })) as never;
  });
  afterEach(() => {
    cleanup();
    globalThis.requestAnimationFrame = raf.request;
    globalThis.cancelAnimationFrame = raf.cancel;
    performance.now = raf.now;
  });

  /** Let the clock run in 50 ms frames. */
  const play = (seconds: number) =>
    act(() => {
      for (let i = 0; i < seconds * 20; i++) {
        clock += 50;
        const due = [...frames.values()];
        frames.clear();
        due.forEach((fn) => fn(clock));
      }
    });
  const setReduced = (on: boolean) =>
    act(() => {
      reduced = on;
      listeners.forEach((fn) => fn());
    });
  const board = () => [...document.querySelectorAll("svg")].map((svg) => svg.outerHTML).sort((a, b) => b.length - a.length)[0]!;
  const heading = () => screen.getByRole("heading", { level: 2 }).textContent;
  const start = async (module = AREA) => {
    open(module);
    await screen.findByRole("heading", { level: 2 });
  };
  const has = (name: RegExp | string) => screen.queryByRole("button", { name }) !== null;
  const SECONDS = AREA.spec.stage1Anchoring.durationSeconds;
  const GUIDED = [
    { moduleId: AREA.id, stage: 4 as const, predictionCorrect: 1, completedAt: new Date() },
    { moduleId: POINT.id, stage: 4 as const, predictionAttempts: 1, predictionCorrect: 1 },
  ];

  it("plays the opening once through before Continue, and Replay plays it again without locking Continue", async () => {
    setup();
    await start();
    expect(button("Continue").disabled).toBe(true);
    play(SECONDS / 2);
    expect(button("Continue").disabled).toBe(true);
    play(SECONDS / 2 + 1);
    expect(button("Continue").disabled).toBe(false);
    const end = board();
    fireEvent.click(button("Replay"));
    expect(board() === end).toBe(false);
    expect(button("Continue").disabled).toBe(false);
    play(SECONDS + 1);
    expect(board() === end).toBe(true);
  });

  it("steps through still frames with reduced motion, each one different, with Replay only when it does something", async () => {
    reduced = true;
    setup();
    await start();
    const seen = [board()];
    expect(has("Replay")).toBe(false); // already on the first frame
    for (let i = 1; i <= 3; i++) {
      const next = button("Next step");
      next.focus();
      fireEvent.click(next);
      seen.push(board());
      expect(has("Replay")).toBe(true);
    }
    expect(new Set(seen).size).toBe(4);
    expect(frames.size).toBe(0); // nothing moves by itself
    // The same button becomes Continue, so the keyboard focus is still on the next action.
    expect(document.activeElement === button("Continue")).toBe(true);

    button("Replay").focus();
    fireEvent.click(button("Replay"));
    expect(board() === seen[0]).toBe(true);
    expect(has("Replay")).toBe(false);
    act(() => [...frames.values()].forEach((fn) => fn(clock)));
    expect(document.activeElement === button("Next step")).toBe(true);
  });

  it("shows something new at every step, in every published lesson", async () => {
    reduced = true;
    const published = courses.flatMap((c) => c.modules).filter((m) => m.status === "published");
    setup(published.map((m) => ({ moduleId: m.id, stage: 4, predictionAttempts: 1, predictionCorrect: 1, completedAt: new Date() })));
    for (const module of published) {
      await start(module);
      fireEvent.click(button("Replay")); // seen before, so it opened on its last frame
      let frame = board();
      let steps = 0;
      for (; has("Next step"); steps++) {
        fireEvent.click(button("Next step"));
        expect([module.id, steps, board() === frame]).toEqual([module.id, steps, false]);
        frame = board();
      }
      expect(steps).toBeGreaterThan(0);
      expect(steps).toBeLessThanOrEqual(3);
      cleanup();
    }
  }, 60_000);

  it("carries on from the same point when the motion setting changes midway", async () => {
    setup();
    await start();
    play(SECONDS * 0.6);
    setReduced(true);
    expect(has("Next step")).toBe(true);
    const still = board();
    play(SECONDS);
    expect(board() === still).toBe(true);
    fireEvent.click(button("Next step"));

    setReduced(false);
    expect(button("Continue").disabled).toBe(true);
    play(SECONDS / 3 + 1);
    expect(button("Continue").disabled).toBe(false);
    setReduced(true); // seen to the end: not asked to step through it again
    expect(button("Continue").disabled).toBe(false);
  });

  it("waits while the app is in the background instead of jumping to the end", async () => {
    setup();
    await start();
    play(1);
    clock += 60_000; // no frames while hidden
    play(1);
    expect(button("Continue").disabled).toBe(true);
    play(SECONDS);
    expect(button("Continue").disabled).toBe(false);
  });

  it("lets a learner who saw the opening before skip it, but not the prediction", async () => {
    setup([{ moduleId: AREA.id, stage: 4, predictionAttempts: 1, predictionCorrect: 1, completedAt: new Date() }]);
    await start();
    expect(heading()).toBe(AREA.spec.stage1Anchoring.caption);
    const first = board();
    expect(button("Continue").disabled).toBe(false);
    play(2);
    expect(board() === first).toBe(false); // it still plays
    fireEvent.click(button("Continue"));
    expect(heading()).toBe(AREA.spec.stage2Exploration.prompt);
    climb(1);
    play(1);
    fireEvent.click(button("Continue"));
    expect(heading()).toBe(AREA.spec.stage3Prediction.challengePrompt);
    expect(has("Check my prediction")).toBe(true);
    expect(has("Continue")).toBe(false);
  });

  it("gives the guided practice item the same steps and Replay", async () => {
    reduced = true;
    setup(GUIDED);
    await start(POINT);
    fireEvent.click(button("Practice"));
    const seen = [board()];
    expect(has("Replay")).toBe(false);
    for (let i = 1; i <= 3; i++) {
      fireEvent.click(button("Next step"));
      seen.push(board());
    }
    expect(new Set(seen).size).toBe(4);
    fireEvent.click(button("Replay"));
    expect(board() === seen[0]).toBe(true);
    setReduced(false);
    expect(button("Continue").disabled).toBe(false);
    play(5);
    expect(board() === seen[3]).toBe(true);
  });
});

describe("LessonPage: sound and haptics", () => {
  beforeEach(plugIn);
  afterEach(() => {
    cleanup();
    unplug();
  });
  const settle = () => act(() => new Promise<void>((r) => void real.setTimeout(r, 40)));
  const heard = async () => {
    await settle();
    return [sounds.splice(0), vibrations.splice(0)];
  };
  const CORRECT = [10, 50, 20];
  const MISS = [20];
  const COMPLETE = [10, 60, 10, 60, 30];

  /** Miss, hit and finish the area lesson; what each of them made, and said on screen. */
  const run = async () => {
    setup([AT_GATE]);
    open();
    await screen.findByText(AREA.spec.stage3Prediction.challengePrompt, { selector: "h2" });
    await settle(); // preferences are in
    fireEvent.pointerDown(document.body);
    await heard();
    const text = () => screen.getByRole("heading", { level: 2 }).textContent;
    climb(1);
    await heard();
    fireEvent.click(button("Check my prediction"));
    const miss = await heard();
    expect(text()).not.toBe(AREA.spec.stage3Prediction.challengePrompt);
    climb(2);
    await heard();
    fireEvent.click(button(/^Check/));
    const hit = await heard();
    expect(text()).toBe(AREA.spec.stage3Prediction.adaptiveFeedback.onSuccess);
    await press("Continue");
    await press("Finish module");
    await screen.findByText("Module complete");
    return { miss, hit, done: await heard() };
  };

  describe("on a board that runs the answer", () => {
    const programming = courses.find((c) => c.track.id === "programming")!;
    const VARIABLE = programming.modules.find((m) => m.id === "py-variable-01")!; // prints 8
    const TYPES = programming.modules.find((m) => m.id === "py-types-01")!; // prints 52
    /** Let time pass while the board moves; `act` would hold on until it stopped. */
    const watch = (ms: number) => {
      const until = performance.now() + ms;
      return waitFor(() => expect(performance.now()).toBeGreaterThanOrEqual(until), { interval: 10 });
    };
    const heading = () => screen.getByRole("heading", { level: 2 }).textContent;
    const primary = () => {
      const footer = document.querySelector("footer")!;
      return footer.querySelector<HTMLButtonElement>("button:last-of-type")!;
    };
    const pick = async (module: LearningModule, label: string, progress: Partial<ModuleProgress> = { stage: 3 }) => {
      const done = programming.modules.filter((m) => m.id !== module.id).map((m) => ({ moduleId: m.id, stage: 4 as const, predictionCorrect: 1, completedAt: new Date() }));
      setup([{ moduleId: module.id, ...progress }, ...done]);
      posts = [];
      open(module);
      await screen.findByRole("radio", { name: label });
      await settle();
      fireEvent.pointerDown(document.body);
      await heard();
      fireEvent.click(screen.getByRole("radio", { name: label }));
      await heard();
    };
    const verdicts = () => sounds.filter((s) => ["correct", "miss", "complete"].includes(s));

    beforeEach(() => {
      window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as never;
    });

    for (const [module, right, wrong, kind] of [
      [VARIABLE, "8", "3", "first"],
      [TYPES, "52", "7", "numeric"],
    ] as const) {
      const { challengePrompt, adaptiveFeedback } = module.spec.stage3Prediction;

      it(`${module.interactive}: text, button and sound arrive together when the run ends`, async () => {
        for (const [label, said, next, sound] of [
          [wrong, adaptiveFeedback.byKind![kind]!, "Check again", "miss"],
          [right, adaptiveFeedback.onSuccess, "Continue", "correct"],
        ] as const) {
          await pick(module, label);
          const check = button("Check my prediction");
          check.focus();
          fireEvent.click(check);
          await watch(300);
          // Running: the question stays, and nothing gives the result away or can be changed.
          expect(heading()).toBe(challengePrompt);
          expect(primary().textContent).toBe("Check my prediction");
          expect(primary().getAttribute("aria-disabled")).toBe("true");
          expect(document.activeElement === primary()).toBe(true);
          expect(screen.getAllByRole("radio").every((r) => (r as HTMLButtonElement).disabled)).toBe(true);
          expect(verdicts()).toEqual([]);
          readFirst();
          fireEvent.click(primary());
          expect(posts.filter((b) => b.predictionAttempt)).toHaveLength(1);

          await waitFor(() => expect(heading()).toBe(said));
          expect(primary().textContent).toBe(next);
          await waitFor(() => expect(verdicts()).toEqual([sound]), { timeout: 60 });
          expect(document.activeElement === primary()).toBe(true);
          cleanup();
        }
      });
    }

    it("shows the result right away with reduced motion", async () => {
      window.matchMedia = ((query: string) => ({ matches: query.includes("reduce"), addEventListener() {}, removeEventListener() {} })) as never;
      await pick(VARIABLE, "8");
      fireEvent.click(button("Check my prediction"));
      expect(heading()).toBe(VARIABLE.spec.stage3Prediction.adaptiveFeedback.onSuccess);
      expect(primary().textContent).toBe("Continue");
      await settle();
      expect(verdicts()).toEqual(["correct"]);
    });

    it("drops a result still waiting when the learner leaves", async () => {
      for (const leave of [() => fireEvent.click(button("Close lesson")), () => fireEvent.click(button("Explore again"))]) {
        await pick(VARIABLE, "8");
        fireEvent.click(button("Check my prediction"));
        await watch(300);
        leave();
        await watch(1500);
        expect(verdicts()).toEqual([]);
        cleanup();
      }
    });
  });

  it("gives a miss, a hit and a completion one cue each, all different", async () => {
    expect(await run()).toEqual({ miss: [["miss"], [MISS]], hit: [["correct"], [CORRECT]], done: [["complete"], [COMPLETE]] });
  });

  it("respects sound and haptics separately", async () => {
    preferences = async () => ({ soundFeedback: false, hapticFeedback: true });
    expect(await run()).toEqual({ miss: [[], [MISS]], hit: [[], [CORRECT]], done: [[], [COMPLETE]] });
    cleanup();
    preferences = async () => ({ soundFeedback: true, hapticFeedback: false });
    expect(await run()).toEqual({ miss: [["miss"], []], hit: [["correct"], []], done: [["complete"], []] });
    cleanup();
    preferences = async () => ({ soundFeedback: false, hapticFeedback: false });
    expect(await run()).toEqual({ miss: [[], []], hit: [[], []], done: [[], []] });
  });

  it("stays silent while the preferences are unknown, and when they cannot be read", async () => {
    const silent = { miss: [[], []], hit: [[], []], done: [[], []] };
    preferences = () => new Promise(() => {});
    expect(await run()).toEqual(silent);
    cleanup();
    preferences = () => Promise.reject(new Error("offline"));
    expect(await run()).toEqual(silent);
  });

  it("works with the speaker and the motor refusing, or missing", async () => {
    device.broken = true;
    await run();
    cleanup();
    unplug();
    await run();
  });

  it("has no completion cue for a Finish that was not saved, and one for the try that was", async () => {
    setup([{ ...AT_GATE, stage: 4, predictionAttempts: 1, predictionCorrect: 1 }]);
    fault = () => "500";
    open();
    await settle();
    await press("Finish module");
    await screen.findByRole("alert");
    expect(await heard()).toEqual([[], []]);
    fault = () => undefined;
    const retry = button("Try again");
    fireEvent.click(retry);
    fireEvent.click(retry);
    await screen.findByText("Module complete");
    expect(await heard()).toEqual([["complete"], [COMPLETE]]);
  });

  it("keeps the header toggle's choice when a slower answer brings the old preference", async () => {
    let answer!: (p: { soundFeedback: boolean; hapticFeedback: boolean }) => void;
    preferences = () => new Promise((r) => (answer ??= r));
    setup([AT_GATE]);
    open();
    const toggle = await screen.findByRole("button", { name: "Sound effects" });
    const before = toggle.getAttribute("aria-pressed");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).not.toBe(before);
    await act(async () => answer({ soundFeedback: before === "true", hapticFeedback: true }));
    await settle();
    expect(toggle.getAttribute("aria-pressed")).not.toBe(before);
    expect(patches).toEqual([{ soundFeedback: before !== "true" }]);
  });
});
