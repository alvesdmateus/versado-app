export const radii = {
  none: "0",
  control: "var(--radius-control)", // 5px: buttons, inputs, chips
  panel: "var(--radius-panel)", // 6px: cards, dialogs
  full: "9999px", // pegs, rails, switches, status pills
} as const;

export type RadiiScale = keyof typeof radii;
