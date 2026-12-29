import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import type { PublicProfile } from "@versado/auth";
import i18n from "@/i18n";
import { SUPPORTED_LANGUAGE_CODES } from "@/i18n/supported-languages";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { HOME_PAGE, SAMPLE_LESSON_PATH, SHARED_PAGES, SITEMAP_PATHS } from "@/lib/public-pages";
import { SAMPLE_LESSON } from "@/lib/sample-lesson";
import { setSignedIn } from "@/lib/signed-out";
import { forgetVisit } from "@/lib/visits";
import { readFirst, restoreClock, usePressClock } from "@/__tests__/press-clock";
import { endTwaSession, startTwaSession } from "@/__tests__/twa-session";
import { pageHtml, sitemap } from "../../vite-public-pages";
import { LandingPage } from "./LandingPage";
import { SampleLessonPage } from "./SampleLessonPage";

const user = { id: "u" } as PublicProfile;
const SIGNED_OUT = { user: null, isAuthenticated: false, isLoading: false };
const ASKING = { user: null, isAuthenticated: false, isLoading: true };
const SIGNED_IN = { user, isAuthenticated: true, isLoading: false };

const real = { fetch: globalThis.fetch, matchMedia: window.matchMedia };
let requests: string[];
let counts: { body: unknown; credentials: unknown }[];

function open(path: string, auth: object) {
  return render(
    <ThemeProvider>
      <AuthContext.Provider value={auth as AuthContextValue}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/" element={<ProtectedRoute publicHome={<LandingPage />}><p>Learn hub</p></ProtectedRoute>} />
            <Route path="/decks" element={<ProtectedRoute publicHome={<LandingPage />}><p>Decks</p></ProtectedRoute>} />
            <Route path={SAMPLE_LESSON_PATH} element={<SampleLessonPage />} />
            <Route path="/auth/login" element={<p>Login screen</p>} />
            <Route path="/auth/register" element={<p>Register screen</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </ThemeProvider>
  );
}

const press = (name: string) => {
  readFirst();
  fireEvent.click(screen.getByRole("button", { name }));
};
const landing = () => screen.queryByRole("heading", { level: 1, name: "The formula comes last." });

beforeEach(async () => {
  usePressClock();
  localStorage.clear();
  requests = [];
  counts = [];
  forgetVisit();
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith("/visits")) counts.push({ body: init?.body, credentials: init?.credentials });
    else requests.push(String(input));
    return new Response("{}");
  }) as typeof fetch;
  window.matchMedia = ((query: string) => ({ matches: query.includes("reduce"), addEventListener() {}, removeEventListener() {} })) as never;
  await i18n.changeLanguage("en");
});
afterEach(() => {
  cleanup();
  restoreClock();
  endTwaSession();
  globalThis.fetch = real.fetch;
  window.matchMedia = real.matchMedia;
});

describe("who sees the landing page", () => {
  test("a signed-out visitor does, with sign-in one press away", () => {
    open("/", SIGNED_OUT);
    expect(landing()).toBeTruthy();
    fireEvent.click(screen.getAllByRole("link", { name: "Sign in" })[0]!);
    expect(screen.getByText("Login screen")).toBeTruthy();
  });

  test("a signed-in learner goes to the Learn hub", () => {
    open("/", SIGNED_IN);
    expect(screen.getByText("Learn hub")).toBeTruthy();
  });

  test("a first visit does not wait for the API to say there is no session", () => {
    open("/", ASKING);
    expect(landing()).toBeTruthy();
  });

  test("a device that was signed in waits instead of flashing the landing page", () => {
    setSignedIn(true);
    open("/", ASKING);
    expect(landing()).toBeNull();
    expect(screen.getByRole("status")).toBeTruthy();
  });

  test("the Android app waits too, then offers sign-in", () => {
    startTwaSession();
    open("/", ASKING);
    expect(landing()).toBeNull();
    cleanup();
    open("/", SIGNED_OUT);
    expect(screen.getAllByRole("link", { name: "Sign in" }).length).toBeGreaterThan(0);
  });

  test("other addresses still ask for an account", () => {
    open("/decks", SIGNED_OUT);
    expect(screen.getByText("Login screen")).toBeTruthy();
  });
});

describe("LandingPage", () => {
  test("its board answers the visitor", () => {
    open("/", SIGNED_OUT);
    expect(screen.getByRole("img", { name: /5.*3/ })).toBeTruthy();
    press("Increase a");
    expect(screen.getByRole("img", { name: /6.*3/ })).toBeTruthy();
    // Found twice: the line itself, and the hidden copy that keeps its place from the start.
    expect(screen.getAllByText("Always four pieces. Why?")).toHaveLength(2);
  });

  test.each(SUPPORTED_LANGUAGE_CODES)("is complete, and names no price, in %s", async (language) => {
    await i18n.changeLanguage(language);
    for (const path of ["/", SAMPLE_LESSON_PATH]) {
      const text = open(path, SIGNED_OUT).container.textContent!;
      expect(text).not.toMatch(/\b(hero|steps|courses|close|end|meta|stage)\.\w/); // A key with no translation.
      expect(text).not.toMatch(/[$€£]|R\$|Fluent/);
      cleanup();
    }
  });
});

