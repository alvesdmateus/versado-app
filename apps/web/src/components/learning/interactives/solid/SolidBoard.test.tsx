import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render } from "@testing-library/react";
import type { ModuleSpec } from "@versado/core";
import i18n from "@/i18n";
import { setMotionPreference } from "@/lib/motion";
import { getInteractive, type BoardProps, type Values } from "../index";
import { loadSolid } from "./index";
import { choicesFor } from "./model";
import { SOLID_SPEC } from "./sample";
import { SolidStill } from "./SolidStill";

const def = getInteractive("solid-board")!;
const target = SOLID_SPEC.stage3Prediction.target;
const tools = { controls: def.predictionControls(SOLID_SPEC, target), onChange: () => {} };

beforeAll(async () => {
  await i18n.changeLanguage("en");
  setMotionPreference("still");
  await loadSolid();
});
afterEach(async () => {
  cleanup();
  await i18n.changeLanguage("en");
});
afterAll(() => setMotionPreference("system"));

function draw(over: Partial<BoardProps> = {}, spec: ModuleSpec = SOLID_SPEC) {
  const stage = over.stage ?? 2;
  return render(
    <def.Board
      spec={spec}
      stage={stage}
      values={def.initialValues(spec, stage, target)}
      target={target}
      verdict={null}
      anchorT={1}
      changed={null}
      input={tools}
      {...over}
    />
  );
}
/** Everything on the board that is said or shown. */
const words = (el: HTMLElement) => `${el.textContent} ${[...el.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")).join(" ")}`;
const outlineOf = (el: HTMLElement) => el.querySelector("[data-turn]")?.getAttribute("d");

describe("the view", () => {
  it("opens from the corner, goes above, and comes back", () => {
    const { container, getByLabelText, getByText } = draw();
    const start = outlineOf(container);
    expect(container.textContent).toContain("3 layers, each 3 by 2 cubes");
    fireEvent.click(getByLabelText("Top"));
    expect(container.textContent).toContain("3 by 2 squares. The height is hidden.");
    expect(container.textContent).not.toContain("3 layers");
    expect(outlineOf(container)).toBeUndefined();
    fireEvent.click(getByLabelText("Angled"));
    expect(outlineOf(container)).toBe(start!);
    fireEvent.click(getByText("Reset"));
    expect(outlineOf(container)).toBe(start!);
  });

  it("turns with the buttons and the slider, never past its limits, and Reset undoes it", () => {
    const { container, getByLabelText, getByText } = draw();
    const start = outlineOf(container);
    const slider = getByLabelText("Turn the box") as HTMLInputElement;
    expect([slider.min, slider.value, slider.max]).toEqual(["12", "35", "78"]);
    for (let i = 0; i < 9; i++) fireEvent.click(getByLabelText("Turn left"));
    expect(slider.value).toBe("78");
    expect((getByLabelText("Turn left") as HTMLButtonElement).disabled).toBe(true);
    for (let i = 0; i < 9; i++) fireEvent.click(getByLabelText("Turn right"));
    expect(slider.value).toBe("12");
    fireEvent.change(slider, { target: { value: "50" } });
    expect(outlineOf(container)).not.toBe(start!);
    fireEvent.click(getByText("Reset"));
    expect(slider.value).toBe("35");
    expect(outlineOf(container)).toBe(start!);
  });

  it("is not an answer: no view changes a value, and looking counts as exploring", () => {
    const sent: string[] = [];
    let explored = 0;
    const { getByLabelText, getByText } = draw({ input: { ...tools, onChange: (name) => sent.push(name), onExplore: () => explored++ } });
    fireEvent.click(getByLabelText("Top"));
    fireEvent.click(getByLabelText("Angled"));
    fireEvent.click(getByLabelText("Turn left"));
    fireEvent.click(getByText("Reset"));
    expect(sent).toEqual([]);
    expect(explored).toBe(4);
  });

  it("opens from above when the lesson says so, and Reset goes back there", () => {
    const spec = { ...SOLID_SPEC, stage2Exploration: { ...SOLID_SPEC.stage2Exploration, fixed: { ...SOLID_SPEC.stage2Exploration.fixed, top: 1 } } };
    const { container, getByLabelText, getByText } = draw({}, spec);
    expect(container.textContent).toContain("Seen from above");
    fireEvent.click(getByLabelText("Angled"));
    fireEvent.click(getByText("Reset"));
    expect(container.textContent).toContain("Seen from above");
  });

  it("keeps one size and one scale through every stage", () => {
    const shape = (stage: 1 | 2 | 3 | 4) => {
      const { container, unmount } = draw({ stage });
      const box = container.querySelector("svg")!.getAttribute("viewBox");
      unmount();
      return box;
    };
    expect(new Set([1, 2, 3, 4].map((s) => shape(s as 1))).size).toBe(1);
  });

  it("offers no controls and no numbers while it opens", () => {
    const { container } = draw({ stage: 1, input: undefined });
    expect(container.querySelector("svg.gb-anchoring")).not.toBeNull();
    expect(container.querySelector("[role=radiogroup]")!.closest(".invisible")).not.toBeNull();
    expect(words(container)).not.toMatch(/\d+ (wide|layers)/);
  });
});

