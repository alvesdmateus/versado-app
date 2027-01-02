import { describe, expect, it } from "bun:test";
import { loadLearningContent } from "./index";
import { algebraChapter, algebraModules } from "./mathematics";

describe("learning content", () => {
  const content = loadLearningContent();

  it("parses every track and module against the bible-derived schema", () => {
    expect(content.length).toBeGreaterThan(0);
    for (const { modules } of content) expect(modules.length).toBeGreaterThan(0);
  });

  it("uses unique module ids and positions per track", () => {
    for (const { modules } of content) {
      expect(new Set(modules.map((m) => m.id)).size).toBe(modules.length);
      expect(new Set(modules.map((m) => m.position)).size).toBe(modules.length);
    }
  });

  it("uses unique chapter ids and positions per track", () => {
    for (const { chapters } of content) {
      expect(new Set(chapters.map((c) => c.id)).size).toBe(chapters.length);
      expect(new Set(chapters.map((c) => c.position)).size).toBe(chapters.length);
    }
  });

  it("keeps Algebra, Vectors & matrices, then Trig, Growth and Calculus in Mathematics", () => {
    expect(content.map((c) => c.track.id)).toEqual(["mathematics", "programming", "electronics", "artificial-intelligence"]);
    expect(content[0]!.track).toMatchObject({ id: "mathematics", title: "Mathematics", domain: "mathematics" });
    expect(content[0]!.chapters.map((c) => c.id)).toEqual([
      "math-algebra",
      "math-vectors",
      "math-trig",
      "math-growth",
      "math-calculus",
    ]);
    expect(content[0]!.chapters[0]).toMatchObject({ id: "math-algebra", title: "Algebra" });
    expect(content[0]!.modules.filter((m) => m.chapterId === "math-algebra")).toHaveLength(15);
    expect(content[0]!.modules.filter((m) => m.chapterId === "math-vectors").map((m) => m.id)).toEqual([
      "math-point-01",
      "math-vector-01",
      "math-vector-sum-01",
      "math-matrix-stretch-01",
      "math-matrix-columns-01",
      "math-matrix-rotation-01",
      "math-transform-order-01",
      "math-determinant-01",
      "math-singular-01",
      "math-inverse-01",
      "math-linear-system-01",
      "math-eigenvector-01",
    ]);
    // Chapters 3–5 publish one lesson per PR, in course order; a chapter goes live with its first lesson.
    const laterChapters = ["math-trig", "math-growth", "math-calculus"];
    const publishedLater = ["math-trig-radians-01", "math-trig-sincos-01", "math-trig-tangent-01", "math-trig-waves-01", "math-trig-identity-01", "math-growth-race-01", "math-exponent-folding-01", "math-compound-growth-01", "math-logarithm-01", "math-log-scale-01", "math-secant-01", "math-derivative-01", "math-extrema-01", "math-integral-01", "math-ftc-01"];
    for (const chapterId of laterChapters) {
      const lessons = content[0]!.modules.filter((m) => m.chapterId === chapterId);
      expect(lessons).toHaveLength(5);
      const live = lessons.some((m) => publishedLater.includes(m.id));
      expect({ chapterId, status: content[0]!.chapters.find((c) => c.id === chapterId)!.status }).toEqual({ chapterId, status: live ? "published" : "draft" });
    }
    expect(
      content[0]!.modules.filter((m) => laterChapters.includes(m.chapterId) && m.status === "published").map((m) => m.id),
    ).toEqual(publishedLater);
    // Vectors lessons 20–26 were published one per PR, in order.
    expect(
      content[0]!.modules.filter((m) => m.chapterId === "math-vectors" && m.position >= 20 && m.status === "published").map((m) => m.id),
    ).toEqual(["math-matrix-rotation-01", "math-transform-order-01", "math-determinant-01", "math-singular-01", "math-inverse-01", "math-linear-system-01", "math-eigenvector-01"]);
    for (const { track, chapters, modules } of content) {
      expect(chapters.every((c) => c.trackId === track.id)).toBe(true);
      for (const module of modules) {
        expect(module.trackId).toBe(track.id);
        expect(chapters.some((c) => c.id === module.chapterId && c.trackId === module.trackId)).toBe(true);
      }
    }
  });

  it("publishes the Electronics course lesson by lesson, the rest of its 17 breadboard lessons hidden as drafts", () => {
    // One PR per lesson, in course order; a chapter goes live with its first lesson.
    const published = ["el-loop-01", "el-led-direction-01", "el-strips-01", "el-switch-01", "el-resistor-01", "el-resistance-01", "el-pick-resistor-01", "el-series-parallel-01", "el-potentiometer-01"];
    const electronics = content.find((c) => c.track.id === "electronics")!;
    expect(electronics.track).toMatchObject({ title: "Electronics", domain: "engineering", status: "published" });
    expect(electronics.chapters.map((c) => [c.id, c.status])).toEqual([
      ["el-loops", "published"],
      ["el-resistance", "published"],
      ["el-devboards", "draft"],
      ["el-builds", "draft"],
    ]);
    const counts = electronics.chapters.map((ch) => electronics.modules.filter((m) => m.chapterId === ch.id).length);
    expect(counts).toEqual([4, 5, 5, 3]);
    expect(electronics.modules.filter((m) => m.chapterId === "el-loops").map((m) => m.id)).toEqual([
      "el-loop-01",
      "el-led-direction-01",
      "el-strips-01",
      "el-switch-01",
    ]);
    for (const m of electronics.modules) {
      expect({ lesson: m.id, status: m.status }).toEqual({ lesson: m.id, status: published.includes(m.id) ? "published" : "draft" });
      expect(m.interactive).toBe("breadboard");
      expect(m.spec.stage3Prediction.adaptiveFeedback.byKind).toBeDefined();
    }
  });

  it("opens the Artificial Intelligence course with its four chapters, in teaching order", () => {
    const ai = content.find((c) => c.track.id === "artificial-intelligence")!;
    expect(ai.track).toMatchObject({ title: "Artificial Intelligence", status: "published" });
    expect(ai.chapters.map((c) => [c.id, c.status])).toEqual([["ai-learning", "published"], ["ai-neurons", "published"], ["ai-training", "published"], ["ai-attention", "published"]]);
    expect(ai.modules.map((m) => m.id)).toEqual(["ai-rule-01", "ai-misses-01", "ai-downhill-01", "ai-step-size-01", "ai-memorise-01",
      "ai-inputs-01", "ai-threshold-01", "ai-border-01", "ai-layers-01", "ai-digits-01",
      "ai-blame-01", "ai-share-01", "ai-votes-01", "ai-valleys-01",
      "ai-tokens-01", "ai-words-01", "ai-agree-01", "ai-shares-01", "ai-look-01", "ai-facts-01"]);
    expect(ai.modules.every((m) => m.status === "published")).toBe(true);
  });

  it("keeps the AI course's formal names for Stage 4", () => {
    const FORMAL = /\b(weights?|cost|gradient|learning rate|overfit\w*|training|parameters?|slope|bias|squash|sigmoid|activation|hidden layer|backprop\w*|batch\w*|stochastic|local minimum|tokens?|embeddings?|dot product|softmax|attention|transformers?)\b/i;
    for (const { id, spec } of content.find((c) => c.track.id === "artificial-intelligence")!.modules) {
      const { stage1Anchoring, stage2Exploration, stage3Prediction, practice } = spec;
      const early = JSON.stringify([stage1Anchoring.caption, stage1Anchoring.pretrainingElements, stage2Exploration.prompt, stage2Exploration.first?.prompt, stage2Exploration.controls.map((c) => c.label), stage3Prediction.challengePrompt, stage3Prediction.adaptiveFeedback, practice!.items.map((i) => i.prompt)]);
      expect({ id, formal: early.match(FORMAL)?.[0] }).toEqual({ id, formal: undefined });
    }
  });

  it("rejects a chapter belonging to another course", () => {
    const original = algebraChapter.trackId;
    try {
      algebraChapter.trackId = "another-course";
      expect(() => loadLearningContent()).toThrow('Chapter "math-algebra" belongs to');
    } finally {
      algebraChapter.trackId = original;
    }
  });

  it("rejects lessons belonging to another course or chapter", () => {
    const module = algebraModules[0]!;
    const { trackId, chapterId } = module;
    try {
      module.trackId = "another-course";
      expect(() => loadLearningContent()).toThrow("must belong to track");
      module.trackId = trackId;
      module.chapterId = "another-chapter";
      expect(() => loadLearningContent()).toThrow("must belong to track");
    } finally {
      module.trackId = trackId;
      module.chapterId = chapterId;
    }
  });

  it("publishes every Algebra lesson in teaching order", () => {
    const algebra = content[0]!.modules.filter((m) => m.chapterId === "math-algebra");
    expect(algebra.filter((m) => m.status === "published").map((m) => m.id)).toEqual([
      "math-area-product-01",
      "math-binomial-square-01",
      "math-factoring-01",
      "math-linear-slope-01",
      "math-linear-intercept-01",
      "math-slope-intercept-01",
      "math-linear-inequality-01",
      "math-quad-shape-01",
      "math-quad-vertex-01",
      "math-quad-general-01",
      "math-quad-complete-square-01",
      "math-quad-roots-01",
      "math-equation-intersection-01",
      "math-system-parallel-01",
      "math-difference-of-squares-01",
    ]);
    expect(algebra.filter((m) => m.status === "draft")).toEqual([]);
  });

  it("adds Programming (software) with its published Values & names chapter in teaching order", () => {
    const programming = content.find((c) => c.track.id === "programming")!;
    expect(programming.track).toMatchObject({ domain: "software", status: "published" });
    expect(programming.chapters.map((c) => [c.id, c.status])).toEqual([["py-values", "published"]]);
    expect(programming.modules.map((m) => m.id)).toEqual([
      "py-variable-01",
      "py-update-01",
      "py-copy-01",
      "py-swap-01",
      "py-types-01",
    ]);
    expect(programming.modules.every((m) => m.status === "published" && m.spec.practice)).toBe(true);
  });

  /** Lessons whose practice skips a step of the fading help, and why. */
  const FADING_EXCEPTIONS: Record<string, string> = {
    "math-quad-roots-01": "Its one unknown is k: setting it for the learner would be the whole answer.",
    "py-swap-01": "Its one question is a single pick, with nothing to set beforehand.",
  };

  it("practises every published lesson with help that fades: watch, finish, do it alone", () => {
    const published = content.flatMap((c) => c.modules).filter((m) => m.status === "published");
    for (const { id, spec } of published) {
      const steps = [...new Set(spec.practice?.items.map((i) => i.fade))];
      expect({ id, steps }).toEqual({ id, steps: id in FADING_EXCEPTIONS ? ["guided", "autonomous"] : ["guided", "assisted", "autonomous"] });
    }
    for (const id of Object.keys(FADING_EXCEPTIONS)) expect(published.some((m) => m.id === id)).toBe(true);
  });

  it("only references prerequisites that exist in the same track", () => {
    for (const { modules } of content) {
      const ids = new Set(modules.map((m) => m.id));
      for (const m of modules) for (const p of m.prerequisites) expect(ids.has(p)).toBe(true);
    }
  });

  it("writes formulas without combining marks, which Figtree draws as empty boxes", () => {
    // e.g. "x⃗" (x + U+20D7) rendered as "x□" in the lesson player.
    const combining = /[̀-ͯ᪰-᫿᷀-᷿⃐-⃿︠-︯]/u;
    for (const { modules } of content) {
      for (const m of modules) {
        const { formalExpression, colorMapping } = m.spec.stage4Formalization;
        for (const text of [formalExpression, ...colorMapping.map((c) => c.symbol)]) {
          expect({ lesson: m.id, text, combining: combining.test(text) }).toEqual({ lesson: m.id, text, combining: false });
        }
      }
    }
  });

  it("names the vertex only from Stage 4 of the lesson that teaches it", () => {
    const { spec } = algebraModules.find((m) => m.id === "math-quad-vertex-01")!;
    const { adaptiveFeedback, challengePrompt } = spec.stage3Prediction;
    const before = [
      spec.stage1Anchoring.caption,
      spec.stage2Exploration.prompt,
      challengePrompt,
      adaptiveFeedback.onCommonMisconception,
      adaptiveFeedback.onSuccess,
      ...Object.values(adaptiveFeedback.byKind ?? {}),
    ];
    for (const text of before) expect({ text, formal: /vertex|symmetry|parabola/i.test(text) }).toEqual({ text, formal: false });
    expect(spec.stage4Formalization.caption).toContain("vertex");
  });

  it("never publishes a lesson whose prerequisite is still a draft", () => {
    // The API hides drafts, so such a lesson could never unlock.
    for (const { modules } of content) {
      const status = new Map(modules.map((m) => [m.id, m.status]));
      for (const m of modules.filter((m) => m.status === "published")) {
        for (const p of m.prerequisites) expect({ lesson: m.id, prerequisite: p, status: status.get(p) }).toEqual({ lesson: m.id, prerequisite: p, status: "published" });
      }
    }
  });
});
