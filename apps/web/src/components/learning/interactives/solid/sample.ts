import type { ModuleSpec } from "@versado/core";

/**
 * The reference box of the visual guide, 3 × 2 × 3, in the shape of a lesson. **Not a lesson:** no course holds it.
 * The tests and the browser check draw the board with it until Geometry has lessons of its own.
 */
export const SOLID_SPEC: ModuleSpec = {
  targetSkill: "A box holds as many cubes as one layer has, times the number of layers.",
  cognitiveLoadBudget: { maxSimultaneousVariables: 1, onScreenWordLimit: 25 },
  stage1Anchoring: {
    visualMetaphor: "A box built from equal layers, seen from its corner",
    caption: "From above, a box hides its layers.",
    durationSeconds: 3,
    pretrainingElements: [{ label: "Layers", colorToken: "violet" }],
  },
  stage2Exploration: {
    prompt: "Look from above, then from the corner. What was hidden?",
    controls: [
      { controlType: "slider", variableName: "h", label: "Layers", min: 1, max: 3, step: 1, initial: 3, colorToken: "violet", visualSignaling: "A layer appears or goes" },
    ],
    fixed: { w: 3, d: 2 },
    spatialContiguityRules: ["Each length sits on its own edge"],
  },
  stage3Prediction: {
    icapTarget: "constructive",
    challengePrompt: "How many cubes fill this box?",
    userAction: "Pick the number of cubes",
    target: { w: 3, d: 2, h: 3 },
    tolerance: 0,
    adaptiveFeedback: {
      onCommonMisconception: "Some cubes show more than one face. Count one layer first.",
      onSuccess: "Three layers of six.",
      byKind: { partial: "The dashed layers are the ones your answer left out.", additive: "Adding measures the edges. Count the cubes in one layer." },
    },
  },
  stage4Formalization: {
    formalExpression: "3 × 2 × 3 = 18",
    caption: "Cubes in one layer, times the layers.",
    colorMapping: [{ symbol: "18", matchesVisual: "All the cubes", colorToken: "ink" }],
  },
  retentionHooks: {
    interleavedVariation: "Another floor and another height",
    spacedReviewPrompt: "How many cubes fill this box?",
    reviewTarget: { w: 4, d: 2, h: 2 },
    reviewOnSuccess: "Two layers of eight.",
    reviewVariants: [],
    reviewIntervalsDays: [1, 7],
  },
};
