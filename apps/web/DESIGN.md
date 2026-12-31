---
name: Versado
description: Skill tracks taught on a peg board, where every idea is a coloured band you stretch, predict, and see snap.
colors:
  gb-ground: "#eef1f4"
  gb-panel: "#f8fafb"
  gb-sunk: "#e3e7ec"
  gb-ink: "#1b1e23"
  gb-mute: "#56606b"
  gb-soft: "#5e6874"
  gb-seam: "#d3d9e0"
  gb-edge: "#7a8592"
  gb-peg: "#aeb8c3"
  band-red: "#c92a2e"
  band-amber: "#985107"
  band-emerald: "#166b51"
  band-blue: "#3a6ea5"
  band-violet: "#7b5ea7"
  band-rose: "#b83466"
  band-slate: "#5d6773"
  gb-ground-dark: "#14171c"
  gb-panel-dark: "#1b1f25"
  gb-ink-dark: "#e8ecf0"
typography:
  display:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-0.025em"
    fontFeature: "\"tnum\" 1"
  prompt:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.333
  hint:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  reading:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.2
  formula:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "24px"
    fontWeight: 700
  title:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 800
    lineHeight: 1.25
  wordmark:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "25px"
    fontWeight: 800
    letterSpacing: "-0.04em"
  body:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  meta:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.43
  label:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    fontFeature: "\"tnum\" 1"
  caption:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
  board-tag:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 700
    fontFeature: "\"tnum\" 1"
  board-tick:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 400
    fontFeature: "\"tnum\" 1"
  micro:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.27
  code:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "14px"
    fontWeight: 400
rounded:
  control: "5px"
  panel: "6px"
  rail: "2px"
  peg: "9999px"
spacing:
  lattice: "28px"
  gutter: "20px"
  gutter-lesson: "16px"
  stack-sm: "8px"
  stack-md: "12px"
  stack-lg: "16px"
  stack-xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.gb-ink}"
    textColor: "{colors.gb-ground}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 20px"
    height: "48px"
    width: "100%"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.gb-ink}"
    rounded: "{rounded.control}"
    padding: "0 20px"
    height: "48px"
  button-danger:
    backgroundColor: "{colors.band-red}"
    textColor: "{colors.gb-ground}"
    rounded: "{rounded.control}"
    padding: "0 20px"
    height: "48px"
  icon-button:
    backgroundColor: "transparent"
    textColor: "{colors.gb-ink}"
    rounded: "{rounded.control}"
    size: "44px"
  input:
    backgroundColor: "{colors.gb-panel}"
    textColor: "{colors.gb-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "48px"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.gb-mute}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "40px"
  chip-selected:
    backgroundColor: "{colors.gb-ink}"
    textColor: "{colors.gb-ground}"
  segmented-control:
    backgroundColor: "{colors.gb-sunk}"
    textColor: "{colors.gb-mute}"
    rounded: "{rounded.control}"
    padding: "2px"
  switch-on:
    backgroundColor: "{colors.gb-ink}"
    rounded: "{rounded.peg}"
    width: "44px"
    height: "24px"
  button-stepper:
    backgroundColor: "transparent"
    textColor: "{colors.gb-ink}"
    rounded: "{rounded.control}"
    size: "44px"
  board-panel:
    backgroundColor: "{colors.gb-ground}"
    rounded: "{rounded.panel}"
    padding: "8px"
  current-module-panel:
    backgroundColor: "{colors.gb-panel}"
    textColor: "{colors.gb-ink}"
    rounded: "{rounded.panel}"
    padding: "16px"
  bottom-nav:
    backgroundColor: "{colors.gb-panel}"
    textColor: "{colors.gb-mute}"
    height: "64px"
  bottom-nav-active:
    textColor: "{colors.gb-ink}"
  stage-rail:
    backgroundColor: "{colors.gb-seam}"
    rounded: "{rounded.peg}"
    height: "4px"
  stage-rail-current:
    backgroundColor: "{colors.gb-ink}"
  stage-rail-done:
    backgroundColor: "{colors.gb-ink}"
  due-badge:
    backgroundColor: "{colors.band-blue}"
    textColor: "#ffffff"
    rounded: "{rounded.peg}"
---

# Design System: Versado

## Overview

**Creative North Star: "Geoboard & Bands"**

Every idea is a coloured elastic band stretched between pegs on a lattice: pulled, snapped, compared. The whole app sits on a frosted-acrylic ground, cool near-white in light mode and dark graphite in dark mode, with a faint peg-dot lattice wherever space behaves like a plane. Everything that is not the board is graphite ink on that ground, separated by 1px hairline seams. Colour is reserved for the bands, for the symbols mapped to them, while the place you are at is a solid ink peg.

Density is low and deliberate: one prompt, one board, at most two controls, one action. The board is the content; chrome stays quiet and monochrome so that a band's colour always means something. Motion is physical rather than decorative: shapes settle onto pegs and stop exactly there, a released grip gives a small spring, and a wrong prediction draws the missing piece as a dashed, marching band with the difference written on the shape.

This world deliberately refuses the category default of white cards on blue, a brand-blue progress path, streak flames, and mascots, with one scoped exception: Ori, the learner's guide (see **Ori**). One world covers every tab: Learn, Review, Flashcards and Profile share the same controls, panels, type and states. The older flashcard screens were built on blue Tailwind scales; those scales still exist by name but now resolve to the tokens below (see **Compatibility Layer**), and the page layouts themselves are redesigned one story at a time.

**Key Characteristics:**
- Frosted ground plus 28px peg lattice; graphite ink; 1px seams instead of shadows.
- Colour lives only on the board, in symbols mapped to the board, and in one chrome signal (blue for "due").
- Figtree for people (800 titles, 600 actions, 400 prompts), JetBrains Mono 700 for quantities, tabular figures everywhere.
- Square-ish corners: 5px controls, 6px panels; pegs and rails fully round.
- Signature motion: 240ms spring snap; instant snap under reduced motion.

## Colors

A graphite-on-acrylic neutral set carrying a quarantined family of seven band colours, each retuned brighter for the dark ground.

### Primary
- **Signal Red** (band-red): the board's own band. It marks what failed or cannot be undone: a save that did not arrive, a dangerous circuit, deleting something. The place you are at is ink (VI 7.1), and so are a miss's words. Never decorative.

### Secondary
- **Due Blue** (band-blue): content band, and the one meaning colour allowed in chrome besides warnings: due reviews (dashed ring around a peg, the "N checks due" link, the nav badge), plus focus rings and text selection.
- **Correct Emerald** (band-emerald): content band; also the fill for the correct or target area on area boards.

### Tertiary
- **Band Amber, Band Violet, Band Rose, Band Slate**: content bands assigned per variable by the lesson spec (`colorToken`). Slate is the neutral band for controls that do not name a coloured quantity (for example "Total area", a marker). Areas use the same band as a translucent fill (22 to 45% `color-mix` with transparent), never a new hue.

### Neutral
- **Frosted Ground** (gb-ground): page and board ground, also the knockout stroke behind board labels.
- **Acrylic Panel** (gb-panel): raised-by-tone surfaces: bottom nav, the current-module panel, slider thumbs.
- **Sunk** (gb-sunk): wells one tone under the ground: segmented-control track, hover and pressed rows. Never a page ground.
- **Graphite Ink** (gb-ink): text, primary button fill, done pegs and the done path band, rectangle outlines.
- **Graphite Mute** (gb-mute): secondary text, meta lines, tick labels, guide dashes, inactive nav.
- **Graphite Soft** (gb-soft): the quietest text allowed (placeholders, chart ticks, fine print). 4.5:1 on ground, panel and sunk in both themes; nothing lighter may carry text.
- **Control Edge** (gb-edge): the outline of something you type in or switch (inputs, an off switch). 3:1 on every surface, which the seam is not.
- **Hairline Seam** (gb-seam): every border and divider, axes, empty rail segments, slider track.
- **Peg Grey** (gb-peg): lattice dots, locked-peg strokes, scrollbar thumb.

Dark mode (`.dark`) redefines the same tokens: ground #14171c, panel #1b1f25, sunk #252a32, ink #e8ecf0, mute #9aa4b0, soft #949eaa, seam #2b313a, edge #6c7682, peg #3d444e, and brighter bands (red #ff5d5f, amber #f4a259, emerald #45c79c, blue #74a6e6, violet #a98ad9, rose #f0709e, slate #9aa4b0).

