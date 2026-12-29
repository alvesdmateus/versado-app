/**
 * The daily goal shows in three places (number, wheel, preset) and is saved at the end.
 * happy-dom has no layout, so the wheel gets the scroll behaviour of a real browser here: entering
 * the step snaps it to the first tick and reports that before the next animation frame.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import type { PublicProfile } from "@versado/auth";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import i18n from "@/i18n";
import { FlashcardSetupPage } from "./FlashcardSetupPage";

const TICK = 48;
const realFetch = globalThis.fetch;
const realScrollTo = HTMLElement.prototype.scrollTo;
/** What the server has stored, every save it received, and the paths whose next call fails. */
let stored: Record<string, unknown>;
let saves: Record<string, unknown>[];
let failures: string[];

const wait = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));
const wheel = () => document.querySelector<HTMLElement>(".snap-mandatory")!;
const number = () => Number(document.querySelector(".text-5xl")!.textContent);
const wheelGoal = () => (Math.round(wheel().scrollTop / TICK) + 1) * 5;
const pressed = () =>
  screen
    .queryAllByRole("button", { pressed: true })
    .map((button) => Number(button.textContent!.replace(/\D/g, "")));
const preset = (goal: number) =>
  screen.getAllByRole("button").find((button) => new RegExp(`\\D${goal}$`).test(button.textContent!))!;
const forward = (name: string | RegExp = "Continue") => fireEvent.click(screen.getByRole("button", { name }));
const back = () => fireEvent.click(screen.getByRole("button", { name: "Back" }));

/** The scroll event a browser fires when it snaps a wheel that was just laid out. */
async function settle() {
  fireEvent.scroll(wheel());
  await wait(100);
}

beforeAll(async () => {
  await i18n.changeLanguage("en");
  HTMLElement.prototype.scrollTo = function (this: HTMLElement, options?: ScrollToOptions | number) {
    const { top = 0, behavior } = options as ScrollToOptions;
    // Browsers can drop a smooth scroll over snap points, so one never arrives here.
    if (behavior === "smooth") return;
    this.scrollTop = top;
    fireEvent.scroll(this);
  } as typeof realScrollTo;
});

beforeEach(() => {
  stored = { dailyGoal: 50 };
  saves = [];
  failures = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    if (path !== "/api/profile/preferences") return new Response("{}");
    if (init?.method !== "PATCH") return new Response(JSON.stringify(stored));
    const sent = JSON.parse(String(init.body));
    saves.push(sent);
    const failed = failures.indexOf(path);
    if (failed >= 0) {
      failures.splice(failed, 1);
      return new Response("{}", { status: 500 });
    }
    stored = { ...stored, ...sent };
    return new Response(JSON.stringify(stored));
  }) as typeof fetch;
});

afterEach(cleanup);

afterAll(() => {
  globalThis.fetch = realFetch;
  HTMLElement.prototype.scrollTo = realScrollTo;
});

async function openSetup() {
  const auth = {
    user: { id: "u1", email: "ana@example.test", displayName: "Ana", tier: "free" } as PublicProfile,
    isAuthenticated: true,
    isLoading: false,
    refreshUser: () => Promise.resolve(),
  } as AuthContextValue;
  render(
    <AuthContext.Provider value={auth}>
      <ThemeProvider>
        <MemoryRouter initialEntries={["/onboarding/flashcards"]}>
          <Routes>
            <Route path="/onboarding/flashcards" element={<FlashcardSetupPage />} />
            <Route path="/" element={<p>Learn hub</p>} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </AuthContext.Provider>
  );
  await wait(20);
}

async function openGoalStep() {
  await openSetup();
  forward("Next Step");
  forward();
  forward();
  await settle();
}

async function finish() {
  forward();
  forward();
  forward(/Start Learning/i);
  await screen.findByText("Learn hub");
}

function expectGoal(goal: number) {
  expect({ number: number(), wheel: wheelGoal(), preset: pressed() }).toEqual({
    number: goal,
    wheel: goal,
    preset: [10, 25, 50, 100].includes(goal) ? [goal] : [],
  });
}

