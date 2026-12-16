# @versado/ui

Shared React components for the Geoboard & Bands world. The design rules live in `apps/web/DESIGN.md`;
the values live in `apps/web/src/index.css`.

## Rules

- Style with the `gb-*` and `band-*` token utilities (`bg-gb-panel`, `text-gb-mute`, `rounded-control`), never a
  hex value or the old `primary-*` / `neutral-*` scales. Both themes then work without `dark:` variants.
- No focus styles in components: one `:focus-visible` rule in `index.css` covers the app.
- Disabled changes shape (seam fill or dashed border) and keeps the label readable; it does not just fade.
- Text is passed in by the caller, already translated. `IconButton` requires `aria-label`.
- Named exports, props named `<Component>Props`, native attributes extended and spread on the root element,
  `className` merged last through `cn`. New custom token utilities must be added to `src/lib/cn.ts`, or
  tailwind-merge will drop them.
- Pure presentation, no business logic.

## Components

| Component | Purpose |
|-----------|---------|
| `Button` | `primary` (one per screen), `secondary`, `ghost`, `danger` (confirms something irreversible); `sm` `md` `lg` |
| `IconButton` | 44px icon target: back, close, more |
| `Input` | Field with label, error, `leftElement`, `rightElement` |
| `Chip` | A filter that is on or off |
| `SegmentedControl` | Two to four exclusive choices, native radios |
| `Switch` | A setting that is on or off |
| `Card`, `CardHeader`, `CardContent` | Panel; `current` gives the ink border of the screen's next step |
| `ProgressBar` | 4px ink band on a seam rail |
| `CircularProgress`, `StatCard`, `StreakBadge`, `SocialButton`, `Divider` | Used by older screens |
| `BottomNav`, `Logo` | App shell |

## Tokens

`src/tokens/*.ts` mirrors the CSS variables for code that needs a value in JavaScript. `index.css` is the source.