describe("the prediction", () => {
  const gate = (values: Values) => {
    const all = { ...def.initialValues(SOLID_SPEC, 3, target), ...values };
    return draw({ stage: 3, values: all, verdict: values.total === undefined ? null : def.evaluate(all, target, 0, SOLID_SPEC) });
  };

  it("offers the count and named misses", () => {
    expect(choicesFor({ w: 3, d: 2, h: 3 })).toEqual([6, 12, 18, 21]);
    expect(choicesFor({ w: 1, d: 1, h: 1 })).toHaveLength(4);
    expect([6, 12, 18, 21, 8].map((total) => def.evaluate({ total }, target, 0, SOLID_SPEC))).toEqual([
      { correct: false, delta: -12, kind: "partial" },
      { correct: false, delta: -6, kind: "partial" },
      { correct: true, delta: 0 },
      { correct: false, delta: 3 },
      { correct: false, delta: -10, kind: "additive" },
    ]);
  });

  it("does not show or say the count in any view, in any language", async () => {
    for (const language of ["en", "de", "es", "fr", "pt"]) {
      await i18n.changeLanguage(language);
      const { container, unmount } = draw({ stage: 3, input: undefined });
      const radios = container.querySelectorAll<HTMLInputElement>("input[type=radio]");
      for (const radio of radios) {
        fireEvent.click(radio);
        expect(words(container)).not.toMatch(/18|solid\.|\{\{/);
      }
      unmount();
    }
    await i18n.changeLanguage("en");
  });

  it("outlines the layers an answer left out and says how many", () => {
    const { container } = gate({ total: 6 });
    expect(container.querySelector("[data-missed]")!.getAttribute("data-missed")).toBe("2");
    expect(container.textContent).toContain("12 missing");
    expect(container.textContent).toContain("2 layers were left out.");
  });

  it("gives the signed difference when no layer explains the answer", () => {
    const { container } = gate({ total: 21 });
    expect(container.querySelector("[data-missed]")).toBeNull();
    expect(container.textContent).toContain("your total: 21 (+3)");
  });

  it("adds the layers up once the answer is right", () => {
    expect(gate({ total: 18 }).container.textContent).toContain("6 + 6 + 6 = 18");
  });
});

describe("without the turning view", () => {
  it("one still picture carries the three measures, the same board and a way to try again", () => {
    let retried = 0;
    const still = render(
      <SolidStill spec={SOLID_SPEC} stage={3} values={{}} target={target} verdict={null} anchorT={1} changed={null} onRetry={() => retried++} />
    );
    const box = still.container.querySelector("svg")!.getAttribute("viewBox")!;
    expect([...still.container.querySelectorAll("svg text")].map((t) => t.textContent)).toEqual(["3", "2", "3"]);
    expect(words(still.container)).not.toContain("18");
    fireEvent.click(still.getByText("Try again"));
    expect(retried).toBe(1);
    still.unmount();
    expect(draw().container.querySelector("svg")!.getAttribute("viewBox")).toBe(box);
  });
});