### Named Rules
**The Quarantine Rule.** Colour appears only on the board, in symbols mapped to a band on the board, and in the chrome's two signals (red = this failed or cannot be undone; blue = due, and the focus ring). Every other chrome element is ink, mute, seam, sunk, or ground. Difficulty, price, plan and category labels are words in mute, not coloured pills.

**The Same Band Rule.** A quantity keeps one band colour across all four stages: its slider label, its board stroke, its board tag, and its symbol in the formula. Stage 4 colours symbols exactly like the bands the learner pulled.

**The Quantity Rule.** The first quantity (x, a) is band-blue, the second (y, b) band-emerald, and an independent third (z, c) band-violet; a figure with two variables uses two bands. What two quantities make together (ab, 2ab) belongs to neither, so it is ink, on the board and in the formula (`QUANTITY` in `bands.ts`; `ink` is allowed in `colorMapping`, never on a control). Each edge or axis carries its name where it ends, and a projection or a left-out region is told apart by dashes and words, not by a hue: on these boards a miss is a dashed ink outline that says how much is missing. The Vectors, Trigonometry, Algebra and Calculus chapters follow this today; the other Mathematics lessons keep their own bands until their chapter changes (`docs/colour-roles-mathematics.md`), and Programming and Electronics keep theirs. To check it by eye, open `brand/previews/index.html?shot=roles` on the dev server, in both themes and in greyscale.

**The Never-Only-Colour Rule.** A band colour is always paired with a position or a label on the board (knockout tags, dashed vs solid, peg size), so colour is never the sole cue.

**The Text-On-Tint Rule.** A band on its own 14% tint falls under 4.5:1. Text on a tint is the band pulled 20% to ink (`color-mix(in srgb, <band> 80%, gb-ink)`; the 700 step of the old scales).

## Typography

**Display Font:** Figtree (with ui-sans-serif, system-ui)
**Body Font:** Figtree
**Label/Mono Font:** JetBrains Mono (`--font-mono`), 700, for quantities (readings, side lengths, expressions) and code; other labels are Figtree with tabular figures

**Character:** One friendly geometric sans in weights 400 to 800. Heavy 800 titles with tight tracking give the board a confident caption; prompts and hints read as plain sentences at 400, actions at 600, so the title, the bands and the quantities carry the emphasis.

**Scale.** 11 (`text-2xs`), 12 (`text-xs`), 14 (`text-sm`), 16 (`text-base`, `text-hint`), 18 (`text-lg`, `text-prompt`), 20 (`text-reading`), 22 (`text-xl`), 28 (`text-display`; `text-3xl` is the same size). 24 (`text-2xl`) is for numerals and the formula only. Nothing is set below 11px. The landing and onboarding headers still set a 24px tile and 19px wordmark; they move to `Signature` with the remaining screens (VI 7.3).

### Hierarchy
- **Display** (800, 28px, 1.08, tracking -0.025em, balanced): page titles, the lesson title, the completion title and error titles (`text-display`).
- **Prompt** (400, 18px/24px, `text-prompt`): the one instruction above the board in Lesson and Review, balanced, announced with `aria-live`. An `h2` under the title.
- **Hint** (400, 16px/24px, `text-hint`): help towards the next move. After a miss it takes the prompt's place and says where to look, in ink. Also what opens a locked lesson, and what the checks are.
- **Reading** (mono 700, 20px/24px, `font-mono text-reading`): a slider's value and a numeric answer.
- **Formula** (mono 700, 24px; 20px on short phones): the Stage 4 expression.
- **Wordmark** (800, 25px, tracking -0.04em): "Versado" beside the 32px tile, only through `Signature`.
- **Title** (800, 18px): the current module in the path panel, track rows.
- **Body** (400, 16px): explanations, error and empty-state copy.
- **Meta** (400, 14px): track meta line (domain · progress · due), links such as "Change track".
- **Label** (600, 14px, tabular): slider labels (band-coloured), header sub-info.
- **Caption** (600, 12px): stage name beside the rail, module status under a peg.
- **Board Tag** (700, 13px scaled by crop factor k): values written on shapes, in mono when they are a quantity and in Figtree when they hold a word (`isQuantity`); they keep the size each board was laid out for, with a 4px ground-coloured knockout stroke.
- **Board Tick** (400, 11px, tabular, mute): axis numbers, knocked out 3px.
- **Micro** (`text-2xs`, 11px; nav labels 700 active, 600 inactive; the due badge). One or two words, never a sentence.
- **Labels are sentence case.** No uppercase, no letterspaced captions; a section is named by a Peg Divider.

### Named Rules
**The People And Quantities Rule.** Figtree speaks to the learner; JetBrains Mono 700 states a quantity. A label with a single word in it is words.

**The Tabular Rule.** Every number (values, ticks, minutes, counts) sets in tabular figures; `.gb-surface` turns them on for the whole world.

**The Label-On-The-Shape Rule.** Values sit on or beside the shape they describe, knocked out from what is drawn behind them; no detached legends on screen.

## Layout

Single column, mobile first, with a 576px max container and 20px gutters on the Learn pages, Profile, Community and Billing's own plan. Layout follows the room there is, never the device: from 840px of window, or 560px in one up to 500px tall (a phone on its side), the tabs stand in a side rail, and from 704px (44rem, a container query, so enlarged text counts) the Learn pages (`LearnPage`) grow to 1024px with two columns. The columns follow the source order, so the page reads the same at every width. Lesson, Review and Track selection use 448px with the same 20px gutters; Lesson and Review take more when there is room (see Board beside words). Headers are 64px tall with a seam beneath, which leaves the 32px tile half a tile clear above and below (the Lesson player swaps this for a 48px close + rail bar). Below 840px content scrolls above a fixed 64px bottom nav, so pages reserve about 112px of bottom padding.

The lattice unit is 28px, offset 14px; it is both the CSS dot background (`.gb-lattice`) and the SVG peg grid. On a chapter's path the pegs sit in one column on that lattice, each level with its lesson card's title, and the cards set the rhythm (8px between rows); duration is written on the card ("4 min") rather than drawn as segment length.

The Lesson player is full-screen (`min-h-dvh`, safe-area padding top and bottom): rail, lesson title (the page's `h1`), prompt, board panel, controls, then the action footer. The prompt holds the height of the lesson's longest text (every stage, diagnosis and practice item; three lines in practice, never more than four) from the opening on, so neither a verdict nor the next stage pushes the board down. An equation never breaks at its sign (`keepEquations`); the footer keeps one primary button across stages (focus survives a stage change), with any finish error set above it. The footer is pinned to the bottom of the screen with `margin-top: auto`, so the primary action stays in the same thumb position on every stage. **Rhythm is 8px**, with 4px only inside a group: 8px from title to prompt, 16px from prompt to board and from board to controls, 24px above the footer.

**Short phones (`short:` = viewport up to 700px tall).** Lesson and Review keep prompt, board, answers and action on one 360 × 640 screen. First the air and type go: the lesson title becomes a 12px caption over the rail (still the `h1` for screen readers), the formula 20px, 4 to 8px gaps, four short numeric answers in one 48px row. Then `useBoardFit` draws the board narrower by exactly what is still missing, never under 70% of its width (74% is the smallest in use, when the web font is missing and the prompt runs a line longer). The size is the one the lesson's tallest scene needs (`StageHeights` lays every stage's answers and the formula out unseen; a board that draws its own controls lists them in `ownsBelow`), so the board keeps it from the opening to the last practice item, and it never changes on a verdict: nothing moves under the learner's finger. The footer is sticky: a scene that cannot fit (enlarged text) keeps its full board and scrolls behind it. In its row the icon button, the gap and the side padding keep their pixel size, so enlarged text has the width for its longest word. `e2e/tests/short-phone.spec.ts` holds every published lesson and check to this.

**Board beside words (`.gb-player` in `index.css`).** One scene, four shapes, chosen by the window's own size, so a split or folded window gets the shape it has room for and turning a phone keeps the answer. The source order never changes, only where things stand:
- *Column:* the default above.
- *Upright tablet* (from 700px wide): the same column at 608px. The action follows the controls instead of the screen's edge.
- *Beside* (from 560px wide, at least 5:4): the board on the left, as large as its column and the window's height allow; prompt, controls and action on the right.
- *Beside and low* (up to 540px tall, a phone on its side): the board takes the whole height, the close button and the stages join the words, and the action goes to the bottom corner.

In the two large shapes the controls hold the height of the lesson's tallest ones (`--hold-controls`), so the button keeps its place between stages. `e2e/tests/screen-shapes.spec.ts` holds every published lesson and check to all of this.

