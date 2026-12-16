export const fontFamily = {
  sans: 'Figtree, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  mono: 'JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
} as const;

/** The seven sizes of the app's chrome. `2xl` is for numerals and answer choices only. */
export const fontSize = {
  "2xs": ["0.6875rem", { lineHeight: "0.875rem" }], // 11px: nav, count badges
  xs: ["0.75rem", { lineHeight: "1rem" }], // 12px: captions
  sm: ["0.875rem", { lineHeight: "1.25rem" }], // 14px: meta, compact buttons
  base: ["1rem", { lineHeight: "1.5rem" }], // 16px: body, buttons, inputs
  lg: ["1.125rem", { lineHeight: "1.75rem" }], // 18px: titles
  xl: ["1.375rem", { lineHeight: "1.75rem" }], // 22px: headlines, stat values
  "2xl": ["1.5rem", { lineHeight: "2rem" }], // 24px
  display: ["1.75rem", { lineHeight: "2rem" }], // 28px: page titles
} as const;

export const fontWeight = {
  thin: "100",
  extralight: "200",
  light: "300",
  normal: "400",
  medium: "500",
  semibold: "600",
  bold: "700",
  extrabold: "800",
  black: "900",
} as const;

export const letterSpacing = {
  tighter: "-0.05em",
  tight: "-0.025em",
  normal: "0em",
  wide: "0.025em",
  wider: "0.05em",
  widest: "0.1em",
} as const;

export type FontSizeScale = keyof typeof fontSize;
export type FontWeightScale = keyof typeof fontWeight;
