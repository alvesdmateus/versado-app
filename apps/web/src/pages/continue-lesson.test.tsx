import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RouterProvider } from "react-router";
import type { PublicProfile } from "@versado/auth";
import {
  createMemoryLearningRepositories,
  createModuleProgress,
  LearningService,
  type LearningChapter,
  type LearningModule,
  type LearningTrack,
  type ModuleProgress,
} from "@versado/core";
import i18n from "@/i18n";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { LessonPage as LessonFile } from "@/components/learning/lesson-file";
import { setAccessToken } from "@/lib/api-client";
import { chapterPath, lessonPath, trackPath } from "@/lib/learn-routes";
import { clearCachedUserData } from "@/lib/signed-out";
import { tokenOf } from "@/__tests__/access-token";
import { closeTab, openTab, reloadTab } from "@/__tests__/browser-history";
import { readFirst, restoreClock, usePressClock } from "@/__tests__/press-clock";
import { ChapterPage } from "./ChapterPage";
import { LearnHubPage } from "./LearnHubPage";
import { LessonPage } from "./LessonPage";
import { TrackPage } from "./TrackPage";

configure({ asyncUtilTimeout: 4500 });

/** Continue on Learn and on the course page, with the real pages, the real lessons and a real LearningService. */
type Course = { track: LearningTrack; chapters: LearningChapter[]; modules: LearningModule[] };
// A variable keeps the API's sources out of the web type check.
const contentPath = "../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => Course[] };
const math = loadLearningContent().find((c) => c.track.id === "mathematics")!;
const AREA = math.modules.find((m) => m.id === "math-area-product-01")!; // gate: height 4
delete AREA.spec.practice; // Finish comes right after the formula.
const START = /^(Start|Continue)$/;
const CHAPTER = chapterPath(AREA.trackId, AREA.chapterId);

const real = { fetch: globalThis.fetch, matchMedia: window.matchMedia, scrollTo: window.scrollTo, rects: SVGElement.prototype.getClientRects };
/** Deleting it would leave every later test file without a scroll position. */
const scrollY = Object.getOwnPropertyDescriptor(window, "scrollY")!;
let service: LearningService;
let repos: ReturnType<typeof createMemoryLearningRepositories>;
/** Times the server was asked for one lesson. */
let lessonReads: number;
/** Answers to a course read wait for this. */
let trackAnswer: Promise<void>;
let reduced: boolean;
let scrolledTo: number[];
let router: ReturnType<typeof openTab>;

const json = (body: unknown) => new Response(JSON.stringify(body));
const stored = () => repos.progress.find("u", AREA.id) as Promise<ModuleProgress>;

async function server(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const path = new URL(String(input), "http://localhost").pathname;
  if (path === "/api/learn/tracks") return json({ tracks: await service.listTracks("u") });
  if (path === "/api/learn/reviews/due") return json(await service.getReviewQueue("u"));
  if (path === `/api/learn/tracks/${AREA.trackId}`) {
    const answer = json(await service.getTrack("u", AREA.trackId));
    await trackAnswer;
    return answer;
  }
  const [, id, write] = path.match(/^\/api\/learn\/modules\/([^/]+)(\/progress)?$/) ?? [];
  if (id && write) return json({ progress: await service.updateProgress("u", id, JSON.parse(String(init!.body))) });
  if (id) {
    lessonReads++;
    return json({ module: await service.getModule("u", id) });
  }
  return json({ activeLearningTrackId: AREA.trackId });
}

const show = () =>
  render(
    <AuthContext.Provider value={{ user: { id: "u" } as PublicProfile, isAuthenticated: true, isLoading: false } as AuthContextValue}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </AuthContext.Provider>
  );