describe("the sample lesson", () => {
  /** Steps through all four stages with reduced motion, missing the prediction once. */
  async function playThrough() {
    for (let i = 0; i < 5 && screen.queryByRole("button", { name: "Next step" }); i++) press("Next step");
    press("Continue");
    press("Increase b"); // One side alone first, then both.
    press("Continue");
    press("Increase a");
    press("Continue");
    fireEvent.click(screen.getByRole("radio", { name: "13" }));
    press("Check my prediction");
    screen.getByText("The dashed strips are the pieces your answer left out.", { selector: "h2" });
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull(); // The gate holds.
    fireEvent.click(screen.getByRole("radio", { name: "25" }));
    press("Check my prediction");
    press("Continue");
    within(screen.getByRole("figure")).getByLabelText("(a + b)² = a² + 2ab + b²");
    await act(async () => press("Finish module"));
  }

  test("is the lesson the course teaches, without the practice that comes with an account", async () => {
    const content = "../../../api/src/content"; // A variable keeps the API's sources out of the web type check.
    const { loadLearningContent } = (await import(content)) as { loadLearningContent: () => { modules: { id: string; spec: object }[] }[] };
    const taught = loadLearningContent().flatMap((course) => course.modules).find((m) => m.id === SAMPLE_LESSON.id)!;
    const { progress, progressStatus, ...lesson } = SAMPLE_LESSON;
    expect(lesson).toEqual({ ...taught, spec: { ...taught.spec, practice: undefined } } as never);
    expect(progress).toBeNull();
  });

  test("plays all four stages, saves nothing, then invites the visitor to sign up", async () => {
    open(SAMPLE_LESSON_PATH, SIGNED_OUT);
    await playThrough();
    expect(screen.getByRole("heading", { name: "That is how every lesson goes." })).toBeTruthy();
    expect(requests.filter((url) => !url.includes("/sfx/"))).toEqual([]);
    expect(localStorage.getItem("versado:signed-in")).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Create an account" }));
    expect(screen.getByText("Register screen")).toBeTruthy();
  });

  test("plays again from the start", async () => {
    open(SAMPLE_LESSON_PATH, SIGNED_OUT);
    await playThrough();
    press("Play it again");
    expect(screen.getByText(SAMPLE_LESSON.spec.stage1Anchoring.caption, { selector: "h2" })).toBeTruthy();
  });

  /** Sorted: these presses come faster than the player passes its progress on. */
  const counted = () => counts.map((count) => count.body).sort();

  test("counts a start, a finish and sign-up once each, without cookies", async () => {
    open(SAMPLE_LESSON_PATH, SIGNED_OUT);
    expect(counted()).toEqual([]); // Opening the page is not a start.
    await playThrough();
    expect(counted()).toEqual(["sample_finished", "sample_started"]);
    press("Play it again");
    await playThrough();
    fireEvent.click(screen.getByRole("link", { name: "Create an account" }));
    expect(counted()).toEqual(["sample_finished", "sample_signup_opened", "sample_started"]);
    expect(counts.every((count) => count.credentials === "omit")).toBe(true);
  });

  test.each([
    ["the API never answers", () => new Promise(() => {})],
    ["the API cannot be reached", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["the browser refuses to send", () => { throw new TypeError("blocked"); }],
  ])("plays to the end when %s", async (_, fetchStub) => {
    globalThis.fetch = fetchStub as unknown as typeof fetch;
    open(SAMPLE_LESSON_PATH, SIGNED_OUT);
    await playThrough();
    expect(screen.getByRole("heading", { name: "That is how every lesson goes." })).toBeTruthy();
  });

  test("does not count a learner whose session is still being checked", async () => {
    setSignedIn(true);
    open(SAMPLE_LESSON_PATH, ASKING);
    await playThrough();
    expect(counted()).toEqual([]);
  });

  test("leaves a signed-in learner's account alone and sends them back to it", async () => {
    setSignedIn(true); // As the AuthProvider does for every open session.
    open(SAMPLE_LESSON_PATH, SIGNED_IN);
    await playThrough();
    expect(requests.filter((url) => !url.includes("/sfx/"))).toEqual([]);
    expect(counted()).toEqual([]);
    expect(screen.queryByRole("link", { name: "Create an account" })).toBeNull();
    expect(screen.getByRole("link", { name: "Back to your lessons" })).toBeTruthy();
  });
});

describe("what link previews and search engines read", () => {
  const root = new URL("../../", import.meta.url);
  const shell = readFileSync(new URL("index.html", root), "utf8");
  const read = (html: string) => new DOMParser().parseFromString(html, "text/html");
  const tag = (doc: Document, key: string) =>
    doc.querySelector(`meta[property="${key}"], meta[name="${key}"]`)?.getAttribute("content");

  test.each([HOME_PAGE, ...SHARED_PAGES])("$path has its own tags and picture", (page) => {
    const doc = read(pageHtml(shell, page));
    expect(doc.title).toBe(page.title);
    for (const key of ["description", "og:description", "twitter:description"]) expect(tag(doc, key)).toBe(page.description);
    for (const key of ["og:title", "twitter:title"]) expect(tag(doc, key)).toBe(page.title);
    for (const key of ["og:image", "twitter:image"]) expect(tag(doc, key)).toBe(`https://versado.live${page.image}`);
    expect(tag(doc, "twitter:card")).toBe("summary_large_image");

    const png = readFileSync(new URL(`public${page.image}`, root));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  test("only a page with its own file names its own address", () => {
    const canonical = (html: string) => read(html).querySelector('link[rel="canonical"]')?.getAttribute("href");
    expect(canonical(pageHtml(shell, HOME_PAGE))).toBeUndefined(); // This file answers for every app route.
    expect(canonical(pageHtml(shell, SHARED_PAGES[0]!))).toBe(`https://versado.live${SAMPLE_LESSON_PATH}`);
  });

  test("robots.txt points to a sitemap that lists every public page", () => {
    expect(readFileSync(new URL("public/robots.txt", root), "utf8")).toContain("Sitemap: https://versado.live/sitemap.xml");
    for (const path of SITEMAP_PATHS) expect(sitemap()).toContain(`<loc>https://versado.live${path}</loc>`);
  });
});
