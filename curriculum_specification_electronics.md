# Electronics Curriculum Specification
**Architecture reference:** `intuitive_interactive_learning.md` (the bible)
**Course id:** `electronics` · **Domain:** `engineering` · **Board:** `breadboard` (one board, many modes)
**Content:** `apps/api/src/content/electronics.ts` (chapter 1 and lessons 2.1–2.5 are published, the rest is draft; its header is the board contract)
**Circuit contract:** `apps/web/src/lib/circuit/types.ts`, `breadboard.ts` (hole ids, part kinds, faults)
**Pedagogical sequence:** See it → Wire it → Predict it → Name it

---

## What the learner does

A breadboard sits on the screen. The learner zooms and pans it, drags parts from a small
**parts tray** onto it, drags wire ends from hole to hole, and presses **Power**. The circuit
then works (an LED glows, a buzzer sounds) or fails with a **diagnostic mark** placed on the
exact spot: the gap in an open loop, the reversed LED, the burnt LED, the short.

It is a guided course, not a free sandbox. Every lesson presets most of the build and puts
**at most 2 kinds of part** in the tray, so a lesson never has more than two things to vary
(bible §1.1, Control Constraints).

## Course rules (on top of the bible)

1. **Stage 1 never shows a schematic or a number.** The anchor is a physical picture: a
   ring of light running out of a battery, round a loop and back; a one-way valve; metal clips
   hidden under the holes. No symbols, no volts, no ohms. Numbers first appear in Stage 2,
   anchored on the part they describe (a value tag on the resistor, a current tag riding the
   wire), and the schematic symbol first appears in Stage 4, colour-mapped to the real part.
2. **The prediction is a build or a Power-on outcome.** The learner commits *before* power
   flows: which of these boards lights, what this LED does when the switch opens, which resistor
   to fit, what a pin reads. In build-to-target lessons the build itself is the prediction:
   wire it, then press Power. Power stays off (dots frozen, LEDs dark) until the commitment.
3. **Diagnostic replay, never "Incorrect".** After a wrong commitment the board powers the
   learner's choice and runs **current dots** from the supply's + terminal. The dots travel
   until they reach the fault and stop there; the fault mark then appears on that spot (red
   brackets across an open gap, a flipped arrow on a reversed LED, smoke on a burnt LED, a
   zigzag along a short). Then the correct build powers next to it so the learner sees the
   discrepancy, not a verdict.
4. **Live current during exploration.** In Stage 2 the circuit is always powered: every drag
   re-simulates and re-draws within one frame (60 fps causal signalling). Dots speed up with
   more current; an LED's glow follows its brightness; a part that changes state pulses once.
5. **Real numbers, honest physics.** Values come from the shared contract (`LED_COLORS`
   forward voltages, `LED_RATED_AMPS` = 20 mA, `LED_BURN_AMPS` = 40 mA). Chapter 1 uses a
   **coin cell** (3 V with internal resistance, so a bare LED glows safely, as in real starter
   kits); chapter 2 switches to **USB power** (5 V, stiff), where a bare LED burns, which is
   exactly why the resistor exists. Chapters 3–4 use a 3.3 V dev board.
6. **Numbers on the wire.** Content targets are numeric (`z.record(z.number())`). A
   "which board" choice is answered with the **miss code** of the chosen board (0 = the
   working build); quantity choices are answered with the quantity itself (ohms, a reading,
   a brightness), never an option index. Wrong options are built from named misconceptions so
   every miss has a diagnostic replay.
7. **Sound and particles show cause.** Reuse the programming course's feedback layer
   (`lib/feedback/`): `snap` when a leg seats in a hole, `run` on Power, `correct` / `miss` on
   the verdict. A burnt LED gets a short soft "pop" and a smoke wisp (skipped under
   `prefers-reduced-motion`, falling back to a static scorch mark).

## Gate types

| Gate | What the learner commits | Runner support |
| :-- | :-- | :-- |
| **Pick a board** | Choose one of 3–4 mini boards (labelled A–D) drawn by the board from miss codes: "Which of these boards lights?" | **Today**: `ControlDef.choices` with `choiceLabels` A–D; option values are miss codes |
| **Pick an outcome** | Choose what happens on Power (goes out / stays lit / dims; brighter / dimmer) | **Today**: choices with word labels; values are numeric outcomes |
| **Pick a value** | Choose a quantity (ohms, blink count, pin reading) | **Today**: numeric choices from named misconceptions |
| **Build to target** | Wire the build, then press Power; the simulator judges it | **Later**: needs the build-gate framework story (prediction state is a `Build`, `evaluate` runs `simulate`). Marked `build: 1` in a target |

Every Stage-3 gate in this spec is a pick gate, so chapters ship on today's runner.
Build-to-target appears in practice items (`build: 1`) and becomes the Stage-3 gate of
chapter 4 once the framework story lands.

## Curriculum overview

| # | Chapter | Tagline | Lessons | Supply | Status |
| :-- | :-- | :-- | :-: | :-- | :-- |
| 1 | Closed loops | *Light only flows round a closed ring.* | 4 | coin cell 3 V | **Ship first** (live) |
| 2 | Resistance | *A resistor is a narrow pipe that keeps the LED alive.* | 5 | USB 5 V | Live lesson by lesson (2.1–2.5) |
| 3 | Dev boards | *A pin is a switch your code flips.* | 5 | dev board 3.3 V | Draft |
| 4 | Small builds | *Put it together: lights, sensors, alarms.* | 3 | dev board 3.3 V | Draft |

**17 lessons, 1 board** (`breadboard`, 17 modes). Course, chapters 1–2 and the finished lessons are `published`; the other lessons and chapters are `draft`:
the API never lists them to learners until published.

### Shared visual vocabulary (all chapters)

