# Author's guide: from an idea to a board

For whoever writes or commissions a lesson. Fill in the brief, answer the questions beside it, then build.
The rules come from [the learning guide](../intuitive_interactive_learning.md) (it wins on any detail) and the look from
[DESIGN.md](../apps/web/DESIGN.md). This page only helps you choose.

## The formula comes last

*A fórmula vem por último.* The learner sees it, moves it and predicts it before it gets a symbol. Until Stage 4 no text,
label or spoken description may use the formal name or the formula. If a board makes no sense without its formula, the board is wrong.

## Still, moved by hand, in steps, or solid?

Take the first line that fits. Each one down costs the learner more attention.

| What has to be understood | Use | Example |
|---|---|---|
| Which thing is it? | **A still drawing** | Tiles on the chapter path, a review check before the answer |
| What happens when this grows or turns? | **Direct manipulation**, one or two controls | Sides of the square, slope of a line |
| What comes before what? | **A short sequence**, under 10 seconds, that can be replayed and stepped | Two cuts through the square; one line of code after another |
| Something is hidden from the front | **A solid**, with the reason written in the brief | Layers in a box |

**3D needs a reason.** Accepted: one part hides another, the thing is built in layers, or turning it is the idea. "It looks better" is not one.
Draw solids without perspective, so equal lengths stay equal; perspective is only for a lesson about viewpoint.
The view never turns by itself and never moves while the learner measures.

There is one 3D board so far, a solid made of blocks (`interactives/solid/SolidBoard.tsx`). No published lesson uses it yet.

## The brief

Copy this. It adds to the YAML template of the learning guide what an artist and a reviewer need.

```yaml
lesson: ""                # id and title
target_skill: ""          # one sentence, at most 160 characters
form: ""                  # still | direct | sequence | solid
why_this_form: ""         # for a solid: what would a flat drawing hide?

thumbnail: ""             # one shape that tells this lesson from its neighbours, without text
quantities:               # at most two move at once
  - { name: "", band: "", edge_or_area: "", range: "" }
  # first (across) blue, second (up) emerald, a third violet, what they make together ink

cue_sheet:                # Stage 1, at most 10 seconds; no words, numbers or symbols on the board
  - { at: "0 s", shows: "", caption: "", spoken: "", still: "" }

controls: []              # one or two; `first` when one should be tried alone
explore_prompt: ""        # at most 12 words, one concrete action

prediction:
  prompt: ""              # at most 12 words
  answer: ""
  misses:                 # each wrong option is a mistake someone really makes
    - { option: "", thinks: "", board_shows: "", hint: "" }

formal_expression: ""     # Stage 4 only, each symbol in the colour of its part
later_checks: []          # the same idea with other numbers, for the reviews after 1 and 6 days
spoken_description: ""    # the board in words; before the answer it never gives the answer away
```

## Writing the words

- **One prompt, one action.** "Slide b." Not "Explore how b affects the area."
- **A miss gets a local hint, never a verdict.** Show the difference on the board and name it: "The dashed strips are the pieces your answer left out."
- **Never rest on colour alone**, in text or on the board. Say "the strips", not "the grey ones".
- **Everything has a still path.** With movement off the same steps appear one tap at a time, and nothing is told only by motion or sound.
- Lessons are written in English first. The app's own words, spoken descriptions included, go into all five languages at once.

## Before review

By eye:

- [ ] A beginner understands Stage 1 in 10 seconds without reading a definition.
- [ ] One or two controls, and moving one visibly changes something at once.
- [ ] Every label and number sits on the thing it describes; there is no legend.
- [ ] The answer cannot be seen, or heard, before the learner commits to one.
- [ ] Each miss shows why it missed.
- [ ] No formula or formal name before Stage 4.
- [ ] The thumbnail is told apart from its neighbours at 48 px, in light and dark.
- [ ] Each quantity keeps one colour on the board, on its control and in the formula. Red is never used for a miss.
- [ ] It still works with movement off, with sound off, and in greys.

By machine:

| Check | Command |
|---|---|
| Word, time and control limits, order and prerequisites | `cd apps/api && bun test src/content` |
| Tiles stay on their grid and are all different | `cd apps/web && bun test src/components/learning/thumbnails.test.tsx` |
| Labels never overlap or leave the board | `cd apps/web && bun test src/components/learning/interactives/label-overlap.test.ts src/components/learning/interactives/labels.test.ts` |
| No exercise opens already solved; no formal name before Stage 4 (Mathematics chapters 2 to 4) | `cd apps/web && bun test src/components/learning/interactives/exercises.test.ts` |
| The board is described without giving the answer | `cd apps/web && bun test src/components/learning/interactives/spoken.test.tsx` |
| It fits every screen (published lessons) | `bun run test:e2e screen-shapes short-phone`, with the test database running |