**Smallest board text.** Axis numbers, `Tag`s and rail names print at 10px or more however narrow the board is drawn (`MIN_LABEL_PX` in `board-kit.tsx`; `Svg` measures itself). A horizontal rail's name stops growing where the board's left edge would cut it. New boards use `Tag` and `PlaneTicks`, never bare `<text>`, so they get this for free. With enlarged text the stage name moves under its segments, and a slider's name and track take a row above its value and buttons.

### Named Rules
**The Same-Place Action Rule.** One primary action per scene, full width, pinned at the bottom of the lesson screen in the thumb zone. On large screens it stands right under the controls, in the same place on every stage.

## Elevation & Depth

Flat. Depth is tonal and linear: panel tone over ground tone, and 1px seams. The current-module panel is distinguished by a 1px ink border rather than lift. The only real `box-shadow` in the world is the slider thumb's focus halo (3px band-blue at 45%), which is a focus ring, not elevation. The old names `shadow-card`, `shadow-sm` and `shadow-xl` draw a 1px seam ring; `shadow-md` and `shadow-lg` draw nothing.

### Named Rules
**The Seam Rule.** Separate with a 1px seam or a tone step, never a drop shadow.

## Shapes

Square-ish and engineered: 5px on controls (buttons, steppers, close button), 6px on panels (board panel, path frame, current-module panel, dialogs). In code: `rounded-control` and `rounded-panel`; `rounded-lg` resolves to the first and `rounded-xl` and up to the second. Fully round is reserved for pegs, rails, switches, avatars and status pills, so a round button is always a mistake: lattice dots (1.6 to 1.8px radius), path pegs (7px; current 9px, solid, with a 14px ink halo at 18%; finished 9px with a tick), the nav peg (6px dot), rail segments and meters (4px tall, round caps; the current stage 8px).

Bands are drawn as round-capped strokes: 5px for primary bands (path progress, dimension bands), 2px for future path and outlines, 1.5px for rectangle outlines and axes. Tiles inset 2px from their cell with a 3px radius.

Dash grammar is semantic: dashed blue ring (4 3) = due review; dashed ink, marching (6 4 or 5 4) = what the answer left out or the true position, always with its words or signed delta (code: `MISS` and `missFill`; the electronics breadboard still uses red, for faults); dashed mute (3 3) = run guides and dashed band-amber (3 3) = rise guides in the guided demonstration; in the vertex demonstration a dashed mute (3 3) chord joins equal-height points with a small mute dot at its midpoint (the axis of symmetry), and a dashed violet (3 3) line carries the vertex height to the vertical axis; a dashed mute glyph marks the non-track Flashcards option.

## Components

The shared controls live in `packages/ui` (`import { Button, Input } from "@versado/ui"`). A screen composes them; it does not draw its own. `PegDivider`, `DuePill`, `BoardPanel` and the stage rail live in `apps/web/src/components/learning/ui.tsx`.

### States (every control)
- **Focus:** one app-wide rule in `index.css`: 2px band-blue outline, 2px offset, drawn inward on full-width rows that would clip it. Components add no ring of their own. It appears at once, without fading in from the text colour.
- **Disabled:** shape, not fade. A filled control becomes a seam fill with mute text; an outlined one gets a dashed seam. The label stays readable, because it says what will be possible.
- **Press:** scales to 0.985 over 150ms; no scale under reduced motion.
- **Error:** a band-red edge plus a message in band-red under the field, tied by `aria-describedby` and announced. Never red alone.

### Buttons
Solid and tactile. Four variants, three sizes (`sm` and `md` 44px, `lg` 48px, as minimum heights so long translations wrap instead of clipping).
- **Primary:** ink fill, ground text, 600. One per decision, 48px, full width when it is the next step.
- **Secondary:** transparent, 1px seam, ink text, 600; hover darkens the border to mute.
- **Ghost:** mute text, no border, for the quiet way out (Cancel, Import a file).
- **Danger:** band-red fill, ground text. Only the button that confirms something irreversible, inside its dialog. The button that opens the dialog stays secondary.
- **IconButton:** 44px square, 5px corners, requires `aria-label`; `bordered` when it stands beside other bordered controls.

### Form controls
- **Input:** 48px, panel fill, 1px gb-edge, 16px text (smaller makes iOS zoom the page), label above at 14px 600. `leftElement` holds a decorative icon, `rightElement` a button.
- **Chip:** a filter that is on or off (`aria-pressed`), 40px, squared; selected is ink-filled.
- **SegmentedControl:** two to four exclusive choices in a sunk well; the chosen segment is a panel with an ink border. Built on native radios, so arrow keys work.
- **Switch:** 44x24px track in a 44px target. On is ink-filled with the peg right, off an empty outline with the peg left.

### Progress
- **ProgressBar:** a 4px ink band on a seam rail. Text beside it states the same numbers ("5 of 14 mastered"); pass `label` when no text does.
- **CircularProgress:** older screens only; new screens use the bar.

### Update prompt
`UpdatePrompt` is a strip above the page: panel fill, a seam under it, as wide as the Learn pages (576px, or 1024px from 44rem). One line of text, a secondary "Refresh" (the page keeps its own primary action) and an `IconButton` to put it off. It stays in view while the page scrolls, and never appears during a lesson, review, study session or exam.

### Ori (the one mascot exception)
Ori is a blue origami swallow with three places: he guides the first run (`/onboarding`, replayed from Profile), he stands in the header of the learning screens (**Companion**, below), and he presents Fluent on its stage (see **Fluent**). In the first two his art is drawn in code in `components/onboarding/Ori.tsx`, with eleven poses besides the greeting (**Poses**, below).
- **He has a job wherever he is.** In the guide he acts on the board: he lands on a peg, jumps along the line, opens his wings after a miss. As a companion he answers when asked. He is never decoration beside text, so he is absent from track selection, settings and forms.
- **He is silent and still** during Anchoring and while a learner is choosing a prediction. He moves only in answer to the learner: the jump they made, the board they just opened, the miss they just checked, the reveal.
- **He never appears sad, disappointed or pleading,** and has no role on cancellation, payment failure or missed-day screens. One recorded exception: the Fluent `LeaveDialog`, where a sad Ori asks once. Don't extend it. A miss is shown on the board in dashed ink; Ori only opens his wings to one more try.
- **Everything works without him:** hidden, muted or under reduced motion. The drawing is `aria-hidden`, and the peg, the number and the text carry every state he shows.
- **Poses:** each is told by its outline alone at 44px, in both themes, and built from the same sheets (head, breast, folded wing, open wing, forked tail). His folds keep the same colours in both. Motion plays once and ends in the drawing. `ori-preview.html` on the dev server shows them all with their sounds (`bunx vite --host` to open it on a phone); it is not in the build.

  | Pose | Outline | When | Sound in the app |
  | --- | --- | --- | --- |
  | idle | upright | Full companion, nothing going on | none |
  | curious | leaning, neck out | the opening ended and the board is the learner's | chirp |
  | listening | a wing behind his head | nowhere yet | none |
  | thinking | bent down, tail up | the learner watches the opening or predicts | none |
  | pointing | one wing level, towards his words | he was asked | chirp |
  | encouragement | both wings open | a miss | none: the verdict has its cue |
  | discovery | one wing up, three strokes | a correct answer; the right peg in the guide | none: the peg snaps in the guide |
  | celebration | in the air, wings in a V | a finished lesson; the end of the guide | none: the cue plays |
  | travel | in the air, level | each jump in the guide | flutter |
  | rest | low, eyes closed | Hints only, until he is asked | none |
  | folding | wrapped in his wings | the learner sent his answer away | rustle |
- **Voice (`components/ori/voice.ts`):** short sounds made with Web Audio, under half a second, as quiet as the cues and behind the same sound switch. One at a time: a new one ends the last, a cue of the lesson ends his, and he never starts over a cue. They end with the gesture, the screen or the switch, and only ever answer something the learner did.
- **Companion (`components/ori/`):** one Ori for the whole app. `OriProvider` holds him, and a screen gives him a place with `OriPerch`; only the Learn hub, the chapter page, the lesson and Review have one. A new perch must be added here first.
  - **Place:** a 44px button at the end of the header, never on the board, over a control or in the scene. What he says when tapped is one line of 60 characters or so at 13px, laid over the header's words but never its buttons, for 8 seconds or until he is tapped again.
  - **Behaviour:** `machine.ts` decides it. He thinks while the learner watches the opening or predicts, and cannot be asked then. In Full he reacts once when the board becomes the learner’s, to an answer or to a finished lesson (1.6s). A request interrupts a reaction; a reaction never interrupts an answer; nothing queues, and leaving the screen ends it all. Tapped again, he folds his wing away (0.7s).
  - **The learner decides** (Profile, `oriCompanion`): **Full companion**, the default; **Hints only**, at rest until tapped; **Hidden**, not drawn, his room given back to the header, also in the guide. Fluent's stage is not the companion and does not follow this setting.
  - **Reduced motion:** the pose still changes, without moving.
  - **Late or missing drawing:** his file loads after the page. Until then, or if it fails, his 44px stay empty and nothing else changes.