| Thing | Look | Colour token |
| :-- | :-- | :-- |
| Supply + (terminal, + rail, a HIGH pin) | Red-capped terminal, + rail stripe | `rose` |
| Supply − (terminal, − rail, GND, a LOW pin) | Dark terminal, − rail stripe | `slate` |
| Wire / jumper, and a strip that conducts | Insulated jumper; the strip under it glows when joined | `blue` |
| Resistor (body, value tag, ohms) | Banded body; value tag on the body | `amber` |
| LED (glow, brightness, forward voltage) | Dome with a long leg (+) and a flat rim on the short leg (−); lit in its own colour | `emerald` |
| Current | Dots flowing + → part → −, speed ∝ current | `violet` |
| Switch, button, knob (the learner's hand) | Lever / cap / dial | `blue` |
| Fault marks | Board fault red **plus a shape** (never colour alone): open = brackets across the gap; reversed = flipped arrow on the part; burnt = smoke + cracked dome; short = zigzag along the path; floating = dashed "?" on the pin | board fault red (not a content token) |

Rules: the + terminal and the + rail always share `rose`, so "which side is +" is a colour
the learner already knows by lesson 1.2. Labels and live numbers sit on the part (a value tag
on the resistor, a current tag on the wire, a reading on the pin), never in a legend.

### Breadboard model (from the contract)

- Holes `a`–`e` of one column are one strip; `f`–`j` of the same column are another; the
  centre gap separates them (`stripKey`). Rails `+T`/`-T` (top) and `+B`/`-B` (bottom) run
  the whole length. Off-board pins (supply terminals, dev-board headers) are `"<partId>.<pin>"`.
- Lessons use 10–30 columns; rails are hidden in chapter 1 (`rails: false`) and appear in
  chapter 2.
- Parts: `supply`, `wire`, `resistor`, `led`, `button`, `switch`, `potentiometer`, `buzzer`,
  `mcu`. Faults: `open`, `short`, `reversed`, `overcurrent`, `floating`.

### Miss codes (pick-a-board options)

A "which board" option is the lesson's working build with one named mistake applied. The
option's value is the code; the board draws the mini board from the code. `0` is always the
working build.

| Code | Name | The board it draws | Fault the replay shows |
| :-: | :-- | :-- | :-- |
| 0 | — | The working build | none |
| 1 | `open` | One wire end in a dead hole | `open` (gap marked) |
| 2 | `oneWire` | Only the wire out of +; no way back | `open` |
| 3 | `sameEnd` | Both wires on the same supply terminal | none, LED dark (no push) |
| 4 | `reversed` | LED (or buzzer) turned round | `reversed` |
| 6 | `row` | A wire end on the right lettered row, wrong column | `open` |
| 7 | `gap` | A wire end in the right column, across the centre gap | `open` |
| 8 | `bypass` | Both legs of a part in one strip | part skipped (dark, or LED unprotected) |
| 9 | `parallel` | The part across the LED instead of in the loop | depends: LED dark or burnt |
| 10 | `bare` | No resistor (USB power) | `overcurrent` (burnt) |
| 11 | `outerLegs` | Potentiometer wired by its two outer legs | none, knob does nothing |
| 12 | `wiperOnly` | Only the potentiometer's middle leg wired | `open` |
| 13 | `wrongPin` | LED on another pin than the code drives | none, LED dark |
| 14 | `noGround` | LED returns to 3V3 instead of GND | none, LED dark |

(Code 5 is reserved.) Quantity gates name their misses per lesson (`ignoreVf`, `milli`, …).

---

## Chapter 1 · Closed loops
**Tagline:** *Light only flows round a closed ring.*
**Supply:** coin cell (`supply`, `volts: 3`, internal resistance ≈ 50 Ω → a green LED gets
≈ 16 mA). The chapter's LED is green, so emerald matches the formulas and red only ever marks a
fault. **Layout:** 10–12 columns, no rails; 1.1, 1.2 and 1.4 are framed close up on the top strips. **Tray:** wire only (≤ 1 kind) except 1.4
(switch + wire).

Gates in this chapter: all four Stage-3 gates are **pick gates** and run on today's runner.
`build: 1` practice items are graded by simulating the lesson's own controls; placing parts freely
waits for the build-gate story. `turned: 1` turns the battery round (+ at the bottom).

### Lesson 1.1 · A loop lights the lamp
```yaml
module_id: "el-loop-01"
board: "breadboard"           # mode 0: loop
title: "A loop lights the lamp"
target_skill: "Current only flows round a closed loop: out of +, through the LED, back to −."
cognitive_load_budget: { max_simultaneous_variables: 2, on_screen_word_limit: 20 }
stage_1_anchoring:
  visual_metaphor: "A ring of light runs out of a battery, round a track, through a little dome
    that glows, and back in. A section of track lifts away: the light stops everywhere at once
    and the dome goes dark. The section drops back: light flows again."
  caption: "Light runs round the ring. Break it and everything stops."
  duration_seconds: 8
  pretraining_elements: ["Battery (+ rose / − slate)", "Glowing dome (emerald)", "Running light (violet)"]
stage_2_exploration:
  prompt: "Plug in both wires. Pull one out."
  preset: ["coin cell off-board (bat.+, bat.-)", "green LED a3/a4, long leg a3"]
  tray: ["wire"]
  interactive_controls:
    - { control_type: toggle, variable_name: outWire, label: "Wire from +", states: ["Loose", "Plugged in"],
        color: rose, visual_signaling: "The wire's free end seats in the LED's strip; dots start or stop at once" }
    - { control_type: toggle, variable_name: backWire, label: "Wire back to −", states: ["Loose", "Plugged in"],
        color: slate, visual_signaling: "Same, on the return side; the LED glows only when both are in" }
  in_plane: "Drag either wire end; the toggle is its keyboard path"
  spatial_contiguity_rules: ["Dots ride the wires themselves", "A loose end shows a small gap mark at its tip"]
stage_3_prediction_loop:
  icap_target: interactive
  gate: pick-a-board
  challenge_prompt: "Which of these boards lights?"
  user_action: "Pick board A–D before Power; Power then runs all four."
  target: { answer: 0, seed: 1 }
  options: [0 working, 2 oneWire, 1 open, 3 sameEnd]
  adaptive_feedback:
    on_common_misconception: "Follow the dots: they stop where the ring is broken."
    on_success: "Out of +, through the dome, back to −. A closed loop."
    misconceptions:
      oneWire: "Dots leave + but have no way back. A loop needs a return wire."
      open: "The ring has a gap. Dots stop at the loose end."
      sameEnd: "Both wires start at +. Nothing pushes the dots round."
stage_4_formalization:
  formal_expression: "+ → ▷| → − (a closed loop)"
  caption: "A circuit is a closed loop from + back to −."
  color_mapping:
    - { symbol: "+", matches_visual: "Battery + terminal", color: rose }
    - { symbol: "▷|", matches_visual: "The LED", color: emerald }
    - { symbol: "→", matches_visual: "Dots running round the loop", color: violet }
    - { symbol: "−", matches_visual: "Battery − terminal", color: slate }
practice:
  - { fade: guided, prompt: "Watch the loop close and the LED light.", target: { build: 1, lit: 1 } }
  - { fade: assisted, prompt: "The + wire is in. Close the loop.", target: { build: 1, lit: 1 }, preset: [outWire] }
  - { fade: autonomous, prompt: "Battery turned round. Wire the loop so the LED lights.", target: { build: 1, lit: 1, turned: 1 } }
retention_hooks:
  interleaved_variation: "Battery turned round: + is now at the bottom."
  spaced_review_prompt: "Battery turned round. Which board lights?"
  review_target: { answer: 0, seed: 4, turned: 1 }
  review_on_success: "That board's ring closes, so dots flow round it."
```

### Lesson 1.2 · An LED is a one-way door
```yaml
module_id: "el-led-direction-01"
board: "breadboard"           # mode 1: polarity
title: "An LED is a one-way door"
target_skill: "An LED lets current through one way only: long leg toward +, flat side toward −."
cognitive_load_budget: { max_simultaneous_variables: 1, on_screen_word_limit: 20 }
stage_1_anchoring:
  visual_metaphor: "Water runs through a pipe with a hinged flap. Pushed one way, the flap swings
    open and the pipe glows; pushed the other way, the flap slams shut and nothing moves."
  caption: "The door opens one way only."
  duration_seconds: 8
  pretraining_elements: ["Long leg (rose side)", "Flat rim (slate side)"]
stage_2_exploration:
  prompt: "Flip the LED. Watch which way lights it."
  preset: ["coin cell", "both wires", "green LED a3/a4"]
  tray: []                    # nothing to add: one variable, the LED's direction
  interactive_controls:
    - { control_type: toggle, variable_name: flip, label: "Long leg", states: ["Toward +", "Toward −"],
        color: emerald, visual_signaling: "The LED rotates in place; dots flow, or pile up at the flat rim" }
  in_plane: "Tap the LED to flip it"
  spatial_contiguity_rules: ["Tag the long leg + and the flat rim − on the part itself"]
stage_3_prediction_loop:
  icap_target: interactive
  gate: pick-a-board
  challenge_prompt: "Which LED lights?"
  user_action: "Pick a board before Power."
  target: { answer: 0, seed: 1 }
  options: [0 working, 4 reversed, 3 sameEnd]
  adaptive_feedback:
    on_common_misconception: "Dots reach the LED and stop at its closed door."
    on_success: "Long leg to +, flat side to −. The door opens."
    misconceptions:
      reversed: "Long leg faces −. The door is shut; dots stop at the LED."
      sameEnd: "Both legs reach +. Nothing pushes through the door."
stage_4_formalization:
  formal_expression: "anode (+) ▷| cathode (−)"
  caption: "Current enters the anode. The bar marks the cathode."
  color_mapping:
    - { symbol: "anode (+)", matches_visual: "Long leg", color: rose }
    - { symbol: "▷|", matches_visual: "The LED: the arrow points the way current flows", color: emerald }
    - { symbol: "cathode (−)", matches_visual: "Flat rim, short leg", color: slate }
# practice choices name the side ("On the left" / "On the right"), never "toward +", which is the answer
practice:
  - { fade: guided, prompt: "Watch the LED flip and light.", target: { build: 1, lit: 1, faults: 0 } }
  - { fade: assisted, prompt: "The legs are tagged. Turn the LED so it lights.", target: { build: 1, lit: 1, faults: 0, legs: 1 }, preset: [legs] }
  - { fade: autonomous, prompt: "Battery turned round. Which side does the long leg go?", target: { build: 1, lit: 1, faults: 0, turned: 1 } }
retention_hooks:
  interleaved_variation: "Battery turned round: + is now at the bottom."
  spaced_review_prompt: "Battery turned round. Which LED lights?"
  review_target: { answer: 0, seed: 4, turned: 1 }
  review_on_success: "Its long leg still faces +, wherever + sits."
```

### Lesson 1.3 · The board's hidden strips
```yaml
module_id: "el-strips-01"
board: "breadboard"           # mode 2: strips
title: "The board's hidden strips"
target_skill: "Holes a–e of one column are joined underneath, f–j are another strip; the centre gap splits them."
cognitive_load_budget: { max_simultaneous_variables: 2, on_screen_word_limit: 22 }
stage_1_anchoring:
  visual_metaphor: "The board's plastic turns see-through. Under the holes, short metal clips
    stand in upright rows of five, with a wide gap in the middle. A leg pushed into a hole grips
    the clip, and the whole clip glows."
  caption: "Under the holes, clips join them in fives."
  duration_seconds: 8
  pretraining_elements: ["Metal clip (blue)", "Centre gap (slate)"]
stage_2_exploration:
  prompt: "Move the wire end. Watch which holes join."
  preset: ["coin cell", "+ wire into a2", "green LED long leg c5, short leg c6", "wire from bat.- to e6"]
  tray: []
  interactive_controls:
    - { control_type: drag_handle, variable_name: column, label: "Column", range: 1..8, axis: x, color: blue,
        visual_signaling: "The wire end slides along the board; the clip under it lights up blue" }
    - { control_type: drag_handle, variable_name: row, label: "Row", range: 0..9 (a..j), axis: y, color: blue,
        visual_signaling: "Crossing the centre gap switches to the other clip; the LED lights only in column 5, rows a–e" }
  in_plane: "Drag the wire end itself; rails bind column (x) and row (y)"
  spatial_contiguity_rules: ["The joined clip glows under its holes", "Row letters and column numbers sit on the board edge"]
stage_3_prediction_loop:
  icap_target: interactive
  gate: pick-a-board
  challenge_prompt: "Which of these boards lights?"
  user_action: "Pick a board before Power; the plastic turns see-through on reveal."
  target: { answer: 0, seed: 1 }
  options: [0 working, 6 row, 7 gap, 8 bypass]
  adaptive_feedback:
    on_common_misconception: "See-through view: the clips show which holes really join."
    on_success: "Wire and leg share one clip, so the loop closes."
    misconceptions:
      row: "Holes along a lettered row are not joined. Clips run up and down."
      gap: "The clip stops at the centre gap. The wire sits on the other clip."
      bypass: "+ and − meet on one clip. Current takes the clip and skips the LED."
stage_4_formalization:
  formal_expression: "column: a–e | gap | f–j"
  caption: "Each column has two strips of five, split by the centre gap."
  color_mapping:
    - { symbol: "a–e", matches_visual: "Upper clip", color: blue }
    - { symbol: "f–j", matches_visual: "Lower clip", color: blue }
    - { symbol: "gap", matches_visual: "Centre gap", color: slate }
practice:
  - { fade: guided, prompt: "Watch the wire end find the LED's clip.", target: { column: 5, row: 0 } }
  - { fade: assisted, prompt: "Column is set. Pick the row that lights it.", target: { column: 5, row: 3 }, preset: [column] }
  - { fade: autonomous, prompt: "LED below the gap. Join the wire to its clip.", target: { column: 5, row: 7, side: 1 } }
retention_hooks:
  interleaved_variation: "LED moved below the gap: rows f–j now carry it."
  spaced_review_prompt: "LED below the gap. Which board lights?"
  review_target: { answer: 0, seed: 4, side: 1 }
  review_on_success: "Wire and leg share the lower clip, f to j."
```

Note: 1.3's practice uses the Stage-2 controls (`column`, `row`) as the answer (a set gate,
today's runner); `side: 1` in the autonomous item moves the LED below the gap. Every practice item starts with the
wire across the gap from the LED, so none of them passes untouched.

### Lesson 1.4 · A switch opens the loop
```yaml
module_id: "el-switch-01"
board: "breadboard"           # mode 3: switch
title: "A switch opens the loop"
target_skill: "A switch is a gap you can close; anywhere in the loop, opening it stops the whole loop."
cognitive_load_budget: { max_simultaneous_variables: 2, on_screen_word_limit: 22 }
stage_1_anchoring:
  visual_metaphor: "A drawbridge sits in the ring of light. It lifts and every bit of light in
    the ring stops at once, before and after the bridge; it drops and all of it moves again."
  caption: "Lift the bridge and the whole ring stops."
  duration_seconds: 8
  pretraining_elements: ["Drawbridge switch (blue)", "Ring of light (violet)"]
stage_2_exploration:
  prompt: "Open the switch. Move it to the other side."
  preset: ["coin cell", "green LED", "wires"]
  tray: ["switch", "wire"]
  interactive_controls:
    - { control_type: toggle, variable_name: closed, label: "Switch", states: ["Open", "Closed"], color: blue,
        visual_signaling: "Every dot in the loop freezes at once when it opens" }
    - { control_type: toggle, variable_name: side, label: "Switch sits", states: ["Before the LED", "After the LED"],
        color: blue, visual_signaling: "The switch slides to the return side; opening it still stops every dot" }
  spatial_contiguity_rules: ["The open gap is marked on the switch lever"]
stage_3_prediction_loop:
  icap_target: interactive
  gate: pick-an-outcome
  challenge_prompt: "Switch after the LED. Open it. What happens?"
  user_action: "Choose Goes out, Stays lit or Dims before the switch opens."
  target: { brightness: 0, side: 1 }
  choices: { 1: "Stays lit", 0: "Goes out", 0.5: "Dims" }
  adaptive_feedback:
    on_common_misconception: "Replay: every dot stops at once, on both sides."
    on_success: "Open it anywhere and the current stops everywhere."
    misconceptions:
      plusOnly: "On either side of the LED, it controls the whole loop."
      usedUp: "The LED uses no current up. The same dots return to −."
      unchanged: "The bridge is down, so the loop still runs."
      swap: "Dark, but the switch sits before the LED. Move it."
stage_4_formalization:
  formal_expression: "open ─/ ─ : I = 0"
  caption: "An open switch stops the current, I, all the way round."
  color_mapping:
    - { symbol: "─/ ─", matches_visual: "The switch lever", color: blue }
    - { symbol: "I = 0", matches_visual: "Frozen dots", color: violet }
practice:
  - { fade: guided, prompt: "Watch the switch open and the dots freeze.", target: { brightness: 0, side: 0 } }
  - { fade: assisted, prompt: "The switch is open. Close it. What happens?", target: { brightness: 1, side: 1, closed: 1 }, preset: [side] }
  - { fade: autonomous, prompt: "Put the switch after the LED, then turn the LED off.", target: { build: 1, lit: 0, side: 1, faults: 0 } }
retention_hooks:
  interleaved_variation: "Switch moved before the LED; same question."
  spaced_review_prompt: "Switch before the LED. Open it. What happens?"
  review_target: { brightness: 0, side: 0 }
  review_on_success: "Before or after, an open switch stops the whole loop."
```

---

## Chapters 2–4: how to read them

Chapter 1 above shows every template field. Chapters 2–4 list the fields that carry the
lesson's idea (anchor, controls, gate, misconceptions, formalization, review); the remaining
template fields (word budget, pretraining tokens, practice fades, review copy) are written
out in full in `apps/api/src/content/electronics.ts`, which `moduleSpecSchema` validates.

---

## Chapter 2 · Resistance
**Tagline:** *A resistor is a narrow pipe that keeps the LED alive.*
**Supply:** USB power (`volts: 5`, stiff). **Layout:** 16–20 columns, rails on (+T, −T), framed
close up on the top rails and rows a–e. The LED stays green, as in chapter 1, except in 2.3.
Numbers appear in Stage 2 here for the first time: a value tag on the resistor (Ω), a current
tag on the wire (mA), a brightness glow on the LED.

### Lesson 2.1 · A resistor saves the LED
```yaml
module_id: "el-resistor-01"
board: "breadboard"           # mode 4: protect
target_skill: "On a strong supply an LED needs a resistor in its loop to limit the current."
stage_1_anchoring:
  visual_metaphor: "Light races round a loop into a little dome; the dome flares, smokes and goes
    dark. A narrow part takes the place of a stretch of wire: a new dome glows steadily."
  caption: "Too much flow burns it out. A narrow part saves it."
  pretraining_elements: ["Resistor (amber)", "LED (emerald)"]
stage_2_exploration:
  prompt: "Power with and without the resistor."
  preset: ["USB supply on the rails", "green LED", "wires"]
  tray: ["resistor", "wire"]
  interactive_controls:
    - { control_type: toggle, variable_name: resistor, label: "Resistor", states: ["Left out", "In the loop"], color: amber,
        visual_signaling: "Without it the dots race, the LED flares and burns; with it they slow and the LED glows" }
  note: "Left out, a plain wire takes the resistor's place. Swapping parts brings a new LED."
stage_3_prediction_loop:
  gate: pick-a-board
  challenge_prompt: "Which LED survives Power?"
  target: { answer: 0, seed: 1 }
  options: [0 working, 10 bare, 9 parallel, 8 bypass]
  misconceptions:
    bare: "No resistor: nothing slows the dots, and the LED burns."
    parallel: "The resistor sits beside the LED, not in its loop. The LED still burns."
    bypass: "Both resistor legs grip one clip. Current skips it and burns the LED."
  on_success: "The resistor sits in the loop and slows the current."
stage_4_formalization:
  formal_expression: "+ → ─▭─ → ▷| → −"
  caption: "The resistor goes in the LED's loop, before or after it."
  color_mapping: ["─▭─ → resistor (amber)", "▷| → LED (emerald)"]
retention_hooks:
  interleaved_variation: "The working board has its resistor after the LED."
  spaced_review_prompt: "Which LED survives Power?"
  review_target: { answer: 0, seed: 4, side: 1 }
practice:
  - { fade: guided, prompt: "Watch the resistor slow the dots.", target: { build: 1, lit: 1, faults: 0 } }
  - { fade: assisted, prompt: "The metal clips show. Which LED survives?", target: { answer: 0, seed: 3, clips: 1 } }
  - { fade: autonomous, prompt: "Place the resistor so the LED survives.", target: { build: 1, lit: 1, faults: 0 } }
```

### Lesson 2.2 · Bigger resistor, dimmer LED
```yaml
module_id: "el-resistance-01"
board: "breadboard"           # mode 5: dim
target_skill: "More resistance means less current: the LED dims as the resistor grows."
stage_1_anchoring:
  visual_metaphor: "Light streams through the waist of a small part into a glowing dome. The part is
    swapped for one with a narrower waist, then a narrower one still: the stream thins, the dome dims."
  caption: "A narrower part, a thinner stream."
stage_2_exploration:
  prompt: "Swap resistors. Watch the dots and the glow."
  preset: ["USB supply", "green LED", "resistor (value from the control)"]
  interactive_controls:
    - { control_type: slider, variable_name: ohms, label: "Resistor", drawn as: a rail under the board,
        one stop per E6 value: [100, 150, 220, 330, 470, 680, 1000], color: amber,
        visual_signaling: "Value tag on the resistor, whose waist narrows; dot speed, current and glow follow" }
stage_3_prediction_loop:
  gate: pick-an-outcome
  challenge_prompt: "Swap 220 Ω for 1 kΩ. How does the LED change?"
  target: { answer: -1, fromOhms: 220, toOhms: 1000 }
  choices: { -1: "Dimmer", 0: "The same", 1: "Brighter" }
  board: "The loop before the swap beside the loop after it; the second one is dark until the check."
  misconceptions:
    bigger: "Bigger resistance narrows the path. Fewer dots, so less glow."
    same: "The resistor does more than protect: it sets the current."
  on_success: "Much more resistance, much less current: dimmer."
stage_4_formalization:
  formal_expression: "I = (V − Vf) / R"
  caption: "Current falls as R grows."
  color_mapping: ["I → dot flow (violet)", "R → resistor (amber)", "V − Vf → push left over (rose)"]
retention_hooks:
  interleaved_variation: "Swap the other way, 1 kΩ for 330 Ω."
  spaced_review_prompt: "Swap 1 kΩ for 330 Ω. How does the LED change?"
  review_target: { answer: 1, fromOhms: 1000, toOhms: 330 }
practice:
  - { fade: guided, prompt: "Watch the LED dim as the resistor grows.", target: { build: 1, ohms: 1000 } }
  - { fade: assisted, prompt: "Both currents show. Swap 470 Ω for 150 Ω?", target: { answer: 1, fromOhms: 470, toOhms: 150, amps: 1 } }
  - { fade: autonomous, prompt: "Make the LED as dim as you can.", target: { build: 1, ohms: 1000 } }
```

### Lesson 2.3 · Pick the resistor
```yaml
module_id: "el-pick-resistor-01"
board: "breadboard"           # mode 6: calc
target_skill: "Choose R = (V − Vf) / I: the leftover voltage divided by the LED's current."
stage_1_anchoring:
  visual_metaphor: "A solid bar of push lies under an empty loop. A red LED drops in and bites a piece
    off the bar's end; a resistor drops in and handles the rest. A blue LED bites deeper."
  caption: "The LED takes its bite. The resistor handles the rest."
stage_2_exploration:
  prompt: "Change the resistor and the LED colour. Watch the current."
  interactive_controls:
    - { control_type: slider, variable_name: ohms, drawn as: the rail of 2.2, color: amber,
        visual_signaling: "The current beside the wire turns green at 20 mA" }
    - { control_type: four named choices, variable_name: color, range: 0..3 (red, yellow, green, blue), color: emerald,
        visual_signaling: "A bar under the parts shares out the 5 V: the LED's bite grows, the rest shrinks" }
stage_3_prediction_loop:
  gate: pick-a-value
  challenge_prompt: "5 V, red LED, 20 mA. Which resistor?"
  target: { ohms: 150, volts: 5, color: 0, milliamps: 20 }
  choices: [150, 250, 100, 0.15]
  board: "The bar shows the LED's bite and a ? for the rest. Power fits the learner's own resistor and
    writes its current beside the goal; 0.15 Ω burns the LED."
  misconceptions:
    ignoreVf: "You used all 5 V. The LED takes its bite first; divide what is left."
    vfOnly: "That is the LED's own bite. The resistor gets the volts left over."
    milli: "1000 mA make 1 A. Divide by amps: this resistor is far too small."
  on_success: "3 V left over ÷ 0.02 A = 150 Ω. The LED glows at full."
stage_4_formalization:
  formal_expression: "R = (V − Vf) / I = (5 − 2) / 0.02 = 150 Ω"
  color_mapping: ["V → supply (rose)", "Vf → LED bite (emerald)", "I → dots (violet)", "R → resistor (amber)"]
retention_hooks:
  interleaved_variation: "Blue LED (3 V bite) on the same supply."
  spaced_review_prompt: "5 V, blue LED, 20 mA. Which resistor?"
  review_target: { ohms: 100, volts: 5, color: 3, milliamps: 20 }   # choices 100, 250, 150 (vfOnly), 0.1 (milli)
practice:
  - { fade: guided, prompt: "Watch 150 Ω bring the red LED to 20 mA.", target: { build: 1, ohms: 150, color: 0, milliamps: 20 } }
  - { fade: assisted, prompt: "Blue LED, 10 mA. The bar shows what is left.", target: { ohms: 200, volts: 5, color: 3, milliamps: 10, bar: 1 } }
  - { fade: autonomous, prompt: "Red LED, 5 V, 10 mA. Pick the resistor.", target: { ohms: 300, volts: 5, color: 0, milliamps: 10 } }
```

### Lesson 2.4 · Chains and branches
```yaml
module_id: "el-series-parallel-01"
board: "breadboard"           # mode 7: two LEDs
target_skill: "LEDs in a chain share one loop; LEDs side by side each have their own loop."
stage_1_anchoring:
  visual_metaphor: "One stream of light runs through two domes. The first lifts out: both go dark.
    Rebuilt with a branch for each, the first lifts out again and the other keeps glowing."
  caption: "One stream through both, or a branch for each."
stage_2_exploration:
  prompt: "Switch chain and branches. Pull one LED out."
  preset: ["USB supply", "two green LEDs; one 150 Ω resistor in the chain, one per branch"]
  interactive_controls:
    - { control_type: toggle, variable_name: layout, states: ["Chain", "Branches"], color: blue }
    - { control_type: toggle, variable_name: removed, label: "First LED", states: ["Seated", "Pulled out"], color: emerald }
stage_3_prediction_loop:
  gate: pick-an-outcome
  challenge_prompt: "Chained LEDs. Pull one out. The other?"
  target: { answer: 0, layout: 0 }
  choices: { 0: "Goes out", 1: "The same", 2: "Brighter" }
  misconceptions:
    ownPath: "In a chain there is one loop. Pull one LED and it opens."
    shareMore: "Nothing passes to the other LED. Look at its own loop."
    chainAll: "Branches are separate loops. The other branch keeps flowing."   # review (branches)
  on_success: "One loop through both: break it and both go dark."
stage_4_formalization:
  formal_expression: "chain: one current / branches: one each"   # both layouts drawn, each beside its word
  color_mapping: ["chain → single dot stream (violet)", "branches → split streams (violet)"]
retention_hooks:
  interleaved_variation: "Branch layout: pull one out."
  spaced_review_prompt: "Branched LEDs. Pull one out. The other?"
  review_target: { answer: 1, layout: 1 }
practice:
  - { fade: guided, prompt: "Watch both chained LEDs go dark.", target: { answer: 0, layout: 0 } }
  - { fade: assisted, prompt: "One LED is out. Keep the other one lit.", target: { build: 1, lit: 1, layout: 1, removed: 1 } }
  - { fade: autonomous, prompt: "Make just one LED glow.", target: { build: 1, lit: 1 } }
```

### Lesson 2.5 · A knob for brightness
```yaml
module_id: "el-potentiometer-01"
board: "breadboard"           # mode 8: pot
target_skill: "A potentiometer's middle leg slides along its resistance; middle leg + one end makes a dimmer."
stage_1_anchoring:
  visual_metaphor: "A pointer rides round a narrow track: the further it turns, the more track the
    stream must pass, and the dome dims."
  caption: "The pointer picks how much track the flow passes."
stage_2_exploration:
  prompt: "Turn the knob. Watch the track and the glow."
  preset: ["USB supply", "green LED", "150 Ω safety resistor", "1 kΩ knob"]
  interactive_controls:
    - { control_type: slider, variable_name: turn, range: 0..1, color: blue,
        visual_signaling: "The used part of the track glows amber; LED glow follows" }
stage_3_prediction_loop:
  gate: pick-a-board
  challenge_prompt: "Which knob dims the LED?"
  target: { answer: 0, seed: 1 }
  options: [0 working, 11 outerLegs, 12 wiperOnly, 8 bypass]
  misconceptions:
    outerLegs: "The outer legs always use the whole track. Turning changes nothing."
    wiperOnly: "Only the middle leg is wired. The loop has a gap."
    bypass: "All its legs grip one clip. Current skips the knob."
  on_success: "Middle leg and one end: the knob sets how much track is used."
stage_4_formalization:
  formal_expression: "R = turn × track"
  color_mapping: ["turn → knob (blue)", "track → the whole track (amber)"]
retention_hooks:
  spaced_review_prompt: "Which knob dims the LED?"
  review_target: { answer: 0, seed: 4, side: 1 }   # the other end of the track
practice:
  - { fade: guided, prompt: "Watch the knob dim the LED.", target: { build: 1, turn: 1 } }
  - { fade: assisted, prompt: "The metal clips show. Which knob dims the LED?", target: { answer: 0, seed: 3, clips: 1 } }
  - { fade: autonomous, prompt: "Wire the knob so it dims the LED.", target: { build: 1, legs: 0 } }
```

---

## Chapter 3 · Dev boards
**Tagline:** *A pin is a switch your code flips.*
**Board:** an ESP32 / Arduino-style dev board (`mcu`: pins `3V3`, `GND`, `D2`, `D4`, `D5`,
`A0`) sits off the breadboard with its header pins wired in. A short program (≤ 4 lines) sits
beside the board with a line pointer, like the programming course's code panel; pin states in
the simulation come from the program (`SimulateOptions.pinModes`).

### Open decision: the code language

Both are realistic for ESP32 / Arduino-style boards. The board only needs the program's effect
(`pinModes` over time), so the choice changes the code panel's text, not the simulation.

| | Arduino C++ | MicroPython |
| :-- | :-- | :-- |
| For | What most tutorials, kits and forums use; runs on every Arduino and ESP32 | Matches the Python programming course; no compile step, a learner can type it into a REPL |
| Against | `void setup()/loop()`, types and semicolons are noise the bible's word budget can't afford | Not available on classic AVR Arduinos (Uno); PWM/ADC APIs differ per port |
| PWM | `analogWrite(5, 64)` (0–255) | `PWM(Pin(5)).duty_u16(16384)` (0–65535) |
| Analog read | `analogRead(A0)` (0–1023 on AVR) | `ADC(Pin(26)).read_u16()` (0–65535) |

Recommendation: **MicroPython**, because learners arrive from the Python course and the code
stays shortest; the board shows readings scaled to the contract's 0–1023 either way, so the
content does not change. Decide before chapter 3's code panel is built.

The same example (lesson 3.2, blink) in both:

```cpp
// Arduino C++
void setup() { pinMode(2, OUTPUT); }
void loop() {
  digitalWrite(2, HIGH); delay(250);
  digitalWrite(2, LOW);  delay(250);
}
```

```python
# MicroPython
from machine import Pin
from time import sleep_ms
led = Pin(2, Pin.OUT)
while True:
    led.value(1); sleep_ms(250)
    led.value(0); sleep_ms(250)
```

### Lesson 3.1 · A pin is a switch your code flips
```yaml
module_id: "el-pin-01"
board: "breadboard"           # mode 9: pin
target_skill: "An output pin is a + or − terminal the code chooses: HIGH pushes current, LOW does not."
stage_1_anchoring:
  visual_metaphor: "A tiny hand inside a box flips a lever; each flip connects the box's spout to
    the battery top or to its bottom, and a lamp on the spout lights and darkens."
  caption: "A little hand inside the box flips the lever."
stage_2_exploration:
  prompt: "Flip the pin. Watch the LED and the code line."
  preset: ["dev board", "D2 → 220 Ω → LED → GND"]
  interactive_controls:
    - { control_type: toggle, variable_name: level, label: "Pin D2", states: ["LOW", "HIGH"], color: rose,
        visual_signaling: "The pin turns rose (HIGH) or slate (LOW); the code line updates; dots start or stop" }
stage_3_prediction_loop:
  gate: pick-a-board
  challenge_prompt: "Code sets D2 HIGH. Which board lights?"
  target: { answer: 0, seed: 1 }
  options: [0 working, 13 wrongPin, 14 noGround, 4 reversed]
  misconceptions:
    wrongPin: "The code drives D2. This LED hangs on D4, which stays LOW."
    noGround: "Both ends sit at 3.3 V. Nothing pushes. Return to GND."
    reversed: "Long leg faces GND. The door is shut."
  on_success: "D2 HIGH is a + terminal, and the loop returns to GND."
stage_4_formalization:
  formal_expression: "digitalWrite(2, HIGH)  ·  led.value(1)"
  color_mapping: ["2 / Pin(2) → D2 header pin (blue)", "HIGH / 1 → pin as + (rose)"]
retention_hooks:
  spaced_review_prompt: "Code sets D4 HIGH. Which board lights?"
  review_target: { answer: 0, seed: 4, pin: 4 }
```

### Lesson 3.2 · Blink
```yaml
module_id: "el-blink-01"
board: "breadboard"           # mode 10: blink
target_skill: "A blink is on-time plus off-time; delays are in milliseconds."
stage_1_anchoring:
  visual_metaphor: "A lighthouse lamp turns on, waits, turns off, waits, again and again, with a
    sand timer filling during each wait."
  caption: "On, wait, off, wait. Again."
stage_2_exploration:
  prompt: "Change the on and off times. Count the blinks."
  interactive_controls:
    - { control_type: slider, variable_name: onMs, range: 100..1000 step 50, color: emerald }
    - { control_type: slider, variable_name: offMs, range: 100..1000 step 50, color: slate }
  spatial_contiguity_rules: ["A timeline under the LED fills during each wait", "Each delay number sits on its code line"]
stage_3_prediction_loop:
  gate: pick-a-value
  challenge_prompt: "On 250 ms, off 250 ms. Blinks in 2 seconds?"
  target: { blinks: 4, onMs: 250, offMs: 250, seconds: 2 }
  choices: [4, 8, 0]
  misconceptions:
    onOnly: "One blink is on plus off: 500 ms. Two seconds hold four."
    milli: "delay counts milliseconds. 250 ms is a quarter second."
  on_success: "Each blink takes 500 ms. Four in two seconds."
stage_4_formalization:
  formal_expression: "blinks = time / (on + off)"
retention_hooks:
  spaced_review_prompt: "On 500 ms, off 500 ms. Blinks in 3 seconds?"
  review_target: { blinks: 3, onMs: 500, offMs: 500, seconds: 3 }   # choices 3, 6 (onOnly), 0 (milli)
```

### Lesson 3.3 · Read a button
```yaml
module_id: "el-button-read-01"
board: "breadboard"           # mode 11: button
target_skill: "With a pull-up an input reads 1 when the button is up and 0 when pressed; with nothing it floats."
stage_1_anchoring:
  visual_metaphor: "A spring holds a gate open toward a lit sign; pressing a pedal yanks the gate
    down to the floor. Without the spring, the gate flaps in the wind."
  caption: "The spring holds it up. Pressing pulls it down."
stage_2_exploration:
  prompt: "Press the button. Turn the pull-up on and off."
  preset: ["dev board", "button between D4 and GND"]
  tray: ["button"]
  interactive_controls:
    - { control_type: toggle, variable_name: pressed, states: ["Up", "Pressed"], color: blue }
    - { control_type: toggle, variable_name: pull, label: "Pull-up", states: ["Off", "On"], color: rose }
  spatial_contiguity_rules: ["The reading (0, 1 or a flicker) sits on the D4 pin"]
stage_3_prediction_loop:
  gate: pick-a-value
  challenge_prompt: "Pull-up on, button up. What does D4 read?"
  target: { reading: 1, pressed: 0, pull: 1 }
  choices: { 1: "1", 0: "0", -1: "Flickers" }
  misconceptions:
    pressedHigh: "Up means the spring holds the pin at 1. Pressing pulls it to 0."
    floating: "The pull-up is on, so the pin never floats."
  on_success: "The pull-up holds D4 at 1 until the button grounds it."
stage_4_formalization:
  formal_expression: "pinMode(4, INPUT_PULLUP) · Pin(4, Pin.IN, Pin.PULL_UP)"
retention_hooks:
  interleaved_variation: "Pressed; and in practice, pull-up off (floating)."
  spaced_review_prompt: "Pull-up on, button pressed. What does D4 read?"
  review_target: { reading: 0, pressed: 1, pull: 1 }
```

### Lesson 3.4 · Dimming by blinking fast
```yaml
module_id: "el-pwm-01"
board: "breadboard"           # mode 12: pwm
target_skill: "PWM blinks too fast to see; brightness follows the share of time the pin is on."
stage_1_anchoring:
  visual_metaphor: "A lamp blinks slowly, then faster and faster until the eye sees a steady,
    softer glow; a bar under it shows the on-share as a filled slice."
  caption: "Blink fast enough and it looks dimmer."
stage_2_exploration:
  prompt: "Change the on-share. Slow it down to see the blinks."
  interactive_controls:
    - { control_type: slider, variable_name: duty, range: 0..1 step 0.05, color: emerald }
    - { control_type: toggle, variable_name: slow, label: "Speed", states: ["Real", "Slowed down"], color: slate }
stage_3_prediction_loop:
  gate: pick-a-value
  challenge_prompt: "On a quarter of the time. How bright?"
  target: { brightness: 0.25, duty: 0.25 }
  choices: [0.25, 0.75, 1]
  misconceptions:
    offTime: "0.75 is the off-share. The LED glows for the on-share."
    peak: "Each pulse is full height, but the eye averages: a quarter."
  on_success: "On a quarter of the time: a quarter of full brightness."
stage_4_formalization:
  formal_expression: "analogWrite(5, 64) · duty_u16(16384) → 25 %"
retention_hooks:
  spaced_review_prompt: "On three quarters of the time. How bright?"
  review_target: { brightness: 0.75, duty: 0.75 }   # choices 0.75, 0.25 (offTime), 1 (peak)
```

### Lesson 3.5 · Reading a knob
```yaml
module_id: "el-analog-read-01"
board: "breadboard"           # mode 13: analog
target_skill: "An analog pin reads a voltage as a number from 0 to 1023, in proportion to the knob."
stage_1_anchoring:
  visual_metaphor: "A float rides up a tank as it fills; a ruler beside it reads the level."
  caption: "The level rises, the ruler reads it."
stage_2_exploration:
  prompt: "Turn the knob. Watch the number on A0."
  preset: ["dev board", "potentiometer ends on 3V3 and GND, middle leg on A0"]
  interactive_controls:
    - { control_type: slider, variable_name: turn, range: 0..1, color: blue }
stage_3_prediction_loop:
  gate: pick-a-value
  challenge_prompt: "Knob at halfway. What does A0 read?"
  target: { reading: 512, turn: 0.5 }
  tolerance: 2
  choices: [512, 1023, 50]
  misconceptions:
    digital: "A0 reads a level, not just on or off. Halfway reads half."
    percent: "The scale runs to 1023, not 100. Halfway is about 512."
  on_success: "Half the voltage, half the scale: about 512."
stage_4_formalization:
  formal_expression: "reading = turn × 1023"
retention_hooks:
  spaced_review_prompt: "Knob at a quarter. What does A0 read?"
  review_target: { reading: 256, turn: 0.25 }   # choices 256, 1023 (digital), 25 (percent)
```

---

## Chapter 4 · Small builds
**Tagline:** *Put it together: lights, sensors, alarms.*
Each build combines two earlier ideas. Stage 3 is a pick gate on the program's behaviour
today; once the build-gate story lands, the autonomous practice item becomes the main gate
("build it, press Power, it must work with no fault marks").

### Lesson 4.1 · Traffic light
```yaml
module_id: "el-traffic-light-01"
board: "breadboard"           # mode 14: traffic
target_skill: "A sequence is pins switched in order, each held for its delay."
stage_2_exploration:
  preset: ["dev board", "wires from D2 / D4 / D5 to three rows"]
  tray: ["led", "resistor"]
  interactive_controls:
    - { control_type: slider, variable_name: time, label: "Time", range: 0..7 s, axis: x (timeline rail), color: slate }
    - { control_type: slider, variable_name: greenSeconds, range: 1..4, color: emerald }
stage_3_prediction_loop:
  gate: pick-a-value
  challenge_prompt: "Red 3s, green 3s, yellow 1s. Which lamp at 6.5s?"
  target: { lamp: 1, time: 6.5 }        # lamp = LED_COLORS index: 0 red, 1 yellow, 2 green
  choices: { 1: "Yellow", 2: "Green", 0: "Red" }
  misconceptions:
    listOrder: "The code runs red, green, yellow, not top to bottom."
    restart: "The cycle lasts 7 s, so at 6.5 s yellow is still on."
stage_4_formalization:
  formal_expression: "red 3 s → green 3 s → yellow 1 s → repeat"
retention_hooks:
  spaced_review_prompt: "Red 3s, green 3s, yellow 1s. Which lamp at 4s?"
  review_target: { lamp: 2, time: 4 }
practice:
  - { fade: autonomous, prompt: "Build the three lamps and run the light.", target: { build: 1, lit: 1, faults: 0 } }
```

### Lesson 4.2 · Night light
```yaml
module_id: "el-night-light-01"
board: "breadboard"           # mode 15: night
target_skill: "A sensor reading compared with a threshold decides when the LED turns on."
stage_2_exploration:
  preset: ["dev board", "light sensor divider on A0 (darker → lower reading)", "LED on D2"]
  interactive_controls:
    - { control_type: slider, variable_name: light, label: "Room light", range: 0..1, color: amber }
    - { control_type: slider, variable_name: threshold, range: 0..1023 step 10, color: violet }
stage_3_prediction_loop:
  gate: pick-a-value
  challenge_prompt: "Light below 300 turns it on. Which reading lights it?"
  target: { reading: 200, threshold: 300 }
  choices: [200, 450, 300]
  misconceptions:
    inverted: "Darker reads lower. Only readings under 300 turn the LED on."
    boundary: "'Below 300' leaves out 300 itself."
stage_4_formalization:
  formal_expression: "if reading < threshold: LED on"
retention_hooks:
  spaced_review_prompt: "Light below 600 turns it on. Which reading lights it?"
  review_target: { reading: 450, threshold: 600 }   # choices 450, 800 (inverted), 600 (boundary)
```

Contract gap: there is no light sensor part. Until the shared contract adds one (proposal:
`ldr`, pins `a` `b`, `props.light` 0..1 → resistance), the board draws the preset sensor as a
potentiometer labelled with a sun icon and binds `light` to its `turn`.

### Lesson 4.3 · Button alarm
```yaml
module_id: "el-alarm-01"
board: "breadboard"           # mode 16: alarm
target_skill: "A variable can remember a press: the alarm keeps sounding after the button is released."
stage_2_exploration:
  preset: ["dev board", "button D4 → GND (pull-up)"]
  tray: ["buzzer", "wire"]
  interactive_controls:
    - { control_type: toggle, variable_name: pressed, states: ["Up", "Pressed"], color: blue }
    - { control_type: toggle, variable_name: latch, label: "Remember press", states: ["No", "Yes"], color: violet }
stage_3_prediction_loop:
  gate: pick-an-outcome
  challenge_prompt: "Press, then release. Is the alarm sounding?"
  target: { sounding: 1, latch: 1 }
  choices: { 1: "Sounding", 0: "Silent", 2: "Sounding since power-on" }
  misconceptions:
    whilePressed: "The code stored the press in armed. It stays on."
    highPressed: "Pressed reads 0 with a pull-up. Released, it reads 1: no alarm."
stage_4_formalization:
  formal_expression: "if read(D4) == 0: armed = True · buzzer = armed"
retention_hooks:
  spaced_review_prompt: "No memory. Press, then release. Is it sounding?"
  review_target: { sounding: 0, latch: 0 }
practice:
  - { fade: autonomous, prompt: "Fit the buzzer so the alarm sounds.", target: { build: 1, sounding: 1, faults: 0 } }
```

---

## Misconception names by lesson (for the `breadboard` board)

| Lesson | Gate | Names (`byKind` keys) |
| :-- | :-- | :-- |
| 1.1 `el-loop-01` | pick a board | `oneWire`, `open`, `sameEnd` |
| 1.2 `el-led-direction-01` | pick a board | `reversed`, `sameEnd` |
| 1.3 `el-strips-01` | pick a board | `row`, `gap`, `bypass` |
| 1.4 `el-switch-01` | pick an outcome | `plusOnly`, `usedUp` |
| 2.1 `el-resistor-01` | pick a board | `bare`, `parallel`, `bypass` |
| 2.2 `el-resistance-01` | pick an outcome | `bigger`, `same` |
| 2.3 `el-pick-resistor-01` | pick a value | `ignoreVf`, `vfOnly`, `milli` |
| 2.4 `el-series-parallel-01` | pick an outcome | `ownPath`, `shareMore`, `chainAll` |
| 2.5 `el-potentiometer-01` | pick a board | `outerLegs`, `wiperOnly`, `bypass` |
| 3.1 `el-pin-01` | pick a board | `wrongPin`, `noGround`, `reversed` |
| 3.2 `el-blink-01` | pick a value | `onOnly`, `milli` |
| 3.3 `el-button-read-01` | pick a value | `pressedHigh`, `floating` |
| 3.4 `el-pwm-01` | pick a value | `offTime`, `peak` |
| 3.5 `el-analog-read-01` | pick a value | `digital`, `percent` |
| 4.1 `el-traffic-light-01` | pick a value | `listOrder`, `restart` |
| 4.2 `el-night-light-01` | pick a value | `inverted`, `boundary` |
| 4.3 `el-alarm-01` | pick an outcome | `whilePressed`, `highPressed` |

## Open decisions and contract requests

1. **Code language for chapters 3–4** (Arduino C++ vs MicroPython), see chapter 3. Recommended: MicroPython.
2. **Coin-cell internal resistance.** Chapter 1 needs a supply that does not burn a bare LED.
   Proposal for the shared contract: `supply.props.ohms` (internal resistance, default 0);
   chapter 1 uses `{ volts: 3, ohms: 50 }`. Without it, chapter 1 must preset a hidden resistor.
3. **Light sensor part** for 4.2 (proposal: `ldr`), see lesson 4.2.
4. **Build-to-target gate** (framework story): the prediction state is a `Build`; `evaluate`
   runs `simulate` and checks the target's outcome keys (`lit`, `sounding`, `faults`, …).
5. **Pick-a-board choices**: `ChoiceGrid` shows A–D labels while the board draws the four
   mini boards; if the runner later supports rich option content, the mini boards move into
   the choice tiles.
