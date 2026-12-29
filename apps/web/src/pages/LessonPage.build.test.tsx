import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { ComponentProps } from "react";
import { cleanup, configure, fireEvent, render, screen } from "@testing-library/react";
import type { LearningModule } from "@versado/core";
import i18n from "@/i18n";
import { AuthContext, type AuthContextValue } from "@/contexts/AuthContext";
import { readFirst, restoreClock, usePressClock } from "@/__tests__/press-clock";
import { LessonPlayer } from "./LessonPage";

configure({ asyncUtilTimeout: 4500 });

/**
 * The gate where the learner's own wiring is the prediction and Power commits it. No published lesson asks
 * for one yet, so the first electronics lesson is given such a target here.
 */
const contentPath = "../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => { modules: LearningModule[] }[] };
const lesson = structuredClone(loadLearningContent().flatMap((c) => c.modules).find((m) => m.interactive === "breadboard" && m.spec.stage2Exploration.fixed?.mode === 0)!);
const { stage3Prediction, stage2Exploration } = lesson.spec;
stage3Prediction.target = { build: 2, lit: 1 };
stage3Prediction.challengePrompt = "Wire the loop, then press Power.";
stage3Prediction.adaptiveFeedback.byKind = { ...stage3Prediction.adaptiveFeedback.byKind, row: "Holes along a row are not joined. Use the leg's column.", open: "The ring has a break. Close it." };
lesson.spec.practice = {
  items: [
    { prompt: "Turned round: wire it.", fade: "autonomous", presetControls: [], target: { build: 2, lit: 1, turned: 1 } },
    { prompt: "Once more.", fade: "autonomous", presetControls: [], target: { build: 2, lit: 1 } },
  ],
} as never;

type Post = { stage: number; predictionAttempt?: { correct: boolean; number: number }; completed?: boolean };
let posts: Post[];
const real = { matchMedia: window.matchMedia };

beforeEach(async () => {
  usePressClock();
  posts = [];
  await i18n.changeLanguage("en");
  window.matchMedia = ((query: string) => ({ matches: query.includes("reduce"), addEventListener() {}, removeEventListener() {} })) as never;
});
afterEach(() => {
  cleanup();
  restoreClock();
});
afterAll(() => {
  window.matchMedia = real.matchMedia;
});

const open = (stage: 3 | 4 = 3) =>
  render(
    <AuthContext.Provider value={{ user: null, isAuthenticated: false, isLoading: false } as unknown as AuthContextValue}>
      <LessonPlayer
        module={{ ...lesson, progress: { stage, predictionAttempts: 0, predictionCorrect: stage === 4 ? 1 : 0, completedAt: null } } as unknown as ComponentProps<typeof LessonPlayer>["module"]}
        onExit={() => {}}
        sample={{ end: <p>end</p>, onProgress: (input) => void posts.push(input as Post) }}
      />
    </AuthContext.Provider>
  );

const attempts = () => posts.flatMap((p) => (p.predictionAttempt ? [p.predictionAttempt] : []));
const button = (name: string | RegExp) => {
  readFirst();
  return screen.getByRole("button", { name }) as HTMLButtonElement;
};
const said = (text: string) => screen.findByText(text, { selector: "h2" });
const keys = (...names: string[]) => names.forEach((key) => fireEvent.keyDown(screen.getByRole("application"), { key }));
const times = (n: number, key: string) => Array<string>(n).fill(key);
/** From a battery terminal to a hole, with the keyboard, from wherever the cursor is. */
const wire = (terminal: "+" | "-", hole: string) => {
  keys("Home", "ArrowLeft", terminal === "+" ? "ArrowUp" : "ArrowDown", "Enter", "ArrowRight", ...times(10, "ArrowUp"));
  keys(...times("abcdefghij".indexOf(hole[0]!), "ArrowDown"), ...times(Number(hole.slice(1)) - 1, "ArrowRight"), "Enter");
};
const onBoard = () => [...document.querySelectorAll("p")].map((p) => p.textContent).find((text) => text?.startsWith("LED, long leg"))!;
const marks = () => [...document.querySelectorAll("[data-fault]")].map((m) => m.getAttribute("data-fault"));

