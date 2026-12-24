import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import type { PublicProfile } from "@versado/auth";
import "@/i18n";
import i18n from "@/i18n";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { TrackProvider } from "@/contexts/TrackContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { AppLayout } from "@/layouts/AppLayout";
import { beginFirstRun, endFirstRun } from "@/lib/first-run";
import { OnboardingPage } from "./OnboardingPage";
import { TrackSelectionPage } from "./TrackSelectionPage";

const user = { id: "u1", email: "new@example.test", displayName: "New", emailVerified: false, tier: "free" } as unknown as PublicProfile;

const track = (id: string, title: string, completedCount = 0) => ({
  id, title, domain: "mathematics", subtitle: `${title} subtitle`, description: "", icon: "Shapes", colorToken: "blue",
  position: 0, status: "published", chapterCount: 1, moduleCount: 2, completedCount, nextModuleId: `${id}-01`, dueReviewCount: 0,
});

/** Fake API: what each endpoint answers, plus every preference save it received. */
let completed = 0;
let failSaves = false;
let failTracks = false;
let failDetail = false;
let prefs: Record<string, unknown> = {};
let saves: Record<string, unknown>[] = [];
let fetchSpy: ReturnType<typeof spyOn>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(async () => {
  await i18n.changeLanguage("en");
  completed = 0;
  failSaves = failTracks = failDetail = false;
  prefs = {};
  saves = [];
  endFirstRun();
  fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    if (path === "/api/profile/preferences") {
      if (init?.method !== "PATCH") return json(prefs);
      const save = JSON.parse(String(init.body));
      saves.push(save);
      if (failSaves) return json({ message: "down" }, 400);
      prefs = { ...prefs, ...save };
      return json({});
    }
    if (path === "/api/learn/tracks") {
      return failTracks ? json({ message: "down" }, 400) : json({ tracks: [track("math", "Mathematics", completed), track("code", "Programming")] });
    }
    if (path === "/api/learn/tracks/math") {
      return failDetail ? json({ message: "down" }, 400) : json({ track: track("math", "Mathematics"), chapters: [], modules: [{ id: "math-01", trackId: "math", chapterId: "algebra" }] });
    }
    return json({ reviews: [] });
  }) as typeof fetch);
});

afterEach(() => {
  cleanup();
  endFirstRun();
  fetchSpy.mockRestore();
});

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: "/onboarding", element: <OnboardingPage /> },
      { path: "/select-track", element: <TrackSelectionPage /> },
      { path: "/", element: <AppLayout />, children: [{ index: true, element: <Where /> }, { path: "flashcards", element: <Where /> }] },
      { path: "*", element: <Where /> },
    ],
    { initialEntries: [path] }
  );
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

describe("track selection", () => {
  test("one tap saves the track with the onboarding state in one request and opens the first lesson", async () => {
    const ui = renderAt("/select-track");
    fireEvent.click(await ui.findByRole("button", { name: /Mathematics/ }));
    await waitFor(() => expect(ui.getByTestId("where").textContent).toBe("/tracks/math/chapters/algebra/lessons/math-01"));
    expect(saves).toEqual([{ activeTrackId: "custom", onboardingCompleted: true, activeLearningTrackId: "math" }]);
    expect(localStorage.getItem("versado-first-run")).toBe("u1");
  });

  test("a failed save keeps the choice, names it and can be retried", async () => {
    failSaves = true;
    const ui = renderAt("/select-track");
    fireEvent.click(await ui.findByRole("button", { name: /Mathematics/ }));
    expect((await ui.findByRole("alert")).textContent).toContain("Mathematics");
    expect(ui.queryByTestId("where")).toBeNull();
    expect(localStorage.getItem("versado-first-run")).toBeNull();

    failSaves = false;
    fireEvent.click(ui.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(ui.getByTestId("where").textContent).toContain("/lessons/math-01"));
    expect(saves).toHaveLength(2);
    expect(saves[1]).toEqual(saves[0]!);
  });

  test("still opens the lesson when only the track detail fails to load", async () => {
    failDetail = true;
    const ui = renderAt("/select-track");
    fireEvent.click(await ui.findByRole("button", { name: /Mathematics/ }));
    await waitFor(() => expect(ui.getByTestId("where").textContent).toBe("/learn/math-01"));
  });

  test("a failed track list offers a retry", async () => {
    failTracks = true;
    const ui = renderAt("/select-track");
    await ui.findByRole("alert");
    failTracks = false;
    fireEvent.click(ui.getByRole("button", { name: "Try again" }));
    expect(await ui.findByRole("button", { name: /Mathematics/ })).toBeTruthy();
  });

  test("flashcards is a quiet way out that starts no first run", async () => {
    const ui = renderAt("/select-track");
    fireEvent.click(await ui.findByRole("button", { name: /flashcards/ }));
    await waitFor(() => expect(ui.getByTestId("where").textContent).toBe("/flashcards"));
    // Still there once the app shell has read the saved choice.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(ui.getByTestId("where").textContent).toBe("/flashcards");
    expect(saves).toEqual([{ activeTrackId: "custom", onboardingCompleted: true }]);
    expect(localStorage.getItem("versado-first-run")).toBeNull();
  });
});

describe("app shell in the first run", () => {
  const tab = (ui: ReturnType<typeof render>) => ui.queryByRole("button", { name: "Flashcards" });

  test("sends an account without a track to Ori's guide, which hands over to track selection", async () => {
    const ui = renderAt("/");
    expect(await ui.findByRole("heading", { name: "Welcome to Versado" })).toBeTruthy();
    fireEvent.click(ui.getByRole("button", { name: "Skip to tracks" }));
    expect(await ui.findByRole("heading", { name: "What do you want to understand?" })).toBeTruthy();
    expect(saves).toEqual([]);
  });

  test("hides the Flashcards tab and the verification banner until a lesson is completed", async () => {
    prefs = { onboardingCompleted: true, activeLearningTrackId: "math" };
    beginFirstRun("u1");
    const ui = renderAt("/");
    expect(tab(ui)).toBeNull();
    expect(ui.queryByText("Please verify your email address.")).toBeNull();
    ui.unmount();

    completed = 1;
    const after = renderAt("/");
    await waitFor(() => expect(tab(after)).toBeTruthy());
    expect(after.getByText("Please verify your email address.")).toBeTruthy();
  });

  test("opening flashcards ends the first run, and another account never inherits it", async () => {
    prefs = { onboardingCompleted: true };
    beginFirstRun("someone-else");
    const other = renderAt("/");
    expect(tab(other)).toBeTruthy();
    other.unmount();

    beginFirstRun("u1");
    const ui = renderAt("/flashcards");
    await waitFor(() => expect(tab(ui)).toBeTruthy());
  });
});