/** The page at `path`, with the first lesson at `stage`. */
async function open(path: string, stage: 1 | 2 | 3 | 4 = 3) {
  const progress = { ...createModuleProgress("u", AREA.id), stage, ...(stage === 4 && { predictionAttempts: 1, predictionCorrect: 1 }) };
  repos = createMemoryLearningRepositories({ tracks: [math.track], chapters: math.chapters, modules: math.modules, progress: [progress] });
  service = new LearningService(repos);
  router = openTab(
    [
      { path: "/", element: <LearnHubPage /> },
      { path: "/tracks/:trackId", element: <TrackPage /> },
      { path: "/tracks/:trackId/chapters/:chapterId", element: <ChapterPage /> },
      { path: "/tracks/:trackId/chapters/:chapterId/lessons/:lessonId", element: <LessonPage /> },
    ],
    path
  );
  show();
  await screen.findByRole("button", { name: START });
}

const button = (name: RegExp | string) => {
  readFirst();
  return screen.getByRole("button", { name });
};
// Yes or no: a failed `expect` of an element prints the whole page, which takes a minute.
const shown = (element: Element | null) => element !== null;
const onStart = () => document.activeElement === button(START);
const back = () => act(async () => window.history.back());
const arrive = (path: string) => waitFor(() => expect(window.location.pathname).toBe(path));
const gate = () => screen.findByText(AREA.spec.stage3Prediction.challengePrompt, { selector: "h2" });

beforeEach(async () => {
  clearCachedUserData(); // Every test is another learner.
  usePressClock();
  localStorage.clear();
  window.dispatchEvent(new Event("offline"));
  await i18n.changeLanguage("en");
  setAccessToken(tokenOf("u"));
  lessonReads = 0;
  trackAnswer = Promise.resolve();
  reduced = true;
  scrolledTo = [];
  globalThis.fetch = server as typeof fetch;
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes("reduce"), addEventListener() {}, removeEventListener() {} })) as never;
  window.scrollTo = ((_x: number, y: number) => scrolledTo.push(y)) as unknown as typeof window.scrollTo;
  SVGElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList; // happy-dom has no layout.
  await LessonFile.preload();
});
afterEach(() => {
  cleanup();
  closeTab();
  restoreClock();
  Reflect.deleteProperty(document, "startViewTransition");
  Object.defineProperty(window, "scrollY", scrollY);
});
afterAll(() => {
  setAccessToken(null);
  globalThis.fetch = real.fetch;
  window.matchMedia = real.matchMedia;
  window.scrollTo = real.scrollTo;
  SVGElement.prototype.getClientRects = real.rects;
});

