import { describe, expect, it } from "bun:test";
import type { LearningModule } from "@versado/core";
import { allDiagnoses, diagnosis } from "./diagnosis";
import { getInteractive, type Values } from "./interactives";

// A variable keeps the API's sources out of the web type check; the content itself is validated on load.
const contentPath = "../../../../api/src/content";
const { loadLearningContent } = (await import(contentPath)) as { loadLearningContent: () => { modules: LearningModule[] }[] };
const published = loadLearningContent()[0]!.modules.filter((m) => m.status === "published");
const lesson = (id: string) => published.find((m) => m.id === id)!;

/** What the learner reads after committing `values` for `target`. */
function read(id: string, values: Values, target: Values) {
  const { interactive, spec } = lesson(id);
  const fb = spec.stage3Prediction.adaptiveFeedback;
  const verdict = getInteractive(interactive)!.evaluate(values, target, 0, spec);
  return { text: diagnosis(fb, verdict), verdict, fb };
}

describe("diagnosis", () => {
  const fb = { onCommonMisconception: "gap", onSignError: "flip", byKind: { signUp: "up", height: "height" } };
  it("prefers the needed direction, then the kind, then the neutral hints", () => {
    expect(diagnosis(fb, { kind: "sign", needed: "up" })).toBe("up");
    expect(diagnosis(fb, { kind: "sign", needed: "down" })).toBe("flip");
    expect(diagnosis(fb, { kind: "height" })).toBe("height");
    expect(diagnosis(fb, {})).toBe("gap");
    expect(allDiagnoses(fb)).toEqual(["gap", "flip", "up", "height"]);
  });
});

describe("direction hints describe the learner's own answer", () => {
  it("slope: the lesson falls, its review climbs", () => {
    const { spec } = lesson("math-linear-slope-01");
    const inLesson = read("math-linear-slope-01", { m: 1.5 }, spec.stage3Prediction.target);
    expect(inLesson.verdict.needed).toBe("down");
    expect(inLesson.text).toContain("Your line climbs");
    expect(inLesson.text).toContain("negative slope");
    const inReview = read("math-linear-slope-01", { m: -1.5 }, spec.retentionHooks.reviewTarget);
    expect(inReview.verdict.needed).toBe("up");
    expect(inReview.text).toContain("Your line falls");
    expect(inReview.text).toContain("positive slope");
  });

  it("parabola: the lesson opens down, its review up", () => {
    const { spec } = lesson("math-quad-shape-01");
    expect(read("math-quad-shape-01", { a: 3 }, spec.stage3Prediction.target).text).toContain("Your curve opens up");
    expect(read("math-quad-shape-01", { a: -3 }, spec.retentionHooks.reviewTarget).text).toContain("Your curve opens down");
  });

  it("holds for every slope and parabola target: lesson, practice and review, in both directions", () => {
    let checked = 0;
    for (const m of published.filter((x) => ["slope-intercept", "parabola"].includes(x.interactive))) {
      const { spec } = m;
      const targets = [spec.stage3Prediction.target, spec.retentionHooks.reviewTarget, ...(spec.practice?.items ?? []).map((i) => i.target)];
      const def = getInteractive(m.interactive)!;
      const names = spec.stage2Exploration.controls.map((c) => c.variableName);
      const name = ["m", "b", "a"].find((n) => names.includes(n)); // the control whose sign is a direction
      if (!name) continue;
      // Mirror the target too, so each text is tested against a goal of either sign.
      const mirrored = targets.map((t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, /^y/.test(k) && name !== "b" ? -v : v])));
      for (const target of [...targets, ...mirrored]) {
        const goal = def.solve(target, spec)[name]!;
        if (goal === 0) continue;
        const { text, verdict, fb } = read(m.id, { ...def.solve(target, spec), [name]: -goal }, target);
        expect({ id: m.id, kind: verdict.kind, needed: verdict.needed }).toEqual({ id: m.id, kind: "sign", needed: goal > 0 ? "up" : "down" });
        // The words may name only the learner's own direction, never the opposite one.
        if (goal > 0) expect(text).not.toMatch(/climbs|opens up/);
        else expect(text).not.toMatch(/falls|opens down/);
        expect(fb.onSignError).not.toMatch(/climbs|falls|opens (up|down)/);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(12);
  });
});