- His blues and cream belong to him. They are not tokens and never colour a control, a band or the chrome.

### Loading screen
The square-root block mark (the app icon) on the ground colour in either theme, drawn by `index.html` before the script loads and by `LoadingScreen` after. The mark is still under reduced motion.

### A page that is loading or could not load
`LoadingBlock`, `ErrorBlock` (Learn), `LoadFailed` (flashcards): loading is a small ring with words for screen readers; a failure is a title, one line and one button, announced as an alert. The failed page also loads by itself when the device gets its connection back (`useOnReconnect`), once and without a sound. A page that is already open is never reloaded for that. An empty list has words of its own and never looks like a failure.

### Error screen
`ErrorScreen` takes the whole screen when a page or the app crashes: the mark, a peg square whose band has one side missing (dashed red, still), a title, one line that names the way out, then "Reload" as the one primary action with a ghost link home under it. No Ori. A page whose file did not download is not a crash: `lazyPage` retries it in place.

### Compatibility Layer
Older screens spell their look out in utilities. Two things translate them, and neither is for new work:
- **Aliased scales** (`index.css`): `primary-*`, `neutral-*`, `success-*`, `warning-*` and `error-*` hold no colour of their own; each step is a graphite or band value that follows the theme.
- **`legacy-bridge.css`:** rules for patterns tokens cannot reach: gradient banners become panels, other gradients a patch of lattice, pill buttons are squared, wrapped search boxes look like `Input`, label pills turn neutral. When a screen moves to the shared components, delete the rules it no longer needs; the file goes when the last one does.

### Band Slider (signature control)
A band on a track with a peg for a thumb, built on a native range input. The 4px track fills with the variable's band colour up to the value and seam after it; the thumb is a panel-coloured circle (24px WebKit, 18px Firefox) with a 3px band-coloured ring that scales to 1.15 while dragged. The label (14px, 600) is set in the same band colour. Flanking 44px stepper buttons (5px radius, seam border, Lucide minus/plus) step by the control's increment, with the value between them as a reading (mono 700, 20px), as wide as its longest value so the buttons never move.

**Locked state** (assisted completion presets): the track fills fully with the band at 45%, the thumb shrinks to a small solid band-coloured dot with no panel ring, the cursor is default and the steppers dim. The value still reads at full strength, as a resolved figure. No lock glyph.

### Cards / Containers
- **Card:** panel fill, 1px seam, 6px radius, no padding of its own. `current` swaps the seam for the 1px ink border and marks the one panel holding the screen's next step. Never nest cards; lists are seam-divided rows.
- **Board Panel:** 6px radius, 1px seam border, ground fill, 8px padding, clips its SVG board.
- **Current-Module Panel:** 6px radius, 1px ink border, panel fill, 16px padding, title + stage/minutes caption + full-width primary button.
- **Lists:** Track selection uses seam-divided rows between seam top and bottom rules, no cards.
- **Learn hub (`/`):** one thing to do, then everything else. Under the title, today's estimate ("4 of 15 min today" with a 64px rail, and a 12px line that splits it into lessons and checks). Then the current-module panel (1px ink border): the next lesson as its title, "track · chapter", "Stage 2 of 4 · about 3 min", the progress caption over its rail, one full-width button and a "See the whole path" link. Due checks have one row under it (the path's dashed blue ring, "2 checks due", a chevron) and are counted nowhere else on the page; when no lesson is left, the panel's button becomes "Review now" and the row goes. The other tracks follow, grouped by domain under a **Peg Divider** (`PegDivider`: a 1px seam hooked between two 6px peg-grey dots, the 12px 600 mute domain name on the left; no uppercase kicker), each a seam-divided row (track glyph, title as an h3, subtitle, progress caption, 4px ink-on-seam rail, chevron). Domains with no track are named in one mute line at the end ("On the way: Science"). With two columns, today, the panel and the due row stand on the left and the other tracks on the right.
- **Lesson words:** Start for a lesson never opened, Continue for a started one, Replay for a finished one, the same on every Learn page (`startLabel`). A lesson's length is always worded as an estimate ("About 3 min").
- **Locked:** a locked lesson or chapter says what opens it, by the lessons it really waits for ("Opens after “Multiplying is area” in Algebra", `LockReason`), and links to one that is already open unless the page's main button leads there.
- **Two goals, two units:** 15 minutes is one Learn session and is fixed; the flashcard goal in Profile counts cards and is the learner's to set ("Daily flashcard goal"). Never show one as the other.
- **Unknown is said, not zeroed:** minutes, due checks or a next lesson that could not be loaded read "unavailable".
- **Track page (`/tracks/:id`):** the same grammar one level down: one Peg Divider per chapter ("Chapter 1", "Chapter 2"; the order is information), a chapter card (see Peg Path below), and the chapter holding the next module opened into the current-module panel. The peg path itself lives on the chapter page (`/tracks/:id/chapters/:chapterId`), one chapter per board, with a "Next chapter" row once the chapter is done. With two columns, chapters run across then down in course order with cards of equal height, and the chapter page keeps its title in view on the left while the path scrolls on the right.

- **Understanding (`/profile/understanding`):** a score is a word (Shaky, Settling, Solid, or Too early to tell) beside a band stretched over one, two or three pegs, bare pegs when there is none; ink only, never a percentage or a colour. The line under it always says what it rests on ("8 checks · 4 of 15 lessons checked · last check yesterday"), and without a score what is missing. Shaky lessons come first in the one ink-bordered panel, at most five, each a link to Review or to the lesson; then the subjects, with chapters as seam-divided rows that unfold into their lessons. Two columns from 44rem.
- **Landing page (`/`, signed out):** the one Persuade surface, in the same grammar. The hero is the sample lesson's live board; its pegs run on to the edge of the screen at the board's own pitch (`.gb-plane`). One line sets larger than the ramp, `clamp(32px, 9vw, 40px)` on phones and `clamp(48px, 4.6vw, 68px)` from 1024px, weight 800, tracking -0.03em; every other heading uses Display. Sign in stays in the header on every size. It names no price, because the Android app opens this address.
- **Back links and text links** ("All tracks", "See the whole path", "See the chapter's path") keep a 44px target; the due link in a meta line never breaks across lines.

### Fluent (upgrade and payment)
- **Stage (`.fluent-stage`, `components/billing/`):** a board at night, navy with the 28px peg lattice, identical in both themes. It is the only place Ori, the paper swallow, and colour appear in this flow; plans, buttons and text around it stay graphite.
- **Ori's scenes (`public/images/fluent/ori-*.webp`, 640px, transparent):** crown (banner, plan card), endless (decks, cards, reviews), spark (AI), offline (offline study, waiting), celebrate (payment confirmed), sad (leaving the checkout). Decorative, so `alt=""`; the text beside it says the same.
- **Plan picker:** radio rows with the real price, the saving against monthly and the monthly equivalent. Monthly is preselected. Renewal terms sit under the button.
- **Rules:** the offer opens only when a limit stops the learner, or where they went looking for it. It claims nothing that is not true today (no invented discounts, numbers or testimonials). The carousel moves only by hand. Nothing here shows in the Android app.
- **Leaving (`LeaveDialog`):** a learner who turns away from the plans, the limit dialog or Stripe's page is asked "Are you sure?" by a sad Ori, above a list of what the free plan lacks. Asked **once per tab**, never again after an answer; leaving is always a full-width button with a neutral label ("Continue without Fluent"), never a guilt line.

### Signature
The white radical on the original #2D6BE6 tile, with "Versado" in Figtree 800 (`Signature` in `@versado/ui`). In navigation the tile is 32px, 10px from the name, with half a tile (16px) clear on every side. A tile under 24px stands alone, without the name. Never recolour, outline or shadow it; both themes use the same tile. Learn, Course and Chapter carry it. The Lesson player and Review keep their own headers. Ori's perch, where a page has one, stands at the far end of the same row, well outside the signature's clear space (see **Ori**).