for (const [page, origin] of [
  ["Learn", "/"],
  ["the course page", trackPath(AREA.trackId)],
] as const) {
  describe(`Continue on ${page}`, () => {
    it("opens the lesson at once, and Back returns to the button and the place on the page", async () => {
      await open(origin);
      Object.defineProperty(window, "scrollY", { value: 180, configurable: true });
      fireEvent.click(button(START));
      await gate();
      expect(lessonReads).toBe(0);
      trackAnswer = new Promise(() => {}); // The page does not wait for the server.
      await back();
      await arrive(origin);
      expect(shown(screen.queryByRole("status"))).toBe(false);
      expect(onStart()).toBe(true);
      expect(scrolledTo).toEqual([180]);
    });

    it("leaves Close leading to the chapter, and Back from there to the page", async () => {
      await open(origin);
      fireEvent.click(button(START));
      await gate();
      fireEvent.click(button("Close lesson"));
      await arrive(CHAPTER);
      await screen.findByRole("heading", { level: 1, name: "Algebra" });
      expect(window.history.state.idx).toBe(1); // In place of the lesson.
      await back();
      await arrive(origin);
      await waitFor(() => expect(onStart()).toBe(true));
    });

    it("opens one lesson on a double tap", async () => {
      await open(origin);
      const start = button(START);
      await act(async () => {
        start.click();
        for (let i = 0; i < 50 && window.location.pathname === origin; i++) await Promise.resolve();
        expect(start.isConnected).toBe(true); // The page is still on screen.
        start.click();
      });
      await gate();
      expect(window.history.state.idx).toBe(1);
      await back();
      await arrive(origin);
    });

    it("asks the server when the page has been open for long, and Back still returns to it", async () => {
      await open(origin);
      const now = Date.now;
      Date.now = () => now() + 6 * 60_000;
      fireEvent.click(button(START));
      await gate();
      expect(lessonReads).toBe(1);
      expect(window.history.state.idx).toBe(1);
      await back();
      await arrive(origin);
      await waitFor(() => expect(onStart()).toBe(true));
    });

    it("returns to the page also from a lesson that was reloaded", async () => {
      await open(origin);
      fireEvent.click(button(START));
      await gate();
      cleanup();
      router = reloadTab();
      show();
      await gate();
      expect(lessonReads).toBe(1);
      await back();
      await arrive(origin);
      await waitFor(() => expect(onStart()).toBe(true));
    });

    it("never hands over an older stage than the saved one", async () => {
      await open(origin, 2);
      fireEvent.click(button(START));
      await screen.findByText(AREA.spec.stage2Exploration.prompt, { selector: "h2" });
      // The refresh after Back is answered with what the server had before the save.
      let answer = () => {};
      trackAnswer = new Promise((go) => (answer = go));
      fireEvent.keyDown(document.querySelector('.gb-rail[aria-label="Height"]')!, { key: "ArrowUp" });
      fireEvent.click(button("Continue"));
      await gate();
      await back();
      await arrive(origin);
      await waitFor(async () => expect((await stored()).stage).toBe(3));
      fireEvent.click(button(START));
      await gate();
      answer();
    });

    it("waits for the server after a finished lesson, instead of offering it again", async () => {
      await open(origin, 4);
      fireEvent.click(button(START));
      await screen.findByText(AREA.spec.stage4Formalization.caption, { selector: "h2" });
      fireEvent.click(button("Finish module"));
      await screen.findByText("Module complete");
      let answer = () => {};
      trackAnswer = new Promise((go) => (answer = go));
      await back();
      await arrive(origin);
      await screen.findByRole("status");
      answer();
      await screen.findByRole("button", { name: START });
      expect(shown(screen.queryByText(AREA.title))).toBe(false);
    });

    it("catches up when the app is opened again later", async () => {
      await open(origin);
      await repos.progress.save({ ...(await stored()), stage: 4, predictionCorrect: 1, completedAt: new Date() });
      document.dispatchEvent(new Event("visibilitychange"));
      expect(shown(screen.queryByText(AREA.title))).toBe(true); // A glance at another app asks nothing.
      const now = Date.now;
      Date.now = () => now() + 6 * 60_000;
      document.dispatchEvent(new Event("visibilitychange"));
      await waitFor(() => expect(shown(screen.queryByText(AREA.title))).toBe(false));
    });

    it("moves only the picture, and only where it can", async () => {
      const moved: boolean[] = [];
      const allow = () =>
        Object.defineProperty(document, "startViewTransition", {
          configurable: true,
          value: (update: () => void) => {
            moved.push(!!document.querySelector(".gb-lesson-board"));
            update();
            const done = Promise.resolve();
            return { ready: done, finished: done, updateCallbackDone: done, skipTransition() {} };
          },
        });
      const visit = async () => {
        await open(origin);
        fireEvent.click(button(START));
        await gate();
        cleanup();
        closeTab();
        sessionStorage.clear();
        return moved.splice(0);
      };
      reduced = false;
      expect(await visit()).toEqual([]); // A browser without view transitions.
      allow();
      expect(await visit()).toEqual([true]);
      SVGElement.prototype.getClientRects = () => [] as unknown as DOMRectList;
      expect(await visit()).toEqual([]); // No room for the picture.
      SVGElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
      reduced = true;
      expect(await visit()).toEqual([]);
    });
  });
}

it("opens a lesson from its address without a page to return to in between", async () => {
  await open("/");
  await act(() => router.navigate(lessonPath(AREA)));
  await gate();
  expect(lessonReads).toBe(1);
  await back();
  await arrive(CHAPTER);
});