## Example 1: the square of a sum stays flat

Published: `apps/api/src/content/square-of-a-sum.ts` and `interactives/BinomialSquare.tsx`.

```yaml
lesson: math-binomial-square-01, The square of a sum
target_skill: (a + b)² splits into a², two a·b strips and b², never just a² + b².
form: direct
why_this_form: >
  The idea is that four areas fill one square. All four are visible from the front, so depth would add
  something to look at and nothing to understand. The areas change with a and b, so the learner moves them.

thumbnail: One square cut once down and once across, the cuts off centre.
quantities:
  - { name: a, band: blue, edge_or_area: long side and its square, range: 1 to 8 }
  - { name: b, band: emerald, edge_or_area: short side and its square, range: 1 to 5 }
  - { name: ab, band: ink, edge_or_area: the two strips, range: follows a and b }

cue_sheet:
  - { at: 0 to 8 s, shows: Two cuts part the square into four pieces and they close again,
      caption: "One square, two cuts, four pieces.", spoken: the caption, still: One tap per step }

controls: [a, b]          # first: b alone, with a held at 6
explore_prompt: Slide a and b. Watch each piece resize.

prediction:
  prompt: a is 3, b is 2. Predict the total area.
  answer: 25
  misses:
    - { option: 13, thinks: only the two squares count, board_shows: both strips dashed, hint: The dashed strips are the pieces your answer left out. }
    - { option: 19, thinks: there is one strip, board_shows: one strip dashed, hint: the same }
    - { option: 10, thinks: squaring is doubling, board_shows: the whole square, hint: "Doubling adds the sides. Squaring fills the square: count every piece inside." }

formal_expression: (a + b)² = a² + 2ab + b²
later_checks: [a 5 and b 1, a 4 and b 3, a 6 and b 2]
spoken_description: A square with sides split into 3 and 2. The areas are said once the answer is right.
```

What to look for in review: the two strips look the same, because they are the same; ink belongs to neither side, because ab belongs to both.

## Example 2: the volume of a box needs depth

**A worked brief, not a lesson.** Nothing of it is built. The numbers come from VI 5.1 and 5.2.

```yaml
lesson: (not assigned), How many cubes fill the box
target_skill: A box holds as many cubes as one layer has, times the number of layers.
form: solid, shown as a short sequence with a pause
why_this_form: >
  From above, a box of 3 × 2 × 3 shows six squares, whether it has one layer or ten. The layers are the idea
  and a flat view hides them.

thumbnail: One block of three layers seen from the front corner, the layer lines drawn.
quantities:
  - { name: cubes in one layer, band: blue, edge_or_area: the floor of 3 by 2, range: fixed at 6 }
  - { name: layers, band: emerald, edge_or_area: the height, range: 1 to 3 }
  - { name: all cubes, band: ink, edge_or_area: the whole block, range: follows the layers }

cue_sheet:
  - { at: 0 s, shows: Six cubes make one layer, caption: One layer., spoken: the caption, still: First picture }
  - { at: 2 s, shows: A second layer lands on it, caption: The same layer again., spoken: the caption, still: Second picture }
  - { at: 4 s, shows: It stops and waits for the learner, caption: How many does the next layer add?, spoken: the caption, still: The question }

controls: [view]          # Top, Angled, Reset: buttons as well as dragging
explore_prompt: Look from above, then from the corner. What was hidden?

prediction:
  prompt: One more layer lands. How many cubes does it add?
  answer: 6
  misses:
    - { option: 3, thinks: only the front edge counts, board_shows: the back row of the layer dashed, hint: The dashed row stands behind the front one. }
    - { option: 12, thinks: it doubles again, board_shows: one layer beside the other two, hint: Each layer is as big as the first. }
    - { option: 18, thinks: gives the total, board_shows: only the new layer lit, hint: These are all the cubes. Count the new layer. }

formal_expression: 3 × 2 × 3 = 18, only once the last layer has settled
later_checks: [a floor of 4 by 2 with 2 layers, a floor of 3 by 3 with 4 layers]
spoken_description: A block 3 long, 2 deep and 2 layers high, twelve cubes. Another layer of the same size is about to land.
```

What to look for in review: at every allowed angle the layer lines and the lengths can be read; the view holds still while the learner counts;
the question can be answered from the spoken description alone.