### Navigation
Fixed bottom bar, panel fill, seam top border, 64px tall plus safe area, max 448px of items: Learn, Review, Flashcards, Profile. Lucide outline icons at 22px (stroke 1.9 inactive, 2.4 active), 11px labels. Active is ink and bold, inactive mute; the active item is marked by a 6px ink peg above its icon. The Review item carries a blue due-count badge (pill, 2px panel-coloured border, 10px bold tabular). From 840px, and in a low window from 560px, the same list stands in an 88px rail at the left (seam on its right edge, 64px items, scrolls when short), and comes before the page in the tab order.

### Flashcard Screens
Flashcards, All decks, a deck, Study history and Statistics share one skeleton (`src/components/flashcards/`): a 56px header with a seam (back, title, at most one action), then one ink-bordered panel when there is something to do now, then seam-divided rows under peg dividers.

- **One next step:** the panel's button names its amount ("Study 19 cards"). When nothing is due the panel loses its ink border, says when the next card comes, and "Practice anyway" is a secondary button.
- **Deck row:** name, "3 of 14 mastered", a blue due pill only when cards are due, a 4px ink bar, a chevron. The whole row is the link. Covers are not drawn in lists; their data stays.
- **Sort and filter** open in place from one bordered button (`ListTools`), and only once a list is long enough to need them (6 decks, 10 cards to search, 20 cards to filter). The button carries a dot and says so when a filter hides something.
- **Last 7 days:** one peg per day, filled with its count when the learner studied. No streak, no flame, no target missed.
- **Statistics** answer "am I remembering more?" in words first ("117 of 156 cards remembered"), and compare two weeks only once both hold 10 reviews. Charts are ink bars with a number on the fullest day and on today.
- **Back** returns to the list the learner came from (`state.from`), never to a finished study session.

### Stage Rail
Four equal 4px round segments with 4px gaps (five when the module has a practice phase): done segments ink, the current segment ink and twice as thick, upcoming seam, followed by the stage name as a 12px mute caption. In practice the caption carries the count ("Practice 2/3"); nothing sits above the scene prompt. Screen readers get each stage's name and the current marker.

### Practice Phase (faded worked examples)
After formalization, an optional run of exercises fades help in a fixed order: **guided** (the system morphs the band into place while drawing run, then rise, between the target points; value tags stay hidden until it settles; replay + Continue), **assisted** (some controls preset to their solved value and locked), **autonomous** (all controls live). Help never returns once faded. The help level is shown by the board and the controls, not by a label.

### Peg Path (signature)
The track drawn as one band hooked peg to peg down the lattice. Done segments are 5px ink; so is the segment into the current module; future segments are 2px ink at 30%. Done pegs carry a tick, the current peg is large and solid with a soft halo, locked pegs are hollow with a peg-grey stroke, and due modules wear the dashed blue ring. Text never sits on the lattice: each lesson is a card beside its peg, and the line under its title says in words where it stands (Complete, Current, Upcoming, Locked, or the due pill) and how long it takes.

- **Coming back:** closing a lesson, by its button or the phone's Back, returns to that lesson's row in the middle of the screen with focus on it. The next lesson stays open; reaching the chapter any other way starts at the top.
- **Lesson card (disclosure):** panel fill, 1px seam border that darkens to mute on hover and while open, 6px radius, no shadow. The current lesson's card has the 1px ink border, carries `aria-current="step"`, and opens by default; only one card is open at a time. Closed: the title takes all the width beside the lesson thumbnail, or the full width in a chapter without drawings (16px bold; current 18px 800; locked in mute; 24px line box) with its status on the line below (blue **Due Pill**, or "Done" as a 12px mute caption), and a chevron on the first title line that turns 180° on open. The peg sits level with the first title line, and the peg column sits on the 28px lattice.
- **Lesson thumbnail:** before the title, the lesson's board as one still picture (`LessonThumbnail`, 64px; 48px on phones under 400px wide), 8px from the card's edges, so the drawing inside it lines up with the card's text. Ground tile with 6px corners, a 48px drawing area on an 8px grid, 2.5px bands, 1.5px mute guides, 17% fills, at most nine 5px ink pegs; the first quantity blue, the second emerald. No text, numbers, motion or progress: a finished or locked lesson keeps the same picture, and the words beside it carry the status. The current-module panels on the Learn hub and the Track page show the next lesson's picture too; without one the hub keeps the track glyph. A card narrower than 13rem, which is what large text makes of a phone, drops the picture and keeps the title's room. It is hidden from assistive tech because the title names the lesson. Drawings are data in `learning/thumbnails.ts`, keyed by lesson id; its header says how to add one. A chapter without any drawing shows no tiles; a lesson missing from a drawn chapter gets four bare pegs.
- **Open:** one 12px tabular mute line of facts (stage and minutes, last and next check, as relative days), then one action: graphite primary "Review now" when a check is due (to `/review`), primary Start/Continue for the current or an open lesson, secondary "Replay" when done, and for a locked lesson the lesson that opens it instead of a button. The card never shows the lesson's `targetSkill`: it is the conclusion, and showing it would spoil the prediction gate and the spaced check.
- **Motion:** the body eases open by animating grid rows from 0fr to 1fr over 200ms ease-out; under reduced motion it snaps. Closed content is `inert`.
- **Due Pill:** band-blue pulled 20% to ink, on band-blue at 14% (`color-mix`), full round, 12px 600 tabular. Used wherever "due" is a status (lesson cards, chapter cards), matching the dashed ring and the blue due links. Blue stays a status colour: action buttons remain graphite.
- **Chapter cards (track page):** the chapter rows are cards too: panel fill, seam border darkening to mute on hover, title, subtitle, progress caption with a Due Pill, a 4px rail, and a chevron. Locked chapters have no fill or rail, and say what opens them.

### Boards (interactives)
Whether an idea needs a still drawing, a board to move, a sequence or a solid is decided in `docs/author-guide.md`.

