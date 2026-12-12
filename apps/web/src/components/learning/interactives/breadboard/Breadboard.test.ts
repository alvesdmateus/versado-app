import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ModuleSpec } from "@versado/core";
import { getInteractive } from "../index";
import type { BoardProps, Values } from "../types";
import { applyControls, breadboard, missOf, trayOf } from "./Breadboard";
import { gateScenes, KIND_CODES, scene, SCENE_IDS } from "./scenes";
import { holeExists } from "@/lib/circuit";
import { FOOTPRINTS, geometry, isPlaceable } from "./geometry";
import { describeBuild } from "./describe";

/** A draft-shaped spec: stage 2 bench (scene 0, LED + resistor tray, wires, power toggle), A/B/C gate. */
const spec = {
  targetSkill: "Current needs a closed loop through the LED the right way round.",
  cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
  stage1Anchoring: { visualMetaphor: "A loop closes and the light comes on", caption: "Close the loop, the light comes on", durationSeconds: 6, pretrainingElements: [{ label: "Light", colorToken: "rose" }] },
  stage2Exploration: {
    prompt: "Build a loop that lights the LED",
    controls: [{ controlType: "toggle", variableName: "power", label: "Power", min: 0, max: 1, step: 1, initial: 0, colorToken: "amber", visualSignaling: "dots move", stateLabels: ["Off", "On"] }],
    fixed: { scene: 0, trayA: 0, trayB: 1, wires: 1 },
    spatialContiguityRules: [],
  },
  stage3Prediction: {
    icapTarget: "constructive",
    challengePrompt: "Which board lights up?",
    userAction: "Pick a board",
    target: { sceneA: 2, sceneB: 1, sceneC: 3, answer: 1 },
    tolerance: 0,
    adaptiveFeedback: { onCommonMisconception: "Look at that board's loop", onSuccess: "Only B closes the loop the right way" },
  },
  stage4Formalization: { formalExpression: "loop", caption: "Current flows round a closed loop", colorMapping: [{ symbol: "I", matchesVisual: "dots", colorToken: "amber" }] },
  retentionHooks: { interleavedVariation: "x", spacedReviewPrompt: "Which board lights?", reviewTarget: { sceneA: 4, sceneB: 1, answer: 1 }, reviewOnSuccess: "Yes", reviewIntervalsDays: [1, 7] },
} as unknown as ModuleSpec;

function render(props: Partial<BoardProps>) {
  return renderToStaticMarkup(
    createElement(breadboard.Board, {
      spec,
      stage: 2,
      values: breadboard.initialValues(spec, 2, spec.stage3Prediction.target),
      target: spec.stage3Prediction.target,
      verdict: null,
      anchorT: 1,
      changed: null,
      ...props,
    }),
  );
}

describe("scene catalog", () => {
  it("only uses holes that exist and footprints the workbench can snap to", () => {
    for (const id of SCENE_IDS) {
      const s = scene(id);
      const geo = geometry(s.layout, s.build);
      for (const part of s.build.parts) {
        for (const h of Object.values(part.pins)) expect(h && (holeExists(h, s.layout) || geo.at(h) !== null)).toBeTruthy();
        if (!isPlaceable(part.kind)) continue;
        // Legs sit exactly one footprint apart (so they could have been dropped there).
        const pts = FOOTPRINTS[part.kind].map(([pin]) => geo.at(part.pins[pin]!)!);
        const [a, b] = [pts[0]!, pts[pts.length - 1]!];
        const span = FOOTPRINTS[part.kind][FOOTPRINTS[part.kind].length - 1]![1];
        expect(Math.round(Math.hypot(b.x - a.x, b.y - a.y))).toBe(span * 20);
      }
    }
  });

  it("returns fresh copies and falls back to the empty bench", () => {
    const a = scene(1);
    a.build.parts.pop();
    expect(scene(1).build.parts.length).toBe(a.build.parts.length + 1);
    expect(scene(999).layout).toEqual(scene(0).layout);
  });

  it("reads gate boards in letter order and stops at the first gap", () => {
    expect(gateScenes({ sceneA: 2, sceneB: 1, sceneC: 3, answer: 1 })).toEqual([2, 1, 3]);
    expect(gateScenes({ sceneA: 2, sceneC: 3 })).toEqual([2]);
    expect(gateScenes({ sceneA: 2, sceneB: 1, sceneC: 3, sceneD: 4 })).toEqual([2, 1, 3]);
  });
});

