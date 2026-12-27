import type { LearningModuleInput } from "@versado/validation";

/**
 * Algebra, lesson 2. In its own file because the web app also bundles it as the public sample lesson
 * (`apps/web/src/lib/sample-lesson.ts`): keep this file free of everything but types.
 */
export const squareOfASum: LearningModuleInput = {
  id: "math-binomial-square-01",
  trackId: "mathematics",
  chapterId: "math-algebra",
  position: 1,
  title: "The square of a sum",
  interactive: "binomial-square",
  estimatedMinutes: 4,
  status: "published",
  spec: {
    targetSkill: "(a + b)² splits into a², two a·b strips and b² — never just a² + b².",
    cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
    stage1Anchoring: {
      visualMetaphor:
        "A large square is sliced by one vertical and one horizontal cut into four pieces that pull apart and snap back.",
      caption: "One square, two cuts, four pieces.",
      durationSeconds: 8,
      pretrainingElements: [
        { label: "Long side a", colorToken: "blue" },
        { label: "Short side b", colorToken: "emerald" },
      ],
    },
    stage2Exploration: {
      first: { prompt: "Slide b, the short side. Which pieces change?", variableName: "b" },
      prompt: "Slide a and b. Watch each piece resize.",
      controls: [
        {
          controlType: "slider",
          variableName: "a",
          label: "a",
          min: 1,
          max: 8,
          step: 1,
          initial: 6,
          colorToken: "blue",
          visualSignaling: "The a-square and both strips pulse as a changes",
        },
        {
          controlType: "slider",
          variableName: "b",
          label: "b",
          min: 1,
          max: 5,
          step: 1,
          initial: 3,
          colorToken: "emerald",
          visualSignaling: "The b-square and both strips pulse as b changes",
        },
      ],
      spatialContiguityRules: [
        "Each piece shows its own area inside it",
        "Side lengths sit on the edges they measure",
      ],
    },
    stage3Prediction: {
      icapTarget: "interactive",
      challengePrompt: "a is 3, b is 2. Predict the total area.",
      userAction:
        "Pick the total area from four boxes (the truth and three named misconceptions), then reveal",
      target: { a: 3, b: 2 },
      tolerance: 0,
      adaptiveFeedback: {
        onCommonMisconception: "The dashed strips are the pieces your answer left out.",
        onSuccess: "Two squares plus two strips — every piece counted.",
        byKind: {
          doubled: "Doubling adds the sides. Squaring fills the square — count every piece inside.",
        },
      },
    },
    stage4Formalization: {
      formalExpression: "(a + b)² = a² + 2ab + b²",
      caption: "Each symbol is one piece you just measured.",
      colorMapping: [
        { symbol: "a²", matchesVisual: "Large square", colorToken: "blue" },
        { symbol: "2ab", matchesVisual: "Two side strips", colorToken: "ink" },
        { symbol: "b²", matchesVisual: "Small corner square", colorToken: "emerald" },
      ],
    },
    retentionHooks: {
      interleavedVariation: "Same identity with a = 5 and b = 1.",
      spacedReviewPrompt: "a is 5, b is 1. Predict the total area.",
      reviewOnSuccess: "Total 36: 25 + 5 + 5 + 1 — every piece counted.",
      reviewTarget: { a: 5, b: 1 },
      reviewVariants: [
        { prompt: "a is 4, b is 3. Predict the total area.", target: { a: 4, b: 3 }, onSuccess: "Total 49: 16 + 12 + 12 + 9 — every piece counted." },
        { prompt: "a is 6, b is 2. Predict the total area.", target: { a: 6, b: 2 }, onSuccess: "Total 64: 36 + 12 + 12 + 4 — every piece counted." },
      ],
      reviewIntervalsDays: [1, 7],
    },
    practice: {
      items: [
        { prompt: "Watch four pieces add up: 16 + 8 + 8 + 4.", fade: "guided", target: { a: 4, b: 2 }, presetControls: [] },
        { prompt: "The two squares are counted. Add the strips.", fade: "assisted", target: { a: 5, b: 2, squares: 1 }, presetControls: ["squares"] },
        { prompt: "On your own: a is 6, b is 3. Total area?", fade: "autonomous", target: { a: 6, b: 3 }, presetControls: [] },
      ],
    },
  },
};
