/** Depth is a 1px seam, never a lift. These draw the hairline around a panel. */
export const shadows = {
  none: "none",
  card: "var(--shadow-card)",
  cardHover: "var(--shadow-card-hover)",
} as const;

export type ShadowScale = keyof typeof shadows;
