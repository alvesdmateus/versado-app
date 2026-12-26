import type { ColorToken } from "@versado/core";

/**
 * Content colour tokens plus the two that name no measured quantity of their own: red, the board's signal
 * band (current position, errors), and ink, for what two quantities make together.
 */
export type BandToken = ColorToken | "red" | "ink";

/**
 * The band each quantity wears, on its edge, its control and its symbol: the first one (x, a) blue, the second
 * (y, b) emerald, an independent third (z, c) violet. Their product belongs to neither, so it is ink.
 */
export const QUANTITY = { first: "blue", second: "emerald", third: "violet", product: "ink" } as const satisfies Record<string, BandToken>;

/** Map a colour token to its band colour (theme-aware CSS variable). */
export function bandColor(token: BandToken): string {
  return token === "ink" ? INK : `var(--color-band-${token})`;
}

export const INK = "var(--color-gb-ink)";
export const MUTE = "var(--color-gb-mute)";
export const SEAM = "var(--color-gb-seam)";
export const PEG = "var(--color-gb-peg)";
export const PANEL = "var(--color-gb-panel)";
export const GROUND = "var(--color-gb-ground)";

/** Translucent fill of a band colour for areas. Ink is far darker than a band, so it takes less: more would bury the labels on it. */
export function bandFill(token: BandToken, percent = 22): string {
  return `color-mix(in srgb, ${bandColor(token)} ${token === "ink" ? Math.round(percent * 0.4) : percent}%, transparent)`;
}

/**
 * What a wrong prediction left out or should have been, on every board: an ink outline, dashed, with the signed
 * difference written on it. A miss is something to look at, not a warning, so it is never red. Red stays for
 * real errors: a TypeError, a burnt LED, a save that failed.
 */
export const MISS = INK;
export const missFill = (percent: number) => bandFill("ink", percent);

export function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

export function fmt(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0$/, "");
}

export function signed(n: number): string {
  const s = fmt(Math.abs(n));
  return n > 0 ? `+${s}` : n < 0 ? `−${s}` : s;
}

/**
 * Whether a text is a quantity (a number, a side, an expression), set in JetBrains Mono, and not words,
 * set in Figtree. One word makes it words: "your total: 5"; a unit does not: "15 mA".
 */
export const isQuantity = (text: string) => !/\p{L}{2,}/u.test(text.replace(/\b(sin|cos|tan|log|det|lim|rad|ab|dx|dy|mA|Vf)\b/g, ""));