describe("breadboard definition", () => {
  it("is registered under its content slug", () => {
    expect(getInteractive("breadboard")).toBe(breadboard);
  });

  it("limits the tray to two kinds and maps spec controls onto parts", () => {
    expect(trayOf({ trayA: 0, trayB: 1 })).toEqual(["led", "resistor"]);
    expect(trayOf({ trayA: 2, trayB: 2 })).toEqual(["switch"]);
    expect(trayOf({})).toEqual([]);
    expect(KIND_CODES[trayOf({ trayA: 4 })[0] === "buzzer" ? 4 : -1]).toBe("buzzer");
    const build = applyControls(scene(1).build, { ohms: 1000, power: 1 } as Values);
    expect(build.parts.find((p) => p.id === "r1")!.props.ohms).toBe(1000);
    expect(build.parts.find((p) => p.id === "led1")!.props.ohms).toBeUndefined();
  });

  it("gates on one multiple-choice control built from the target's boards", () => {
    const controls = breadboard.predictionControls(spec, spec.stage3Prediction.target);
    expect(controls).toHaveLength(1);
    expect(controls[0]!.choices).toEqual([0, 1, 2]);
    expect(controls[0]!.choiceLabels?.[2]).toBe("lesson.choice.breadboard.c");
    expect(breadboard.predictionControls(spec, spec.retentionHooks.reviewTarget)[0]!.choices).toEqual([0, 1]);
    expect(breadboard.initialValues(spec, 3, spec.stage3Prediction.target)).toEqual({});
    expect(breadboard.initialValues(spec, 2, {})).toEqual({ power: 0 });
  });

  it("names the picked board's fault instead of grading it", () => {
    const target = spec.stage3Prediction.target;
    expect(breadboard.evaluate({ answer: 1 }, target, 0, spec)).toEqual({ correct: true, delta: 0 });
    expect(breadboard.evaluate({ answer: 0 }, target, 0, spec).kind).toBe("reversed");
    expect(breadboard.evaluate({ answer: 2 }, target, 0, spec).kind).toBe("open");
    expect(breadboard.evaluate({ answer: 0 }, spec.retentionHooks.reviewTarget, 0, spec).kind).toBe("burnt");
    expect(breadboard.evaluate({}, target, 0, spec).correct).toBe(false);
    expect(missOf("short")).toBe("short");
    expect(missOf("off")).toBe("open");
    expect(breadboard.solve(target)).toEqual({ answer: 1 });
  });
});

describe("gate descriptions", () => {
  it("describes each board part by part, LED legs by length, battery terminals by sign", () => {
    const t = (key: string, vars: Record<string, string> = {}) => `${key.split(".").pop()}(${Object.values(vars).join(",")})`;
    const text = describeBuild(scene(2).build, t);
    expect(text).toContain("led(d6,d5)");
    expect(text).toContain("wire(terminal(+),a2)");
    expect(text).toContain("part(b2,b5,resistor())");
    expect(text).not.toContain("supply");
  });
});

describe("breadboard rendering", () => {
  it("keeps one outer size across every stage", () => {
    const boxes = [1, 2, 3, 4].map((stage) => /viewBox="([^"]+)"/.exec(render({ stage: stage as 1 | 2 | 3 | 4 }))![1]);
    expect(new Set(boxes).size).toBe(1);
  });

  it("draws a tray of at most two kinds plus the wire tool, and hides the own power switch under a power control", () => {
    const html = render({ input: { controls: [{ variableName: "power", label: "Power", min: 0, max: 1, step: 1, colorToken: "amber" }], onChange: () => {} } });
    expect(html.match(/data-bb-tray="/g)).toHaveLength(2);
    expect(html).toContain('aria-pressed="false"');
    expect(html).not.toContain('role="switch"');
  });

  it("is silent in Stage 1", () => {
    const html = render({ stage: 1, anchorT: 0.3 });
    expect(html).toContain("gb-anchoring");
    expect(html).not.toContain("data-bb-tray");
  });

  it("shows the gate boards, marks the pick, and powers them only after the check", () => {
    const before = render({ stage: 3, values: { answer: 0 } });
    expect(before.match(/data-gate-board=/g)).toHaveLength(3);
    expect(before).toContain('data-gate-board="a" data-picked="true"');
    expect(before).not.toContain("data-flow");
  });
});