describe("photo in the flashcard setup", () => {
  test("is picked with a real button, and says when the picture cannot be opened", async () => {
    const RealImage = globalThis.Image;
    const pictures: { onerror?: () => void; onload?: () => void; src: string }[] = [];
    globalThis.Image = function () {
      pictures.push({ src: "" });
      return pictures[pictures.length - 1];
    } as unknown as typeof Image;
    try {
      await openSetup();
      const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
      let opened = 0;
      input.click = () => void opened++;
      fireEvent.click(screen.getByRole("button", { name: /Add Photo/ }));
      expect(opened).toBe(1);

      const pick = () => fireEvent.change(input, { target: { files: [new File(["x"], "photo.heic")] } });
      pick();
      expect(screen.queryByRole("alert")).toBeNull();
      act(() => pictures[0]!.onerror!());
      expect(screen.getByRole("alert").textContent).toContain("can't be opened");
      pick(); // trying another one: the old message goes
      expect(screen.queryByRole("alert")).toBeNull();
    } finally {
      globalThis.Image = RealImage;
    }
  });
});

describe("daily goal in the flashcard setup", () => {
  test("starts on 25 for a new account, once the wheel has settled", async () => {
    await openGoalStep();
    expectGoal(25);
  });

  for (const goal of [10, 50, 100]) {
    test(`keeps ${goal} when leaving the step in both directions`, async () => {
      await openGoalStep();
      fireEvent.click(preset(goal));
      await wait(50);
      expectGoal(goal);

      forward();
      back();
      await settle();
      expectGoal(goal);

      back();
      forward();
      await settle();
      expectGoal(goal);
    });
  }

  test("follows the learner's own scroll, right after a preset too", async () => {
    await openGoalStep();
    fireEvent.click(preset(100));
    wheel().scrollTop = 6 * TICK;
    fireEvent.scroll(wheel());
    expectGoal(35);
  });

  test("the wheel is a named picker that works from the keyboard and tells its value", async () => {
    await openGoalStep();
    const picker = screen.getByRole("listbox", { name: "Set Your Daily Goal" });
    const announced = () => document.getElementById(picker.getAttribute("aria-activedescendant")!)!;
    expect(picker.tabIndex).toBe(0);
    expect(announced().getAttribute("aria-label")).toBe("25 cards / day");

    fireEvent.keyDown(picker, { key: "ArrowDown" });
    expectGoal(30);
    expect(announced().getAttribute("aria-label")).toBe("30 cards / day");
    expect(screen.getByRole("option", { selected: true })).toBe(announced());
    fireEvent.keyDown(picker, { key: "ArrowUp" });
    fireEvent.keyDown(picker, { key: "ArrowUp" });
    expectGoal(20);
    fireEvent.keyDown(picker, { key: "End" });
    expectGoal(100);
    fireEvent.keyDown(picker, { key: "ArrowDown" });
    expectGoal(100);
    fireEvent.keyDown(picker, { key: "Home" });
    expectGoal(5);
  });

  test("saves the chosen goal, and shows it again after a reload", async () => {
    await openGoalStep();
    fireEvent.click(preset(100));
    await finish();
    expect(stored.dailyGoal).toBe(100);

    cleanup();
    await openGoalStep();
    expectGoal(100);
  });

  test("offers a saved goal that is not one of its own steps", async () => {
    stored = { dailyGoal: 33, onboardingCompleted: true };
    await openGoalStep();
    expect(number()).toBe(33);
    expect(screen.getByRole("option", { selected: true }).getAttribute("aria-label")).toBe("33 cards / day");
    await finish();
    expect(stored.dailyGoal).toBe(33);
  });

  test("sends the goal again if the first save fails", async () => {
    await openGoalStep();
    fireEvent.click(preset(10));
    await wait(50);
    failures = ["/api/profile/preferences"];
    await finish();
    await waitFor(() => expect(saves.map((sent) => sent.dailyGoal)).toEqual([10, 10]));
    expect(stored).toMatchObject({ dailyGoal: 10, onboardingCompleted: true });
  });
});
