# Colour roles for the Mathematics lessons (VI 8.1)

**Status: approved on 31 December 2026, with the recommended answer to each question below.** It covers the 42 published lessons.
"Now" is the colour each quantity had before its chapter changed.

| Chapter | State |
|---|---|
| Vectors and matrices, Trigonometry, Algebra, Calculus | Done |
| Growth | To do |

`interactives/colour-roles.test.ts` keeps a finished chapter free of amber and rose, and its formulas in the colours of the board.
Add the chapter there when it changes. To check one by eye, open `brand/previews/index.html?shot=vectors` (or `trigonometry`, `algebra`, `calculus`) on the dev server.

## The rule

| Role | Colour |
|---|---|
| Across, x, or the first quantity | blue |
| Up, y, or the second quantity | emerald |
| An independent third: a start height, a turn, the marked point | violet |
| A product, a result, a curve or line that follows from the others | ink |
| Something fixed that the learner does not change | grey (the board's muted ink) |

Amber and rose go. Solid ink is a result. **Dashed ink already means "what an answer missed"**, so nothing below uses it for anything else.

## Questions, answered as recommended

1. **Slope in Calculus.** Should steepness be violet in the whole chapter? Today it is emerald, which the rule gives to height. Recommended: violet.
2. **Two moves (Moves add up).** Blue and emerald could mean *first and second move* or *across and up*. Recommended: first and second, with both legs of a move in its own colour, as now.
3. **Undo (Undoing a move).** Emerald already means "undo". Recommended: keep it. The board shows only two things, the stretch (blue) and its undo (second, emerald).
4. **Adding vs. multiplying.** Its texts call the towers "blue" and "amber" in the question, the hints and the reviews. Recommended: rename them to "the adding tower" and "the doubling tower", so the text never depends on a colour.

## Algebra

| Lesson | Now | Proposed |
|---|---|---|
| Multiplying is area | a blue, b amber, area emerald | a blue, **b emerald, area ink** |
| The square of a sum | a² blue, 2ab ink, b² emerald | done before this list (VI 1.2) |
| Cutting a square out | a² blue, b² rose, rectangle emerald | a² blue, **b² emerald, rectangle ink** |
| Factoring is un-multiplying | x² blue, 5x amber, 6 emerald, +2 rose, +3 violet | x² blue, **+2 emerald**, +3 violet, **5x and 6 ink** |
| Completing the square | x² blue, 6x amber, 9 emerald, whole grey | x² blue, **6x ink**, 9 emerald, **whole ink**; the strip control b becomes emerald |
| Steepness and direction | m amber, x grey, y blue | **m emerald, x blue, line ink** |
| Where the line starts | c violet, x grey, y blue | c violet, **x blue, line ink** |
| Putting m and c together | m amber, c violet, x grey, y blue | **m emerald**, c violet, **x blue, line ink** |
| Inequalities are regions | y violet, line blue, region emerald | **y emerald, across blue, line and region ink** |
| Opening and direction | a amber, x grey, y blue | **a emerald, x blue, curve ink** |
| Moving the curve | h emerald, k violet, x grey, y blue | **h blue** (across), **k emerald** (up), **curve ink** |
| The general form | b amber, c violet, x grey, y blue | **b emerald**, c violet, **x blue, curve ink** |
| Where the curve meets the floor | h emerald, k violet, a amber, crossings grey | **h blue, k emerald, a grey** (fixed), **crossings ink** |
| Equations are crossings | climbing line blue, flat line amber, crossing emerald | climbing line blue, **flat line emerald, crossing ink** |
| When lines never meet | fixed line blue, moving line amber, gap rose | fixed line blue, **moving line emerald, gap ink** |

Settled while building, where the list said nothing:

- **The ringed points to hit** are grey on the line and curve boards. They are given, and violet is already the start height c.
- **Ink on ink:** a result and a miss are now both ink, so a miss is always open and dashed. Tiles too many are outlined as one empty shape, a tile that found no place is empty, and a side shaded by mistake has broken hatching and hollow pegs.
- **The dashed line of an inequality** is the one dashed ink line that is not a miss. It is the notation the lesson teaches, and it stands still, where a miss marches.
- **The heights read off a line or curve** (y = 5) are solid thin ink, no longer dashed.
- **One step across** (the run, "1") is blue, like x. The guides that only drop a point to the floor are grey.
- **Inequalities are regions:** the tested points stay violet, as marked points; their height y is emerald.
- **Moving the curve:** the vertex dot is emerald like k and sits on the blue line of h. The x of the formula stays grey, so that h stands out next to it.
- **When lines never meet:** both controls of the moving line, its steepness and its start, are emerald.
- **Completing the square:** the widths 3 and 3 are emerald, because they are b halved. The strips themselves are ink.

## Vectors and matrices

| Lesson | Now | Proposed |
|---|---|---|
| A point is an address | x blue, y amber | x blue, **y emerald** |
| A vector is a move | Δx blue, Δy amber, v violet, flag rose, start grey | Δx blue, **Δy emerald, v ink, flag ink** |
| Moves add up | u blue, v amber | u blue, **v emerald**, shortcut ink (question 2) |
| A matrix reshapes the plane | across arrow blue, up arrow amber | across blue, **up emerald** |
| Points are recipes | arrows blue and amber, x and y rose | arrows blue and **emerald**, **the marked point violet** |
| Turning the plane | arrows blue and amber, dot rose | arrows blue and **emerald**, **dot violet** |
| Order matters | stretch blue, turn amber, dot rose | stretch blue, **turn emerald, dot violet** |
| Stretching space | a blue, d amber, area violet when turned over | a blue, **d emerald, area ink**, with a pattern and its minus sign when turned over |
| Collapsing into a line | pair blue and amber, shared landing rose | pair blue and **emerald, the two marked dots violet, landing ink** |
| Undoing a move | stretch blue, undo emerald | no change (question 3) |
| Systems are intersections | input blue, its image amber, target rose | input blue, **image ink, target violet** |
| The axes that stay on track | grid blue, probe amber, λ emerald | **grid grey, probe blue**, λ emerald |

Settled while building, where the list said nothing:

- **The flag** that a matrix carries is violet, like the dot marked on it. The moving axes of the grid are grey.
- **The rails of the shortcut** in Moves add up are grey: a control is never ink, and blue and emerald are the two moves.
- **A gap while exploring** (to the pin, or off the track) is violet dots. After an answer it is dashed ink, as everywhere.
- **Stretching space** told a turned-over tile by a change of "glow". It now has stripes, and the two texts say so.
- **Collapsing into a line:** the arrow pair A is ink, and `u ≠ v` is violet in the formula, like the two dots.

## Trigonometry

| Lesson | Now | Proposed |
|---|---|---|
| Measuring turns | turn and ribbon amber, r blue | **turn and ribbon violet**, r blue |
| Shadows on the axes | cos blue, sin rose, θ amber | cos blue, **sin emerald, θ violet** |
| The slope of a spin | cos blue, sin rose, tan emerald, θ amber | cos blue, **sin emerald, tan ink, θ violet** |
| Unrolling the circle | A blue, ω amber, trace rose | A blue, **ω violet, trace emerald** |
| Triangles inside circles | cos² blue, sin² rose, 1 grey | cos² blue, **sin² emerald, 1 ink** |

Settled while building, where the list said nothing:

- **The bead** is violet with the turn it marks. Only its first introduction had it grey.
- **The choices for tan θ** are grey, because a control is never ink.
- **The box of area 1** has an ink line where cos² ends and sin² starts, because blue and emerald are the same grey without colour. The space an answer leaves over is dashed inside the box, clear of its outline.
- **The landing page's Mathematics picture** shows this chapter's board, so it was drawn again, and its description says "green" in every language.

## Growth

| Lesson | Now | Proposed |
|---|---|---|
| Adding vs. multiplying | step blue, multiplier amber, start grey | step blue, **multiplier emerald**, start grey (question 4) |
| Folding and shrinking | bead and folds rose, half step amber | **bead blue, ribbon ink**; the half step keeps a label, not a colour |
| The speed limit of growth | n blue, e amber | n blue, **e ink**, as a solid ceiling line |
| Asking "How many steps?" | steps blue, target and machine amber | steps blue, **target emerald, machine grey** |
| Log scales | first length blue, second amber, whole emerald | first blue, **second emerald, whole ink** |

## Calculus

| Lesson | Now | Proposed |
|---|---|---|
| Average vs. instant speed | gap amber, rise rose, steepness emerald | **gap blue, rise emerald, steepness violet** (question 1) |
| Zooming in | curve and probe blue, slope emerald | **probe blue, curve ink, slope violet** |
| Peaks, valleys, and flat spots | surfer amber, level glow emerald, peak and valley amber | **surfer blue, level glow violet, peak and valley ink** |
| Adding up thin slices | count and strips blue, width and wall amber | **width and wall blue, strip height emerald, area ink**; the slice count is grey |
| Two sides of the same coin | area blue, height and edge amber, slope emerald | **edge blue, height emerald, area ink, slope violet** |

Settled while building, where the list said nothing:

- **Average vs. instant speed:** the curve is ink. The bridge and the resting pin are grey: the bridge's steepness is only an average, and the violet rail is the one it settles on.
- **Peaks, valleys, and flat spots:** the signs of the slope (+ 0 −) and the arrow of the true direction are violet, like the slope they come from.
- **Adding up thin slices:** the roof stays grey, because it is given. The slivers the strips leave out are almost empty, and after a coarse sum the strips fade so that the dashed slivers stand out.
- **Area below the floor** is striped, like a tile that was turned over in Vectors. It no longer has a dashed outline, which would read as a miss.
- **Two sides of the same coin:** the edge is its place, so the floor from 0 to x and the grip are blue, and the line up from it is emerald. The same number is then emerald as a height above and violet as a slope below, which is the point of the lesson.

## What the change touches

- The boards name their colours in code as well as in the content, so each lesson changes in both. Every Mathematics board file has 3 to 22 such places.
- Texts that name a colour: "Adding vs. multiplying" throughout, two feedback texts in "Measuring turns" and one in "Shadows on the axes". They change together with their boards, in the same commit. Notes for authors that name colours change too.
- Lesson ids and answers stay the same, so progress and due reviews are not affected.
- One pull request per chapter. Suggested order: Vectors (mostly amber to emerald), Trigonometry, Algebra, Calculus, Growth.
- Main risk: with more ink on a board, two results can look alike, as 5x and 6 would in Factoring. Check each board in both themes and in greyscale before its chapter ships.