describe("wiring as the prediction", () => {
  it("there is nothing to power before the learner has placed something", async () => {
    open();
    await said("Wire the loop, then press Power.");
    expect(button("Power").disabled).toBe(true);
    wire("+", "b3");
    expect(button("Power").disabled).toBe(false);
    // Taken away again, the board is as bare as before.
    keys("Delete");
    expect(button("Power").disabled).toBe(true);
    expect(attempts()).toEqual([]);
  });

  it("one press is one attempt, the fault is marked and named, and the same build cannot be sent twice", async () => {
    open();
    await said("Wire the loop, then press Power.");
    wire("+", "b3");
    wire("-", "a6");
    expect(marks()).toEqual([]);
    const power = button("Power");
    fireEvent.click(power);
    fireEvent.click(power);
    await said("Holes along a row are not joined. Use the leg's column.");
    expect(attempts()).toEqual([{ correct: false, number: 1 }]);
    expect(marks()).toEqual(["row"]);
    expect(button("Power again").disabled).toBe(true);
    fireEvent.click(button("Power again"));
    expect(attempts()).toHaveLength(1);
  });

  it("keeps the build through a look back at Explore, then through the formula", async () => {
    open();
    await said("Wire the loop, then press Power.");
    wire("+", "b3");
    wire("-", "a6");
    fireEvent.click(button("Power"));
    await said("Holes along a row are not joined. Use the leg's column.");

    fireEvent.click(button("Explore again"));
    await said(stage2Exploration.prompt);
    fireEvent.click(button("Continue"));
    await said("Wire the loop, then press Power.");
    expect(onBoard()).toBe("LED, long leg in a3, short leg in a4; wire from battery + to b3; wire from battery − to a6");
    expect(marks()).toEqual([]);

    // The cursor starts in c5 again: up to the loose end in a6, down to d4.
    keys("ArrowRight", "ArrowUp", "ArrowUp", "Enter", ...times(3, "ArrowDown"), "ArrowLeft", "ArrowLeft", "Enter");
    expect(onBoard()).toEndWith("wire from battery − to d4");
    fireEvent.click(button("Power"));
    await said(stage3Prediction.adaptiveFeedback.onSuccess);
    expect(attempts()).toEqual([{ correct: false, number: 1 }, { correct: true, number: 2 }]);
    expect(marks()).toEqual([]);
    expect(screen.queryByRole("application")).toBeNull(); // Passed: nothing left to change.

    const passed = document.querySelector("[data-workbench]")!.querySelectorAll(".bb-flow").length;
    fireEvent.click(button("Continue"));
    await said(lesson.spec.stage4Formalization.caption);
    expect(document.querySelector("[data-workbench]")!.querySelectorAll(".bb-flow").length).toBe(passed);
    expect(document.body.textContent).toContain("LED lit");
  });

  it("a change after a miss cuts the power and takes the mark away", async () => {
    open();
    await said("Wire the loop, then press Power.");
    wire("+", "b3");
    fireEvent.click(button("Power"));
    await said("The ring has a break. Close it.");
    expect(marks()).toEqual(["gap"]);
    wire("-", "d4");
    await said("Wire the loop, then press Power.");
    expect(marks()).toEqual([]);
    fireEvent.click(button("Power"));
    await said(stage3Prediction.adaptiveFeedback.onSuccess);
    expect(attempts().map((a) => a.number)).toEqual([1, 2]);
  });

  it("each practice task has a bench of its own, and none of them counts as an attempt", async () => {
    open(4);
    fireEvent.click(button("Practice"));
    await said("Turned round: wire it.");
    expect(button("Power").disabled).toBe(true);
    // Turned round, + is the lower terminal and the long leg is in column 4.
    wire("-", "b4");
    wire("+", "d3");
    fireEvent.click(button("Power"));
    fireEvent.click(await screen.findByRole("button", { name: "Next exercise" }).then((b) => (readFirst(), b)));
    await said("Once more.");
    expect(onBoard()).toBe("LED, long leg in a3, short leg in a4");
    expect(attempts()).toEqual([]);
  });
});
