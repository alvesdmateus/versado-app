# Demo content QA: every published lesson on a phone-sized screen

Tested on 15 and 16 December 2026 against `origin/main` at `9f7a96b` (version 0.1.34). Story: [Demo content QA on Android phones](https://trello.com/c/Wbb2EYWI).

## Result

- **All 44 published lessons can be finished**, through all four stages and every practice item, at 390 × 844 and at 360 × 640. No crash and no unlock problem.
- **18 bugs**: 3 high, 7 medium, 8 low. None is a crash. The most serious is B01: in "The speed limit of growth" the required answer is almost impossible to hit with a finger, and the two lessons after it stay locked until it is hit.
- **Not checked: a real phone.** Everything here ran in an emulated phone. What is left for a device is in [Physical phone checklist](#physical-phone-checklist).

Published lessons: Algebra 12, Vectors & matrices 12, Circles, waves & trigonometry 5, Growth 5, Calculus 5, Programming 5. The electronics lessons are drafts and were not tested. Three more algebra lessons exist only on another local branch and were not tested either.

## How it was tested

| Pass | Screen | Theme and motion | What it did |
| --- | --- | --- | --- |
| 1 | 390 × 844 | light, reduced motion | Unlocked lessons in order. In every prediction and practice item, made each kind of wrong answer the board can name, on both sides of the target where possible (316 wrong answers), then the right one. |
| 2 | 360 × 640 | dark, normal motion | Unlocked lessons in order again, with one wrong answer per item, measuring layout. |
| 3 | both | | Rejected saves on one lesson per board type (28 boards), real touch events on precise controls, resume, sound and vibration, review screen, screen-reader tree, drag frame times. |

As well as the screen walk, each board's answer check was run over a grid of its possible answers, to find texts that do not fit the answer. Findings from that step were then confirmed on screen, except where an entry says otherwise.

Eight kinds of wrong answer that the first pass could not reach (most appear only in reviews) were then tried on screen, and their texts fit. Not seen on screen: the opposite-move text of `math-vector-01`, which only its review can trigger. Four texts can never appear with today's targets: `crosses` (`math-system-parallel-01`), `unsigned` (`math-integral-01`), and the sign texts of `math-determinant-01` and `math-exponent-folding-01`.

Tests used Chromium with its own database (`versado_qa`); the shared `versado` database was not touched.

## Lesson by lesson

✓ means checked and fine. A bug number means the check failed for that reason. "Wrong answers" counts those made on screen at 390 × 844. Lesson ids are shown without their `-01` ending. Board movement under 20 px is not counted.

| Lesson | Finished at 390 | Finished at 360 | Wrong answers | Zero-jargon start | Controls (max 2) | Labels readable and anchored | Prediction gate | Wrong-answer text fits the board | Formal terms last | Board stays put between stages | Fits 360 × 640 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Algebra** | | | | | | | | | | | |
| `math-area-product` | ✓ | ✓ | 2 | ✓ | 2 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `math-binomial-square` | ✓ | ✓ | 2 | ✓ | 2 | ✓ | ✓ | ✓ | ✓ | resizes (B12) | 126 px over (B02) |
| `math-linear-slope` | ✓ | ✓ | 3 | ✓ | 1 | ✓ | ✓ | ✓ | ✓ | ✓ | 52 px over (B02) |
| `math-linear-intercept` | ✓ | ✓ | 2 | ✓ | 1 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `math-slope-intercept` | ✓ | ✓ | 11 | ✓ | 2 | B13 | ✓ | ✓ | ✓ | ✓ | 7 px over (B02) |
| `math-quad-shape` | ✓ | ✓ | 3 | ✓ | 1 | ✓ | ✓ | ✓ | ✓ | ✓ | 52 px over (B02) |
| `math-quad-vertex` | ✓ | ✓ | 10 | ✓ | 2 | ✓ | B08 | ✓ | B16 | ✓ | 33 px over (B02) |
| `math-quad-general` | ✓ | ✓ | 4 | ✓ | 2 | ✓ | ✓ | ✓ | ✓ | ✓ | 45 px over (B02) |
| `math-quad-complete-square` | ✓ | ✓ | 3 | ✓ | 1 | ✓ | ✓ | ✓ | ✓ | resizes (B12) | 118 px over (B02) |
| `math-quad-roots` | ✓ | ✓ | 9 | ✓ | 1 | B13 | ✓ | ✓ | ✓ | moves 30 px (B12) | ✓ |
| `math-equation-intersection` | ✓ | ✓ | 2 | ✓ | 1 | ✓ | B09 | ✓ | ✓ | ✓ | 20 px over (B02) |
| `math-system-parallel` | ✓ | ✓ | 2 | ✓ | 2 | ✓ | ✓ | ✓ | ✓ | moves 30 px (B12) | 44 px over (B02) |
| **Vectors & matrices** | | | | | | | | | | | |
| `math-point` | ✓ | ✓ | 8 | ✓ | 2 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `math-vector` | ✓ | ✓ | 5 | ✓ | 2 | B13 | ✓ | ✓ | ✓ | ✓ | ✓ |
| `math-vector-sum` | ✓ | ✓ | 3 | ✓ | 2 | B13 | ✓ | ✓ | ✓ | ✓ | ✓ |
| `math-matrix-stretch` | ✓ | ✓ | 8 | ✓ | 2 | ✓ | ✓ | ✓ | ✓ | moves 30 px (B12) | ✓ |
| `math-matrix-columns` | ✓ | ✓ | 3 | ✓ | 2 | B13 | ✓ | B11 | ✓ | moves 30 px (B12) | ✓ |
| `math-matrix-rotation` | ✓ | ✓ | 7 | ✓ | 1 | ✓ | ✓ | ✓ | ✓ | moves 30 px (B12) | ✓ |
| `math-transform-order` | ✓ | ✓ | 5 | ✓ | 1 | B13 | ✓ | ✓ | ✓ | moves 30 px (B12) | 156 px over (B02) |
| `math-determinant` | ✓ | ✓ | 9 | ✓ | 2 | ✓ | ✓ | ✓ | ✓ | moves 30 px (B12) | ✓ |
| `math-singular` | ✓ | ✓ | 7 | ✓ | 1 | ✓ | ✓ | B11 | ✓ | moves 30 px (B12) | 63 px over (B02) |
| `math-inverse` | ✓ | ✓ | 9 | ✓ | 2 | B13 | B01 | ✓ | B16 | moves 30 px (B12) | 42 px over (B02) |
| `math-linear-system` | ✓ | ✓ | 8 | ✓ | 2 | ✓ | ✓ | B18 | ✓ | moves 30 px (B12) | ✓ |
| `math-eigenvector` | ✓ | ✓ | 3 | ✓ | 1 | ✓ | ✓ | ✓ | ✓ | moves 30 px (B12) | 63 px over (B02) |
| **Circles, waves & trigonometry** | | | | | | | | | | | |
| `math-trig-radians` | ✓ | ✓ | 12 | ✓ | 1 | ✓ | ✓ | B11 | ✓ | moves 30 px (B12) | 118 px over (B02) |
| `math-trig-sincos` | ✓ | ✓ | 11 | ✓ | 1 | ✓ | ✓ | ✓ | ✓ | moves 30 px (B12) | 118 px over (B02) |
| `math-trig-tangent` | ✓ | ✓ | 12 | ✓ | 1 | ✓ | ✓ | B18 | ✓ | moves 30 px (B12) | 118 px over (B02) |
| `math-trig-waves` | ✓ | ✓ | 15 | ✓ | 2 | ✓ | B08 | ✓ | ✓ | moves 30 px (B12) | ✓ |
| `math-trig-identity` | ✓ | ✓ | 9 | ✓ | 1 | ✓ | ✓ | ✓ | ✓ | moves 30 px (B12) | 118 px over (B02) |
| **Growth, decay & logarithms** | | | | | | | | | | | |
| `math-growth-race` | ✓ | ✓ | 10 | ✓ | 2 | ✓ | ✓ | ✓ | ✓ | moves 30 px (B12) | 127 px over (B02) |
| `math-exponent-folding` | ✓ | ✓ | 8 | ✓ | 1 | ✓ | ✓ | ✓ | ✓ | moves 30 px (B12) | 41 px over (B02) |
| `math-compound-growth` | ✓ | ✓ | 15 | ✓ | 1 | ✓ | B01 | ✓ | ✓ | moves 30 px (B12) | ✓ |
| `math-logarithm` | ✓ | ✓ | 8 | ✓ | 1 | ✓ | B01 | B11 | ✓ | moves 30 px (B12) | 59 px over (B02) |
| `math-log-scale` | ✓ | ✓ | 11 | ✓ | 1 | ✓ | B01 | B18 | B16 | moves 30 px (B12) | ✓ |
| **Calculus** | | | | | | | | | | | |
| `math-secant` | ✓ | ✓ | 9 | ✓ | 1 | ✓ | B07 | B06 | ✓ | moves 30 px (B12) | 63 px over (B02) |
| `math-derivative` | ✓ | ✓ | 9 | ✓ | 2 | ✓ | ✓ | ✓ | ✓ | moves 30 px (B12) | 141 px over (B02) |
| `math-extrema` | ✓ | ✓ | 10 | ✓ | 1 | ✓ | ✓ | B06 | ✓ | moves 30 px (B12) | 161 px over (B02) |
| `math-integral` | ✓ | ✓ | 6 | ✓ | 2 | ✓ | ✓ | ✓ | ✓ | moves 30 px (B12) | 3 px over (B02) |
| `math-ftc` | ✓ | ✓ | 8 | ✓ | 1 | ✓ | B07 | ✓ | ✓ | moves 61 px (B12) | 53 px over (B02) |
| **Programming** | | | | | | | | | | | |
| `py-variable` | ✓ | ✓ | 9 | ✓ | 2 | ✓ | ✓ | B05 | ✓ | ✓ | ✓ |
| `py-update` | ✓ | ✓ | 8 | ✓ | 2 | ✓ | ✓ | B05 | ✓ | ✓ | ✓ |
| `py-copy` | ✓ | ✓ | 8 | ✓ | 2 | ✓ | ✓ | B05 | ✓ | ✓ | ✓ |
| `py-swap` | ✓ | ✓ | 3 | ✓ | 2 | ✓ | ✓ | ✓ | B10 | ✓ | ✓ |
| `py-types` | ✓ | ✓ | 7 | ✓ | 2 | B13 | B08 | B04 | ✓ | ✓ | ✓ |

Passed in all 44 lessons: no text or numbers on the board in Stage 1, no sideways scrolling, choice buttons at least 48 px tall, and no running animation or particles with reduced motion on.

## Findings from the 15 December review, tested again

| Finding | Result | Evidence |
| --- | --- | --- |
| A rejected prediction save, then Finish, leaves the lesson impossible to complete | **Fixed** | Tested on all 28 board types. Finishing returns to the prediction with "Your prediction did not save. Check it once more to finish." and the second try completes. Reloading after the failure also resumes at the prediction and completes. If only the final save fails, the retry button completes the lesson. |
| Resume picks the wrong lesson after switching chapters | **Confirmed** | B03 |
| Lesson sounds and vibration never fire | **Fixed** | Sounds started and vibration was requested on right and wrong answers in a maths and a programming lesson. Hearing and feeling them needs a phone. |
| Some Check buttons fall below a 640 px screen | **Confirmed, wider than reported** | B02: 25 lessons have a main button below the screen, not 7. |
| Boards leave positions out of their accessible labels | **Confirmed** | B14 |

## Cards

The board was checked again on 16 December 2026, after the review's 24 cards were added. Four bugs already have a card and need only a comment with the new evidence. The other 14 need a new card.

| Bug | Existing card | What the comment adds |
| --- | --- | --- |
| B02 | [Keep Check reachable on short phones and stop review jumps](https://trello.com/c/YMMiqc06) | 25 lessons instead of 7, and the explanation that scrolls away |
| B03 | [Resume the active chapter and retain practice progress](https://trello.com/c/kYY6baN3) | Still happens on version 0.1.34 |
| B14 | [Make every prediction solvable without seeing the board](https://trello.com/c/tZZgBnsT) | The 22 newer lessons with a fixed description |
| B15 | [Offer meaningful replay and reduced motion in every mode](https://trello.com/c/WD9iPWJn) | The lessons where Stage 1 loses its meaning |

Nothing has been created or changed in Trello yet.

## Bugs

High: blocks or misleads many learners in the demo. Medium: teaches something wrong or leaves the learner stuck for a while. Low: polish.

### B01 · High · The answer in "The speed limit of growth" is too fine for a finger

- **Steps:** At 360 × 640, open `math-compound-growth-01` and go to Predict. Drag the height to 2.718 and tap Check.
- **Expected:** A learner who knows the answer can place it.
- **Actual:** The accepted zone is 0.41 px tall on a 186 px rail. Real touch events aimed at the exact answer with about 1 px of wobble passed 4 times in 20; with about 2 px, once in 20. Practice 2 and 3 have the same problem (0 and 1 in 20 at 2 px). There are no + and − buttons. "Asking 'How many steps?'" and "Log scales" stay locked until this lesson is done.
- **Also tight:** `math-logarithm-01` (1.3 px), `math-log-scale-01` (1.7 px) and `math-inverse-01` (1.9 px) passed 8 or 9 times in 20 at 2 px.
- **Files:** `apps/web/src/components/learning/interactives/CompoundGrowth.tsx:44`, `apps/api/src/content/growth.ts:321` (tolerance), `LogRuler.tsx:31`, `rail.tsx`.

![The height rail in the growth lesson](img/01-e-height.png)

### B02 · High · On a small phone the Check button, and then the explanation, are off screen

- **Steps:** At 360 × 640, open `math-quad-complete-square-01`, go to Predict, choose 3, scroll down and tap Check.
- **Expected:** Check is visible without scrolling, and the explanation of the miss is visible after tapping it.
- **Actual:** 25 of 44 lessons have a main button below the screen at some point (3 to 161 px). In 10 of them the scroll needed to reach Check pushes most or all of the red explanation off the top: binomial square, complete the square, order matters, radians, sine and cosine, tangent, identity, growth race, derivative, extrema. The learner sees only a grey "Check again". A phone with browser bars has even less height.
- **Files:** `apps/web/src/pages/LessonPage.tsx` (`ScenePrompt`, `ActionFooter`), board heights in `interactives/`.

![Three lessons right after tapping Check](img/02-feedback-off-screen.png)

### B03 · High · Continue ignores the lesson the learner is in

- **Steps:** Complete `math-area-product-01` and `math-point-01`. Open `math-vector-01`, move to Explore, close it. Go to Learn.
- **Expected:** Continue offers "A vector is a move".
- **Actual:** Continue offers "The square of a sum" in chapter 1, and the course page opens chapter 1. The unfinished lesson is not mentioned.
- **Files:** `packages/core/src/learning/learning-service.ts:183` (takes the first unfinished lesson in course order), `apps/web/src/pages/LearnHubPage.tsx:80`.

![Continue offers a different lesson](img/03-resume.png)

### B04 · Medium · "Numbers add, text joins" explains the wrong program

- **Steps:** In `py-types-01`, practice 2, leave the right value as Number and tap Check. In practice 4, leave both as Number and tap Check.
- **Expected:** The text explains what the board shows.
- **Actual:** Practice 2 shows text plus number failing, but says "Two text tiles do fit together". Practice 4 shows 1 + 9 giving 10, but says "this is an error". With two texts in practice 4 the board shows "19" and the text says Python stops with an error.
- **Files:** `apps/api/src/content/programming.ts:481-484`, `interactives/ValueKinds.tsx`.

![Feedback that contradicts the board](img/05-types-feedback.png)

### B05 · Medium · Programming feedback repeats the lesson's numbers in other exercises

- **Steps:** In `py-variable-01`, practice 3, set line 1 to 1 and line 2 to 0. Tap Check.
- **Expected:** The text uses the values on the board, or none.
- **Actual:** "8 landed in x and pushed the 3 out", with no 8 or 3 on screen. The same happens in `py-update-01` ("starts from 8") and `py-copy-01` ("a copy of 4"), in practice 3 and in their reviews.
- **Files:** `apps/api/src/content/programming.ts:119-121, 210-211, 297`.

![Numbers that are not on the board](img/06-hardcoded-numbers.png)

### B06 · Medium · Calculus feedback states the opposite of the board

- **Steps:** (1) In `math-extrema-01`, practice 3, put the pin on the hilltop (−1), choose Rising, tap Check. (2) In the review of `math-secant-01`, choose 2.
- **Expected:** The text matches the picture.
- **Actual:** (1) "Your pin marks a valley" while the pin is on the hilltop; the review does the same. (2) "The bridge rises toward the right" on a falling hillside.
- **Also:** In `math-extrema-01` every other misplaced pin gets "Crossing the floor measures height", even when the pin is nowhere near a floor crossing.
- **Files:** `apps/api/src/content/calculus.ts:148, 339-340`, `interactives/CalculusSlope.tsx:397`.

![The pin is on the hilltop](img/07-valley-hilltop.png) ![The hillside falls here](img/08-secant-review.png)

### B07 · Medium · Answer buttons stay hidden until a slider is exactly right, and nothing says so

- **Steps:** In `math-secant-01`, practice 3 ("Start with gap 1. Predict the final, not current, steepness."), move Pin gap near 1, for example 1.03.
- **Expected:** The answers are visible, or the screen says what is missing.
- **Actual:** No answers appear and Check stays grey until the gap is exactly 1.00. The slider has 300 positions. `math-ftc-01`, practice 3, does the same with the edge at 1, though its 0.1 steps are easy to hit.
- **Files:** `interactives/CalculusSlope.tsx:138` (`practiceInput`), `interactives/CalculusArea.tsx:179`.

![Nothing to answer with](img/04-no-choices.png)

### B08 · Medium · Three practice items open already solved

- **Steps:** Open practice 2 of `math-quad-vertex-01`, practice 2 of `math-trig-waves-01` or practice 3 of `py-types-01`. Tap Check without touching anything.
- **Expected:** The learner has to make a prediction.
- **Actual:** "Your answer lands where the board does."
- **Note:** The review of `math-integral-01` has the same flaw, but the spaced-review work already handles it, so it is not included here.
- **Files:** `apps/api/src/content/mathematics.ts:807`, `trigonometry.ts:438`, `programming.ts:512`.

![Solved before the learner moves](img/11-already-solved.png)

### B09 · Medium · "Equations are crossings" shows the crossing before asking for it

- **Steps:** Open `math-equation-intersection-01` and go to Predict.
- **Expected:** The learner predicts where the lines will cross, then sees it.
- **Actual:** Both full lines and their crossing are already drawn, so the learner only reads off the spot.
- **Files:** `interactives/LineIntersection.tsx`.

![The crossing is visible before the prediction](img/09-crossing-shown.png)

### B10 · Medium · "Swapping needs a spare box" writes three lines of code as one sum

- **Steps:** In `py-swap-01`, go to Write it, then practice 2.
- **Expected:** Three separate lines of Python.
- **Actual:** "t = a · a = b · b = t". The dot is the multiplication sign of the maths lessons. In the practice choices the text also breaks in the middle of a statement, so the three options are hard to tell apart.
- **Files:** `apps/api/src/content/programming.ts:393`, `interactives/NameBox.tsx:499`.

![Three statements read as one formula](img/10-swap-formula.png)

### B11 · Low · Some feedback describes a different exercise

- **Steps and actual:**
  - `math-matrix-columns-01` review, steps mixed up: says "across arrow twice", but this recipe uses the across arrow once and the up arrow twice.
  - `math-logarithm-01` review, choose 100: says "doubled bar", but the steps are tenfold.
  - `math-trig-radians-01` practice 3, any near miss: says the ribbon "misses the opposite edge", but the goal is one radius length.
  - `math-singular-01`, arrow at 140°: says "A narrow tile", but the tile is nearly square.
- **Expected:** The text fits the exercise on screen.
- **Files:** `apps/api/src/content/vectors.ts:568, 930`, `growth.ts:416`, `trigonometry.ts:121`.

### B12 · Low · The board moves or changes size when Predict opens

- **Steps:** In `math-matrix-stretch-01`, go from Explore to Predict and watch the board.
- **Expected:** The board keeps its place and size.
- **Actual:** It drops 30 px in 28 lessons (61 px in `math-ftc-01`), because space is reserved for longer feedback. In `math-binomial-square-01` and `math-quad-complete-square-01` the board also grows, by 25 and 8 px at 390 px wide.
- **Files:** `apps/web/src/pages/LessonPage.tsx:148` (`reserve`), `interactives/BinomialSquare.tsx`, `interactives/CompleteSquare.tsx`.

### B13 · Low · Labels are cut off or cover each other

- **Steps and actual:**
  - Predict in `math-vector-01`, `math-vector-sum-01` and `math-matrix-columns-01`: the top of "Up" is cut off by the board edge. The "k" in `math-quad-roots-01` is cut the same way.
  - Any wrong answer in `math-inverse-01`: five or six small labels pile up on the tile.
  - Practice 4 of `py-types-01`, correct answer: "TypeError" is covered by "should stop with an error".
  - Wrong answers in `math-transform-order-01`: coordinates overlap.
  - Write it in `math-slope-intercept-01`: "c = 3 sets the crossing" breaks in the middle of "c = 3".
- **Expected:** Every label can be read. The smallest board text is also under 9 px at 360 px wide.
- **Files:** `interactives/rail.tsx:177`, `MatrixInverse.tsx`, `ValueKinds.tsx`, `MatrixOrder.tsx`.

![Cut-off rail labels](img/12-clipped-label.png) ![Labels piled on the tile](img/13-inverse-overlap.png)

### B14 · Low · Screen readers get the same board description whatever the learner does

- **Steps:** With TalkBack or the accessibility tree, open Predict in `math-trig-radians-01`, move the control and check.
- **Expected:** The description says what the board shows now.
- **Actual:** In 22 maths lessons (from "Turning the plane" to "Two sides of the same coin") the description never changes. It is the prompt or the lesson's summary, and some read out formal terms in Stage 1. `math-vector-01` does not say where the dot and flag are. Descriptions are in English in every language. The sliders themselves are announced correctly in Chromium.
- **Files:** the `label` passed to `Svg` in the `Circle*`, `Calculus*`, `Matrix*`, `GrowthRace`, `ExponentRibbon`, `CompoundGrowth`, `DoublingMachine`, `LogRuler` and `VectorMove` boards.

### B15 · Low · With reduced motion, Stage 1 shows only the final picture

- **Steps:** Turn on reduced motion and open `math-area-product-01`, `math-linear-intercept-01`, `math-quad-vertex-01`, `math-quad-general-01` or `math-quad-roots-01`.
- **Expected:** A still picture that still shows the change, such as a ghost of the start.
- **Actual:** "A rectangle grows, tile by tile" over a finished rectangle. Replay does nothing visible.
- **Files:** `LessonPage.tsx`, the `AreaProduct`, `SlopeIntercept` and `Parabola` boards.

### B16 · Low · A few formal terms arrive before Stage 4

- **Steps and actual:** `math-inverse-01` labels its Predict rails "1/a" and "1/d", which is the rule to be discovered. `math-quad-vertex-01` says "The vertex" in Explore. `math-log-scale-01` says "logarithmic ruler" in Predict.
- **Expected:** Plain words until Write it.
- **Files:** `interactives/MatrixInverse.tsx:218`, `apps/api/src/content/mathematics.ts`, `growth.ts`.

### B17 · Low · "Update from the old value" logs drawing errors

- **Steps:** With normal motion, open `py-update-01` and watch the console during Stage 1.
- **Expected:** No errors.
- **Actual:** `<rect> attribute width: A negative value is not valid`, several times. Nothing visible breaks.
- **Files:** `interactives/NameBox.tsx:400` (`16 * join - 3` is negative at the start of the join).

### B18 · Low · The sign of the gap flips between boards

- **Steps:** In `math-log-scale-01`, place the marker too far left and check. Compare with `math-logarithm-01`, choosing a height that is too low.
- **Expected:** One meaning: yours minus the target.
- **Actual:** Too low shows "Δ +1.4" in Log scales and "Δ −7.5" in the other lesson. `math-linear-system-01` also shows target minus yours. In `math-trig-tangent-01` an upright beam never hits the wall, yet the board shows "Δ −1".
- **Files:** `interactives/LogRuler.tsx`, `MatrixSystem.tsx`, `CircleTrig.tsx`.

## Not filed here

- The review-screen problems and the slope and parabola direction hints belong to the spaced-review work.
- The API does not start without `RESEND_API_KEY` and a Stripe key, although the setup notes list neither. This affects only local setup.

## Frame rate and one-handed use

- **Frame rate, indicative only.** The test computer was fully loaded, and this was a development build. Dragging in eight lessons gave a typical frame of 17 ms and 1 to 8 ms of work per frame. One drag (`math-matrix-columns-01`) had stalls of about 100 ms, which a loaded computer can also cause. `math-inverse-01` did the most work per frame, so check it on the phone.
- **One-handed use.** Choice buttons are at least 48 px tall and + and − buttons 44 px. Rails and on-board handles are tighter at 360 px wide: the area that responds to touch is about 36 and 40 px. Vertical rails are all on the left edge, the far side for a right thumb. Only a hand can judge that.

## Physical phone checklist

About 20 minutes. Use the installed app on a mid-range Android phone, and a small one if you have it.

1. **Multiplying is area:** finish the whole lesson with one thumb. Can you reach the left rail?
2. **The speed limit of growth:** in Predict, try to place 2.718. Count your tries (B01).
3. **Completing the square:** in Predict, choose 3 and tap Check. Can you see both the button and the explanation (B02)?
4. **Undoing a move** and **Points are recipes:** drag quickly for ten seconds. Does anything stutter?
5. **Unrolling the circle:** does Stage 1 play smoothly?
6. **Sound and vibration:** do you hear and feel a right and a wrong answer? Does the speaker button silence it?
7. Switch the phone to dark theme, then turn on "Remove animations". Does a lesson still make sense?
8. Turn on airplane mode, answer a prediction and finish. Turn it off again. Can you complete the lesson?
9. Turn on TalkBack in **A vector is a move:** can you reach and move both sliders?
10. Set the system font to its largest size. Are Check and the choices still usable?
