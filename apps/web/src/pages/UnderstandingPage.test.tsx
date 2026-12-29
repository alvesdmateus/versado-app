import { afterAll, afterEach, beforeEach, expect, it } from "bun:test";
import { act, cleanup, configure, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { createMemoryLearningRepositories, LearningService, type LearningChapter, type LearningModule, type LearningTrack, type ModuleProgress } from "@versado/core";
import i18n from "@/i18n";
import { UnderstandingPage } from "./UnderstandingPage";

configure({ asyncUtilTimeout: 4000 });

/** The page reading a real LearningService through a fake `fetch`. */
const course = (id: string, title: string) => ({ id, domain: "mathematics", title, position: 0, status: "published" }) as LearningTrack;
const chapter = (id: string, trackId: string, position: number, title: string) => ({ id, trackId, position, title, status: "published" }) as LearningChapter;
const lesson = (id: string, chapterId: string, position: number, title: string, trackId = "math") =>
  ({ id, trackId, chapterId, position, title, interactive: "x", estimatedMinutes: 4, prerequisites: [], status: "published", spec: {} }) as unknown as LearningModule;

const tracks = [course("math", "Mathematics"), course("code", "Programming")];
const chapters = [chapter("algebra", "math", 0, "Algebra"), chapter("vectors", "math", 1, "Vectors"), chapter("names", "code", 0, "Names")];
const modules = [
  lesson("a1", "algebra", 0, "Area"), lesson("a2", "algebra", 1, "Squares"), lesson("a3", "algebra", 2, "Lines"), lesson("a4", "algebra", 3, "Slopes"),
  lesson("v1", "vectors", 0, "Points"), lesson("c1", "names", 0, "Boxes", "code"),
];

const day = (n: number) => new Date(Date.now() + n * 86_400_000);
const row = (moduleId: string, over: Partial<ModuleProgress> = {}): ModuleProgress => ({
  userId: "u", moduleId, stage: 4, predictionAttempts: 1, predictionCorrect: 1, completedAt: day(-30),
  easeFactor: 2.5, interval: 1, repetitions: 0, nextReviewAt: day(1), lastReviewedAt: null, ...over,
});
/** Right `times` checks in a row, the last one `ago` days back. */
const right = (id: string, times: number, ago = 1, due = 5) => row(id, { repetitions: times, interval: 6, lastReviewedAt: day(-ago), nextReviewAt: day(due) });
const missed = (id: string, ago: number, due: number) => row(id, { easeFactor: 1.7, lastReviewedAt: day(-ago), nextReviewAt: day(due) });

let service: LearningService;
let down: boolean;
const realFetch = globalThis.fetch;

function open(progress: ModuleProgress[]) {
  service = new LearningService(createMemoryLearningRepositories({ tracks, chapters, modules, progress }));
  const at = (path: string) => ({ path, element: <p>at {path}</p> });
  const router = createMemoryRouter(
    [{ path: "/profile/understanding", element: <UnderstandingPage /> }, at("/"), at("/review"), at("/profile"), at("/tracks/:trackId/chapters/:chapterId/lessons/:lessonId")],
    { initialEntries: ["/profile/understanding"] }
  );
  render(<RouterProvider router={router} />);
  return router;
}
const region = (name: string) => screen.findByRole("region", { name });
/** The facts under a title, as one line. */
const facts = (line: RegExp) => (_: string, el: Element | null) => line.test((el?.textContent ?? "").trim()) && ![...(el?.children ?? [])].some((c) => line.test((c.textContent ?? "").trim()));
const unfold = async (name: RegExp) => userEvent.click(await screen.findByRole("button", { name }));

beforeEach(async () => {
  await i18n.changeLanguage("en");
  down = false;
  globalThis.fetch = (async () =>
    down ? Promise.reject(new TypeError("Failed to fetch")) : new Response(JSON.stringify({ subjects: await service.getUnderstanding("u") }))) as unknown as typeof fetch;
});
afterEach(cleanup);
afterAll(() => {
  globalThis.fetch = realFetch;
});

it("says how each score came about: checks, lessons covered and the last date", async () => {
  open([right("a1", 3), right("a2", 4, 2), missed("a3", 3, 1)]);
  const math = within(await region("Mathematics"));
  // The subject and its one begun chapter rest on the same lessons.
  expect(math.getAllByText(facts(/^8 checks · 3 of [45] lessons checked · last check yesterday · 1 shaky lesson$/))).toHaveLength(2);
  expect(math.getAllByText("Settling")).toHaveLength(2);
  math.getByText("1 chapter not started yet");
  await unfold(/^Algebra/);
  math.getByText("3 checks right in a row, the last yesterday");
  math.getByText("1 check, missed 3 days ago");
  math.getByText("1 lesson not opened yet");
  expect(math.getAllByText("Solid")).toHaveLength(2);
});

it("does not judge on too little: it says so, and what is missing", async () => {
  open([missed("a1", 1, 1), row("a2"), row("a3", { completedAt: null, nextReviewAt: null, stage: 2 })]);
  const math = within(await region("Mathematics"));
  expect(math.getAllByText("Too early to tell").length).toBeGreaterThanOrEqual(2);
  expect(math.getAllByText(facts(/^1 check · 1 of [45] lessons checked · last check yesterday · needs checks on 2 more lessons · 1 shaky lesson$/))).toHaveLength(2);
  await unfold(/^Algebra/);
  math.getByText("First check tomorrow");
  math.getByText("Lesson not finished yet");
});

it("sends a shaky lesson to Review when its check waits, and to the lesson itself when not", async () => {
  const router = open([missed("a1", 3, 1), missed("a2", 3, -1)]);
  const links = within(await region("Worth another look")).getAllByRole("link");
  expect(links.map((l) => l.getAttribute("href"))).toEqual(["/review", "/tracks/math/chapters/algebra/lessons/a1"]);
  within(links[0]!).getByText("Review now");
  within(links[1]!).getByText("Replay the lesson");
  await userEvent.click(links[0]!);
  expect(router.state.location.pathname).toBe("/review");
});

it("says when nothing is shaky, and claims nothing before the first check", async () => {
  open([right("a1", 3)]);
  await screen.findByText("No shaky lessons right now.");
  cleanup();
  open([row("a1")]);
  await region("Mathematics");
  expect(screen.queryByText("No shaky lessons right now.")).toBeNull();
  expect(screen.queryByRole("region", { name: "Worth another look" })).toBeNull();
});

it("names the subjects not started yet in one line", async () => {
  open([row("a1")]);
  await region("Mathematics");
  expect(screen.queryByRole("region", { name: "Programming" })).toBeNull();
  screen.getByText("Programming");
});

it("with nothing opened, says where a score begins and leads to Learn", async () => {
  const router = open([]);
  await screen.findByRole("heading", { name: "Nothing to score yet" });
  await userEvent.click(screen.getByRole("button", { name: "Go to Learn" }));
  expect(router.state.location.pathname).toBe("/");
});

it("offline it says so, tries again when asked, and by itself when the connection returns", async () => {
  down = true;
  open([right("a1", 3)]);
  within(await screen.findByRole("alert")).getByText("Check your connection and try again.");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("alert");
  down = false;
  act(() => void window.dispatchEvent(new Event("online")));
  await region("Mathematics");
});

it("puts dates and counts in the learner's language", async () => {
  await i18n.changeLanguage("de");
  open([right("a1", 2)]);
  await unfold(/^Algebra/);
  await screen.findByText("2 Checks in Folge richtig, der letzte gestern");
});