SVG boards built from shared parts: a viewBox crop that fits the figure (with a scale factor k so tags keep their on-screen size, and always in the proportions of the lesson's other stages, rail gutters included, so the board keeps one size), a peg lattice or a coordinate plane (pegs on integers, seam axes, knocked-out tick labels drawn last), and knockout tags. Moving parts carry the snap transition; a changed band pulses its stroke 3px wider for 320ms. Lines (whose endpoints CSS cannot animate) settle through the same curve in JS (`useSettle`); value tags always print the exact value, only geometry springs.

- **Stage 1 is silent:** during anchoring the board hides every text element (`.gb-anchoring`): no numbers, ticks or notation, only motion and shape.
- **Direction arrowhead:** every plotted line ends in a small arrowhead at its right end, so rising and falling read at a glance; the step bar flips below the line when the slope is negative.
- **Sign-error arrow:** when a prediction points the wrong way, a dashed, marching ink band with an arrowhead leaves the start point in the needed direction. It shows direction only, never the full answer line, so the prediction gate stays honest.
- **Parabola board:** the ink curve is sampled and clipped to the plane. With `a` alone the vertex is an ink pin and `a` is read as a step bar one unit out (like the slope). The vertex form adds the axis of symmetry as a dashed band-blue (4 4) vertical carrying `h`, and the vertex as a band-emerald dot carrying `k`. The general form (a wider ±4 × ±6 window, so the vertex stays visible across the b range) shows the crossing (0, c) as a ground-ringed violet dot drawn above target marks, and `b` as a short emerald touching line there, labelled on the line left of the crossing: the curve's lean, the same idea as the slope `m`.
- **Crossing board (`line-intersection`):** a blue line and a flat emerald one on a plane with x and y rails. Exploring draws both whole, with their crossing. The prediction stops both at stubs that end in a short dotted heading: the blue one with its start peg and one step bar tagged with its climb, the emerald one with its height; the crossing (ink) is nowhere on the board until the learner commits an x.
- **Roots view:** the vertex form with only `k` exposed (a and h fixed) uses its own window (−1..5 × −5..3) so the vertex can sink to k = −4. Roots are ink rings on the floor carrying their x value (a single thicker ring when the curve just touches); they pulse as they appear or vanish, and tick labels beside them step aside. A curve that never reaches the floor is a named miss (`noRoots`).
- **Complete-square board:** x is an unknown, so x² and the strips are opaque (the lattice can't be counted through them) and x is never given a number; only the empty corner shows pegs. The prediction shows x² beside the **whole** strip (labelled b); halving is the learner's step, and the reveal splits and wraps it. A wrong tile is drawn at the corner at the size the answer implies (b² as a b-by-b square, others as a b/2-wide strip), dashed in ink and marching, over the dashed emerald true corner. Area labels (x², 3x, 9) appear only in Stage 4. From Stage 3 the board crops to the question's figure (fixed per question, so the reveal never zooms).
- **Line-pair board:** a fixed blue line and a moving emerald one on a wide −5..5 × −8..12 plane (start height on the up-axis rail, the line itself and its start peg; steepness a band slider). The board writes the count where it happens: an ink peg with "1" at the crossing (an arrow tag at the edge when it lies off the board), the constant gap as thin ink lines labelled at three spots clear of the up axis when there is none, and a wide ink band along the shared line with ∞ when the lines coincide (the emerald line dashed over the blue). Stage 1 leaves a faint dashed ghost of the parallel position once the tilt starts, so the reduced-motion frame tells both halves. The prediction shows only each line's start and heading (stubs with their steepness) and a 0 / 1 / endless choice; a miss turns the evidence to dashed, marching ink (gaps, a ring on the crossing, or the shared line). Named misses: `alwaysOne`, `endless`, `sameLine`, `crosses`.
- **Turn board (`matrix-turn`):** a violet flag on a ±5 floor turns in quarter turns about the centre, carrying the blue across and emerald up arrows and a violet marked dot with it; a dashed slate ghost keeps the start pose, so the reduced-motion frame shows both. A small slate arc at the centre shows the turn's direction, with "n × 90°" under the x-axis numbers. The prediction freezes the turn, hides the landing and asks for the dot with two violet marker rails; a miss reveals the dotted arc and a marching ink gap whose Δ tag takes the first spot beside the marker that touches no other tag. Named misses: `clockwise`, `swap`.
- **Order board (`matrix-order`):** two floors stacked on one board, stretch-then-turn above and turn-then-stretch below, each headed by its two move badges (a blue stretch box, an emerald turn arc, joined by a line that thickens on the picked order). The violet dot travels in two coloured legs, the first leg's colour marking the midpoint, and the flag warps with the grid. The prediction keeps both floors' results hidden and asks for the landing with two violet marker rails, which carry the marker's address. The start, landing and marker addresses find room with the label placer, clear of the flag, trail, gap and each other, and axis numbers under them step aside. A miss draws the marching ink gap only; both ends already carry addresses. Stage 4 swaps the badge text for S and R. Named miss: `reversed`.
- **Taking arrows:** every movable arrow can be taken anywhere along its body (28-unit strip, a soft halo of its own colour on hover and while held) as well as by the hollow ring at its tip; the body keeps its distance to the pointer, so nothing jumps. A hollow ring reshapes; a **solid bead** at the middle carries the whole arrow. The bead is a focusable button (arrow keys carry one peg, Enter or a tap goes to the next useful spot) with the rails' blue focus ring.
- **Carrying (exploration only):** on `vector-move` the arrow is set down at any peg that keeps both ends on the board; its step counts ride along and a faded copy stays at the first spot. On `vector-path` the second move clicks onto the first one's tip or beside it at the start, where faded copies of both moves close the slanted box around the shortcut. Set down anywhere else, dashed emerald rings mark the two docks and the shortcut fades and loses its label. Rails shorten to what fits from the new start.
- **Area board (`matrix-area`), diagonal mode:** the blue across and emerald up arrows span a tile on a ±4 plane, set by a rail and a handle each in quarter steps; a third handle on the tile's free corner, in the tile's colour, stretches both at once. Each stretch value sits on its arrow's bare side, opposite the tile. The tile is ink; when one stretch goes negative (turned over) it gets stripes, with its signed area written in the middle. The prediction hides that number and shows "? → target" beyond the tile's free corner. A miss draws the missing or excess strip as a marching ink outline, with the signed gap beside it on the side away from the up axis. Stage 4 labels a = and d =, writes det(A) beside the tile and "b·c = 0" under the centre. Named miss: `unsigned`.
- **Area board, collapse mode:** the up arrow turns by an angle rail and handle; the tile narrows towards a line, and a small warped grid shows the whole floor folding. Each angle label sits beside its own arrow tip, on opposite sides. When the tile is flat, two separate violet source dots land on one spot. A miss marks the remaining sliver (`thin`), a right angle (`perpendicular`) or a wrong result choice (`separate`) in ink.
- **Inverse board (`matrix-inverse`):** a fixed blue forward stretch (dashed frame, blue arrows on the axes) and an emerald undo stretch whose arrows ride parallel tracks just off the axes, so the two factors never share a line. The moving tile is emerald, with dashed emerald paths from the forward corners; the slate dashed unit square stays as home. Exploration scrubs a rewind and can crush the floor (merged source dots show no way back). The prediction sets both undo stretches on two emerald rails named Across and Up (1/a and 1/d wait for Stage 4), marked in the pieces the stretch splits into (thirds undo a threefold stretch, halves a double one or a squeeze) because twelfths sat 2 px apart on a phone; a revealed result writes each product ("2 × 0.5 = 1") beside its undo arrow in place of the bare factors. A miss outlines the leftover stretch in ink, with a Δ on each ink line that says how far that side is from the original (a side that fits gets none). Every number goes through the label placer, so none prints over another; axis numbers step aside. Stage 4 labels A:, 1/a =, 1/d = and names the restored square I from inside it. Named misses: `negate`, `same`, `subtract`.
- **System board (`matrix-system`):** a fixed sheared grid on a ±5 plane; the learner sets the blue input arrow with two rails (or its tip handle) and its ink shadow, the input pushed through the grid, hunts for a violet target pin. Each end carries its address, placed clear of the arrows, the gap and the other addresses (a shadow on its input or on the pin does not repeat one). The prediction asks for the input that lands the shadow on the pin; a miss draws a dashed ink gap from the shadow to the pin with its Δ (shadow minus pin, as every Δ is yours minus the target). Stage 4 adds "x =", "b =", "Ax =" and the matrix in brackets, plus a small inset of a collapsed map where one pin has no input (0) and one on the line has endless inputs (∞). Formulas use plain letters: the combining arrow (x⃗) has no Figtree glyph and draws as a box. Named miss: `destination`.
- **Eigenvector board (`matrix-eigenvector`):** a fixed grey warp of the plane; the learner turns a blue probe arrow (angle slider or tip handle) and its green output arrow shows where the warp sends it, with the stretch factor (× 1.86) at the output tip and the off-track angle between the output and the probe's line. On-track directions glow along their whole line. The probe's angle tag grows away from its handle, pointing inward when the output tip would sit on it. The prediction hides the output, and the assisted item asks which of two marked lines (A / B) stays on track. A miss shows the off-track angle in ink, a right-angle mark, or "≠" on a line already found. Stage 4 labels v, λ and A. Named misses: `sideways`, `sameTrack`.
- **Circle board (`circle-trig`):** a slate unit circle on the centre axes with a violet rim bead the learner turns (rim handle, a ring drag area, or the angle slider); four modes share it. Ribbon (0): a blue centre-to-edge stick and a violet ribbon wrapped along the rim with a tick per radius length; its length rides outside the ribbon's midpoint, stepping inside the rim where that would print over the π or 0 tick; π and 0 ticks stay hidden until a prediction is committed. Shadows (1): blue floor and emerald wall arrows with dotted guides; lengths sit beside their bars, the wall length moving right of its bar when the floor shadow points left, and for a bead below the axis the floor length and angle readout sit above it. A miss draws marching ink gaps for each shadow that differs (none for one that already matches) with Δx/Δy below the angle readout. Wall (2): the beam extends to a slate wall one radius right (dashed backward for a bead on the left), an ink strike with its height, off-board arrows beyond ±2.5 and "∥"/"∄" when upright; the target tick's number steps right of the strike's and hides once they meet. Squares (3): blue and emerald squares on the legs and an ink gauge of the whole box, with an ink line where one square ends and the other starts; the length question hides the wall square and leaves a "?" until commitment, then shows the area gap ΔA in the gauge. Four short numeric choices sit in one row. Named misses: `shortArc`, `degrees`, `diameter`, `fullTurn`, `halfTurn`, `unequal`, `swapped`, `sign`, `height`, `sineOnly`, `areaAsLength`, `linearRemainder`, `total`.
- **Wave board (`circle-wave`):** a blue wheel on a dotted floor beside a time axis to 2π; the learner sets the peak height with a y rail (or the peak handle) and the spin speed with a slider, and the emerald pen draws the unrolled trace with a violet bracket over the crest spacing. The prediction hides the candidate trace behind a dotted ghost; a miss shades the gap between the traces, marks Δt between first crests and the height gap (Δ) at the peak. The pen's value stays above it near the right edge, clear of the "2π" tick. Stage 4 labels A, ω, 2π/ω and sin(ωt). Named misses: `amplitude`, `frequency`, `swapped`.
- **Race board (`growth-race`):** a blue tower that adds the same block each step beside an amber tower that copies itself, over a horizontal step track (rail + handle) with a multiplier slider. Both towers share one linear height scale; a tall late guess stops at a labelled cut. The race prediction freezes the starting stacks and asks for the first step where amber is strictly taller (four step choices); a miss marks the chosen step on the track and the height gap (Δ) between the towers, set above both height tags when they sit close. Practice that runs a different multiplier outlines the base discrepancy first. Named misses: `linearThinking`, `offByOne`, `wrongBase`.
- **Ribbon board (`exponent-ribbon`):** a ribbon of length 2^x above a step track from −3 to 3 in half steps (rail + handle); forward steps double, backward steps fold it in half, and ghosts of nearby steps keep the same length scale. The final anchoring frame keeps one copied and one folded ribbon, so the reduced-motion frame tells both directions. The length question hides the ribbon behind a "Length" choice until commitment; a miss outlines the gap between the chosen and true ribbon in ink. Named misses: `negativeValue`, `forward`, `additive`.
- **Compound board (`compound-growth`):** one starting bar with its gains stacked on top, split by blue slice lines as the split count rises (slider 1..1000); a faint shelf at the limiting height stays hidden until it is earned. The prediction places a height marker on a vertical rail (hundredths of the starting bar, accepted within six of them: about 4.5 px on a 360 px phone); the board is 3.3 starting bars tall, so the doubled review bar keeps the same room. An accepted marker settles on the bar's top. A miss draws the dashed ink gap to the shelf, and a zoom inset shows how little the last splits add. Practice that sets a different count than asked names that first. Named misses: `unbounded`, `singleJump`, `wrongCount`.
- **Doubling machine (`doubling-machine`):** a target-height bar on a vertical rail (1..32) linked to a horizontal step counter whose blue bead moves one notch per doubling; the trail of doublings stays hidden until commitment. Step-count questions are four choices; a miss marks the gap between the chosen and true count on the counter. A height is placed in half steps and accepted within one of them, then the bar settles on the reached height; 15 and 17 stay misses. Named misses: `additive`, `offByOne`.
- **Log ruler (`log-ruler`):** a slate ruler from 1 to 1000 that a warp slider bends from linear to base-ten logarithmic; 1, 10, 100 and 1000 ride their ticks (stacked on leader lines while crowded), ×10 brackets show the tenfold gaps evening out and a sideways exponential trace straightens above. Placement happens only on the fully warped ruler with a marker rail and handle; its value stays "?" until commitment. A place within 0.05 of a tenfold gap is accepted (450 to 560 for 500) and the marker settles on the number. The reveal joins a blue ×10 and an amber ×50 segment into the emerald ×500 distance; a miss adds the dashed ink gap (Δ) and the ratios on either side of the marker (×3.16 · ×3.16 shows the midpoint), and a practice check before the warp is complete marks how far 10 and 100 still sit from their places (Δw). Stage 4 relabels the segments log₁₀. Named misses: `midpoint`, `linearSpacing`, `unwarped`.
- **Slope board (`calculus-slope`):** three modes on an ink curve. Bridge (1): one tall panel of the bowl with a slate resting pin, a blue moving pin, the slate bridge between them, a blue run and an emerald rise; the steepness sits off the chord's outer side, and once the pins nearly meet the rise moves right of the pin and the run under the axis, where the tick number steps aside. The violet limiting rail stays hidden until commitment, then the bridge shrinks to it (never to a zero gap). Four slope choices sit in one row; a miss draws the chosen rail dashed ink with its Δ. Lens (2): a slate lens magnifies the curve around the probe and sits on the side away from it; a linked lower panel carries the violet slope dot on a shared vertical guide. Exploration leaves the slope trail only over the stretch swept; the full trail waits for the graph-shape choice, picked from small previews on the board itself, and a miss draws the chosen trail dashed ink with its gap. Negative slope readouts sit below their dot, clear of the axis numbers. Surfer (3): a blue board rides the cubic, glowing violet when level, above the derivative panel; the prediction hides the top curve and asks for the pin from the slope trail alone. A misplaced pin shows the dashed ink Δx gap to the right spot; a wrong direction shows the chosen heading in ink against the true one in violet, and a level guess adds the x³ shelf inset. Named misses: `secant`, `zero`, `sign`, `height`, `reversed`, `intercept`, `flat`, `swapped`, `shelf`, and for a pin that is not the one asked for, what the hill does there: `valley`, `hilltop`, `climbing`, `falling`.
- **Waiting answers (`SetupNote`):** when answers only make sense once a slider is set, a dashed seam box the height of one answer row stands in their place and says what to set (“Set ‘Pin gap’ to 1 to see the answers.”); where the setting is itself a prediction it only asks for a move. The slider catches the asked-for value within 5% of its range, so a finger can land on it.
- **Area board (`calculus-area`):** a slate roof over ink area with a blue wall the learner moves (x rail or wall handle). Slices (1): left-endpoint ink strips under the line 2x with their nearly empty error slivers, a slice-count slider, the strip sum inside the shaded region and the count above the wall; the prediction holds 200 strips and hides the sum behind "?". A misplaced wall outlines the missing or extra region in marching ink dashes labelled with the area gap; a coarse sum outlines every sliver with the shortfall while the strips fade. Stage 4 marks one strip's f(x) (emerald) and Δx → dx (blue) and adds a small signed inset where −1 (striped) and +1 cancel. Sweep (2): the ink area gathers under the hill 4x − x² as the edge sweeps, with the blue edge on the floor and its emerald height beside it, over a linked accumulated-area panel whose violet tangent carries the growth rate under the ink dot; the tick number under that readout steps aside near the floor. The prediction hides the lower panel; equal-width ink nudges compare growth at the marker and at the right spot (dashed ink). Practice places the edge, then offers four rate choices built from the named misses. Named misses: `height`, `coarse`, `unsigned`, `total`, `position`, `curve_flat`.
- **Toggles:** a `toggle` control is never a 0..1 slider: the content names its two states (`stateLabels`) and the player shows them as two options under the control's band-coloured label. A picked choice keeps its band border and tint, with ink text, so a slate choice never reads as disabled.
- **After a missed check (Review):** once the worked correction has played and the miss is saved, the action splits into two equal buttons in the same row: secondary "Next" and primary "Try a new one". The new question starts clean with three tries; the status line says it leaves the schedule alone. It ends in a single "Next", so there is one extra question per check, never a loop.
- **Labelled choices:** `ChoiceGrid` takes `choiceLabels` (i18n keys by value) for answers that are words; three options sit in three columns, and word labels set at 16px so they fit in every language.
- **Named misses:** besides `sign`, the vertex board diagnoses `height` (equal gaps: axis right, move k), `axis` (unequal gaps: move h) and `noRoots` (vertex on the wrong side of the floor); content supplies copy per kind (`adaptiveFeedback.byKind`). The sign arrow for `a` stands vertically one unit out from the vertex, where the step bar must go.
- **Gaps stay on the board:** a miss gap that would leave the plane stops at the edge with a short ink cut mark; its delta tag stays inside and steps off the axis tick row. Tick labels next to marked points (targets, start dots) step aside.
- **Code panel (programming boards, `code-kit.tsx`):** real Python in JetBrains Mono on the board's left, never a screenshot of code. Names take their box's band (blue `a`/`x`, violet `b`, slate spare `t`), values are amber, an added amount is emerald. The line pointer is an ink peg left of the code with a faint ink band on the current line; the step rail runs beside it and its thumb sits level with the line. A number the learner may change carries a dashed underline in its control's band and scrubs sideways (16 units per step). In a write task each number to fill, or each line to order, is a dashed blank; a placed piece turns it solid in its band, and a tap empties it. Once the program is right the blanks become plain code.
- **Token tray (`tokens.tsx`):** the pieces that fit a board's blanks, centred under it, 44px tall in JetBrains Mono: rounded amber for a value, squared graphite for a line of code. A piece lifts 6% under the finger, the blank it would land in turns blue within 40px, and a placed piece leaves a dashed hole so the tray never reflows. Dropped anywhere else it springs back. A tap does the same without dragging.
- **Name-box board:** each name is an open-top tray (band stroke, name tag on the rim) on the right; a value is an amber token that flies from its literal or from another box into the tray (`gb-arrive`, the band spring) while an overwritten value drops through the floor (`gb-depart`). Output lands in a tray under the code. A miss outlines the line that made the difference in ink, marching, and writes "you picked …" in the tray. Stage 1 shows trays and tokens only, centred and 1.3× larger, narrow amber vs wide emerald tokens standing for two different values.
- **Value-kinds board:** a number is an amber circle, text a violet tile with quotes. Two numbers merge into one circle, two tiles join edge to edge, a mix cracks in red with "TypeError". What the program should print, or what the learner picked, sits right under the line of code. Colour means kind here, so the left/right kind toggles are neutral slate. Choices show what print shows (text without quotes); the stage-4 tag shows the value (with quotes), beside the formula.
- **Breadboard (`breadboard`, electronics):** one board for every electronics lesson, judged by simulating its nets. Chapter 1 frames the battery and the top strips close up, so holes are big enough to read on a phone. The battery carries rose + and slate −; turned round, + sits at the bottom. The LED is an emerald dome leaning over its short leg with the rim cut flat on that side, so the silhouette tells its direction without colour. The LED lesson also paints the long leg rose and the flat edge slate and names them on the part (+ and −, then the formula's anode and cathode); gates and the last practice item drop the names. An LED turns round edge on, in place. The strips lesson shows the whole board with row letters and column numbers in the plate's margin; its clips are blue bars under the holes that appear column by column in Stage 1 and on every gate board after the check, and the formula names them on the board (a–e, gap, f–j). A switch is a blue drawbridge between two posts: down, the dots cross it; up, the gap shows, and the dots stand still in both wires. Current is violet beads with a light casing that run from + to −; when the loop is open they stand still in the wires still joined to + and wait at the break. A loose wire hangs next to its hole, with the red marching gap mark between tip and hole, never across the board. Red only ever marks a fault, so no lit LED in chapter 1 is red. Gates show small boards in a grid, cropped to the part that differs. Guided practice plugs the parts in one at a time. Chapter 2 joins a stiff 5 V supply to the top rails and frames those rails with rows a–e. The last wire back to − carries its current in violet milliamps, in the blank band under the rails; a resistor carries its ohms. An overloaded LED flares with racing dots for a moment, then smokes and goes dark, with the current that burnt it in red beside its long leg; reduced motion goes straight to the result. An assisted board gate shows the clips before Power. A resistor is drawn with a waist that narrows as its ohms grow, and its box is an amber rail under the board with one named stop per standard value; that gutter is kept in every stage. A swap is predicted on two copies of the loop, before beside after, the second one dark until the check. In the lesson that sizes a resistor, a bar under the parts shares out the 5 V: the LED's bite in emerald, the rest in rose, with a "?" while the rest is the learner's to work out; the goal current stands behind a target ring, and a current that meets it turns emerald. A part pulled out on purpose hovers over its two empty holes, ringed in dashed ink, never marked as a fault; every stream has its own current beside its own wire back to −, and Stage 4 sets a chain above branches, each beside its word in the formula. A knob is a round track above its three legs with a blue pointer: the stretch in the loop fills with amber, its ohms beside it, and the dots run along it; checked knobs turn once by themselves and each board writes its current at both ends of the turn ("19 → 3 mA"), which is all that reduced motion shows. Where the learner wires the circuit themselves, the page's own button says Power and the bench keeps the lesson's close-up: at most two kinds of part in the tray, the bin only while something is selected, column numbers in the centre gap. Power names one fault, at its place: two red strips joined by a broken line for the wrong column or the wrong side of the gap, the red marching gap for a break, both legs ringed for a reversed LED, a zigzag for a short, smoke for a burnt LED. What was built stays through a look back at Explore, and a build that works is the one the formula stands under.
- **Confirmation (feedback layer, `components/learning/feedback/`):** a correct prediction or a passed practice item bursts ≤24 short-lived particles in band colours from the element that confirmed it (the board marks it with `data-burst`; the printed value, the joined result); a finished lesson bursts from the completion mark. Particles live ≤600ms on one fixed canvas, never loop and never appear under reduced motion. Sounds (`place`, `snap`, `step`, `run`, `correct`, `miss`, `complete`) are short, quiet (−18 dBFS peak, ×0.7 master) and throttled per cue; a speaker toggle in the lesson header persists `soundFeedback`, and haptics follow `hapticFeedback`. Until those preferences are known the screen is silent. A verdict (`correct`, `miss`), a finished lesson (`complete`) and a stored review (`saved`, the `snap` sound with a light tap, 450ms after its verdict) each give one cue with its own vibration, only once the event is true, and always with text on screen.

**Who decides about motion.** Stillness holds when the device asks for it or when "Reduce motion" is on in Profile. Everything reads one source, `lib/motion.ts`: components through `usePrefersReducedMotion`, styles through the `motion-reduce` and `motion-safe` variants (`@variant` in a stylesheet). Never ask the device directly: the choice in Profile would be missed.

**Motion grammar.** The timings are tokens in `index.css` (`--gb-press`, `--gb-settle`, `--gb-snap`, `--gb-pulse`). Grip: a held or keyboard-focused grip grows to 125% over 160ms `cubic-bezier(0.16, 1, 0.3, 1)`; released, it settles over 240ms `cubic-bezier(0.34, 1.56, 0.64, 1)`. Only the grip springs. Snap: position and size take 240ms `cubic-bezier(0.16, 1, 0.3, 1)` and stop exactly on their value, never past it (`useSettle`, `.gb-snap`); while a control is held they follow it with no delay. Opacity on marks at most 200ms ease-out. Pulse: the band that changed thickens once by 3px on top of its own width over 320ms (`.gb-pulse` on the band or on its group; `.gb-still` keeps faint grids out). March: dashes travel 16 units per 900ms, linear, only on diagnostic outlines. Arrive: a value token travels from its source over 320ms with a small spring; depart: an overwritten token falls 34 units and fades over 300ms, ease-in. Open: a lesson opened from its chapter, or by Continue on Learn and the course page, grows out of its picture, tile to board in 280ms `cubic-bezier(0.16, 1, 0.3, 1)`, and Back to that page reverses it, with its scroll place and focus as they were; only that picture moves, the page around it changes at once (`lesson-board` in `index.css`, `useOpenLesson`). Without a picture, from an address, into Review, in a browser without view transitions or under reduced motion the page simply changes. From one scene of a lesson to the next the board stays and the prompt fades in over 160ms. Stage 1 anchoring is a scripted 0-to-1 drive. Under `prefers-reduced-motion`, snap, pulse, march and thumb transitions are removed, and a demonstration (the Stage 1 opening, a guided practice item) becomes up to three still steps that the learner advances with the primary button ("Next step"); every step shows something new. Replay shows only when there is something to show again. A demonstration seen on an earlier visit still plays, but Continue is open from the start.

## Do's and Don'ts

### Do:
- **Do** set every page inside `.gb-surface` for ground, ink and tabular figures; focus rings, selection and caret are app-wide.
- **Do** reach for `packages/ui` first, and add a missing state there rather than in a page.
- **Do** draw anything that behaves like space on the 28px lattice, and make lengths mean something (minutes, units, values).
- **Do** give each variable one band colour from the spec and reuse it on its slider label, its board stroke, its tag and its formula symbol.
- **Do** show a wrong prediction as a shape: the missing or correct band dashed and marching in ink, with the signed delta written on it; the prompt stays in ink.
- **Do** keep the primary action full width at the bottom of the screen, ink on ground, one per scene.
- **Do** ship a static, equally informative frame for every motion under reduced motion.

### Don't:
- **Don't** use band colours for chrome decoration, headings, backgrounds, or brand accents; outside the board only red (failed, cannot be undone) and blue (due, focus) carry colour.
- **Don't** add drop shadows or elevated cards; use a seam or a tone step.
- **Don't** introduce a new hue for a state; tint the existing band with `color-mix` instead.
- **Don't** add streak flames, a brand-blue progress path, or mascots. Ori is the only exception, within the limits in **Ori**; no other character, and no new place for him without adding it there.
- **Don't** place a legend away from the board; label the shape itself.
- **Don't** use `primary-*`, `neutral-*`, `success-*`, `warning-*`, `error-*` or `shadow-card*` in new work; write the `gb-*` or `band-*` token they point at.
- **Don't** add to `legacy-bridge.css` for a new screen; it only shrinks.
