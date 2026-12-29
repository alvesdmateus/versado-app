import type { LearningChapterInput, LearningModuleInput, LearningTrackInput } from "@versado/validation";

/**
 * Course: Electronics (draft). Spec: `curriculum_specification_electronics.md`.
 * Circuit vocabulary: `apps/web/src/lib/circuit/types.ts` / `breadboard.ts` (hole ids "a12",
 * rails "+T7"/"-B7", off-board pins "bat.+"/"mcu.D2"; parts supply/wire/resistor/led/button/
 * switch/potentiometer/buzzer/mcu; faults open/short/reversed/overcurrent/floating).
 *
 * Interactive contract: `breadboard` (draft board; one board, mode = fixed.mode).
 * The board draws a breadboard the learner zooms/pans, a parts tray (at most 2 part kinds),
 * the preset parts, and a Power button. In Stage 2 the circuit is always powered: every drag or
 * control change re-simulates within one frame (dots speed ∝ current, LED glow = brightness).
 * In Stage 3 power stays off until commitment; then the board powers the learner's choice and
 * runs violet current dots from + until they reach the fault, which gets its mark (open =
 * brackets across the gap, reversed = flipped arrow, burnt = smoke, short = zigzag, floating =
 * dashed "?"), then powers the correct build beside it. Controls also exist as in-plane handles
 * (drag a wire end, tap an LED to flip it, turn a knob); toggles/sliders are the keyboard path.
 * Where nothing flows, the dots stand still in the wires joined to +, up to the break.
 * Colours: supply +/HIGH rose, −/GND/LOW slate, wire/strip/switch blue, resistor amber,
 * LED emerald, current dots violet; fault marks use the board's fault red plus a shape.
 *
 * Gate kinds:
 * - pick a board: predictionControls `answer` → ChoiceGrid with choiceLabels A–D; the board
 *   draws one mini board per option and shuffles them by target.seed. Option values are MISS
 *   CODES; `answer` = the code of the correct board (0 = the working build).
 *   MISS CODES → byKind name: 1 open (wire end in a dead hole), 2 oneWire (no return wire),
 *   3 sameEnd (both wires on one supply terminal), 4 reversed (LED/buzzer turned round),
 *   6 row (right lettered row, wrong column), 7 gap (right column, across the centre gap),
 *   8 bypass (both legs of a part in one strip), 9 parallel (part across the LED, not in the
 *   loop), 10 bare (no resistor), 11 outerLegs (pot by its outer legs), 12 wiperOnly (pot's
 *   middle leg only), 13 wrongPin (LED on another pin than the code drives), 14 noGround (LED
 *   returns to 3V3). Code 5 is reserved.
 * - pick an outcome / pick a value: the answer key named per mode holds the quantity itself
 *   (never an option index); options are built from the mode's misses listed below.
 * - build: target { build: 1, ...outcome keys } — evaluate runs simulate on the learner's build:
 *   lit = number of lit LEDs, sounding = buzzer state, faults = number of faults (0 = none).
 * - wire it yourself: target { build: 2, lit } (modes 0 and 4; no lesson uses it yet) — the learner
 *   places the parts and Power commits them as the answer. Name what can go wrong in `byKind`:
 *   short, burnt, reversed, row, gap, open, bypass. Never for a spaced check, which has no Power.
 * Other target keys are scene context (seed, side, volts, color, …) and never graded.
 *
 * Chapter 1 (coin cell: supply { volts: 3, ohms: 50 } — internal resistance, a contract
 * request; columns 10–12, rails off). Tray parts listed per mode; everything else preset.
 * The chapter's LED is green (fixed.color = 2): emerald matches the formulas, red stays for faults.
 * Modes 0, 1 and 3 are framed close up (battery + top strips); mode 2 shows the whole board.
 * target.turned = 1 turns the battery round (+ at the bottom) in modes 0 and 1.
 * mode 0 loop: preset coin cell (bat.+/bat.-), LED a3/a4 (anode a3). Tray: wire.
 *   Controls outWire, backWire toggles (0 loose, 1 plugged in). Pick a board: options 0, 2, 1, 3.
 *   Kinds: oneWire, open, sameEnd. Practice is the bench itself (build: 1, on these controls).
 * mode 1 polarity: preset coin cell, both wires, LED a3/a4. Tray: none. Control flip (0 long leg
 *   toward +, 1 toward −). Pick a board: options 0, 4, 3. Kinds: reversed, sameEnd. The legs carry
 *   + / − tags in Stage 2 and the formula's names in Stage 4; practice turns the LED (build: 1,
 *   choices named by side) and drops the tags unless target.legs = 1.
 * mode 2 strips (8 columns): preset coin cell, wire bat.- → e6, LED anode c5 / cathode c6, + wire
 *   from bat.+ with a free end. Controls column (x rail, 1..8) and row (y rail, 0..9 = a..j) move
 *   the free end; the strip under it glows. Pick a board: options 0, 6, 7, 8. Kinds: row, gap,
 *   bypass. Practice answers with column/row: pass when the end shares the LED leg's strip
 *   (stripKey) and starts across the gap from it; target.side = 1 moves the LED below the gap
 *   (rows f–j). Row letters and column numbers are printed on the board; the clips show in
 *   Stage 1 and on every gate board after the check.
 * mode 3 switch: preset coin cell, LED, wires. Tray: switch, wire. Controls closed (0 open,
 *   1 closed), side (0 before the LED, 1 after). Pick an outcome: answer key `brightness` after
 *   the switch state (target.closed defaults to 0 = opened); options 1 "Stays
 *   lit", 0 "Goes out", 0.5 "Dims"; with closed = 1 the switch starts open and the words turn round
 *   (Lights up, Stays dark, Glows dimly). Kinds: plusOnly (0 or 1), usedUp (0.5). An open loop's
 *   dots stand still in both wires. Build: `side` is graded too; kinds unchanged (the LED is still
 *   lit), swap (dark, but the switch sits on the other side).
 *
 * Chapter 2 (5 V supply on the top rails, columns 16–20), framed close up on the top rails and rows
 * a–e. The LED stays green (fixed.color = 2), except where its colour is the lesson's variable. The
 * wire back to − shows its current in mA. An overloaded LED flares for a moment, then burns; the
 * current that burnt it is written beside it in red.
 * mode 4 protect: preset supply on rails, LED, wires. Tray: resistor, wire. Control resistor (0 left
 *   out: a plain wire takes its place, 1 in the loop; swapping it brings a new LED). Pick a board:
 *   options 0, 10, 9, 8. Kinds: bare, parallel, bypass. target.side = 1 puts the working resistor
 *   after the LED; target.clips = 1 shows the clips before Power (the assisted item's help). Build:
 *   the resistor's place is picked: 2 after the LED, 9 beside it (parallel), 8 in one column (bypass).
 * mode 5 dim: preset supply, LED, resistor. Control ohms (a rail with one stop per E6 value: 100 150
 *   220 330 470 680 1000; the resistor's waist narrows with it). Pick an outcome: answer -1 dimmer,
 *   0 same, 1 brighter for the swap target.fromOhms → target.toOhms, the loop before it beside the
 *   loop after it; target.amps = 1 writes both currents before the check (the assisted item's help).
 *   Kinds: bigger (wrong sign), same (0). Build: set the rail to target.ohms (else bigger).
 * mode 6 calc: preset supply, LED, resistor. Controls ohms (the rail of mode 5), color (LED_COLORS
 *   index 0..3, four named choices under the board). A bar under the parts shares out the supply's
 *   push: the LED's bite, and what is left over for the resistor. Pick a value: target.ohms =
 *   (volts − Vf) / (milliamps / 1000), picked as `answer` from: correct, ignoreVf = volts / I,
 *   vfOnly = Vf / I, milli = (volts − Vf) / milliamps. Before the check the bar shows the bite and a
 *   "?" for the rest (target.bar = 1 fills it in: the assisted item's help); Power fits the learner's
 *   resistor and writes its current beside the goal. Kinds: ignoreVf, vfOnly, milli.
 *   Build (guided only): the controls go to target.ohms and target.color.
 * mode 7 pair: preset supply, two LEDs; one 150 Ω resistor in the chain, one per branch. Controls
 *   layout (0 chain, 1 branches), removed (0 seated, 1 first LED pulled out). Each stream has its own
 *   current. Pick an outcome: answer key `answer` = the other LED: 0 goes out, 1 the same, 2 brighter,
 *   in target.layout. Kinds: ownPath (1 in a chain), shareMore (2), chainAll (0 in branches). Build:
 *   graded by the number of lit LEDs; ownPath when both are dark. Stage 4 draws both layouts.
 * mode 8 pot: preset supply, LED, 150 Ω safety resistor, 1 kΩ knob. Control turn (0..1; also dragged on
 *   the knob): the used stretch of the track fills with amber, its ohms beside it. Pick a board: options
 *   0, 11, 12, 8. Kinds: outerLegs, wiperOnly, bypass. After the check every knob turns once by itself and
 *   each board writes its current at both ends of the turn ("19 → 3 mA"). target.side = 1 uses the other
 *   end of the track; target.clips = 1 shows the clips. Build: target.legs = the legs to wire on, picked
 *   as 11 both ends, 0 middle and one end, 12 middle only; passes when a turn changes the current.
 *   target.turn without legs (guided only) turns the knob.
 *
 * Chapter 3 (dev board `mcu`, 3.3 V, pins 3V3 GND D2 D4 D5 A0; a ≤4-line program with a line
 * pointer beside the board drives SimulateOptions.pinModes; language is an open decision).
 * mode 9 pin: preset mcu, D2 → 220 Ω → LED → GND. Control level (0 LOW, 1 HIGH). Pick a board:
 *   options 0, 13, 14, 4; target.pin = driven pin (default 2). Kinds: wrongPin, noGround, reversed.
 * mode 10 blink: preset as mode 9. Controls onMs, offMs (100..1000). Pick a value: answer key
 *   `blinks` = floor(seconds·1000 / (onMs + offMs)); options correct, onOnly = seconds·1000 /
 *   onMs, milli = 0. Kinds: onOnly, milli.
 * mode 11 button: preset mcu, button D4 → GND. Tray: button. Controls pressed (0 up, 1 down),
 *   pull (0 off, 1 pull-up). Pick a value: answer key `reading`: 1, 0, or -1 = flickers
 *   (floating). Kinds: pressedHigh (the opposite level), floating (-1).
 * mode 12 pwm: preset as mode 9 on D5. Controls duty (0..1), slow (0 real speed, 1 slowed so the
 *   blinks show). Pick a value: answer key `brightness` = duty; options correct, offTime =
 *   1 − duty, peak = 1. Kinds: offTime, peak.
 * mode 13 analog: preset mcu, potentiometer ends 3V3/GND, middle leg A0. Control turn (0..1).
 *   Pick a value: answer key `reading` = round(turn·1023), tolerance 2; options correct,
 *   digital = 1023, percent = turn·100. Kinds: digital, percent.
 *
 * Chapter 4 (builds; Stage 3 is a pick gate today, the build item becomes the gate later).
 * mode 14 traffic: preset mcu, wires D2/D4/D5 → three rows. Tray: led, resistor. Controls time
 *   (x timeline rail, 0..7 s), greenSeconds (1..4). Sequence red 3 s, green greenSeconds, yellow
 *   1 s. Pick a value: answer key `lamp` = LED_COLORS index lit at target.time (0 red, 1 yellow,
 *   2 green). Kinds: listOrder (reads lamps top to bottom: red, yellow, green), restart.
 * mode 15 night: preset mcu, light-sensor divider on A0 (darker → lower reading; drawn as a
 *   potentiometer with a sun icon until the contract adds an `ldr` part), LED on D2. Controls
 *   light (0..1), threshold (0..1023). Pick a value: answer key `reading` that lights the LED
 *   (reading < threshold); options correct, inverted (above), boundary (= threshold).
 *   Kinds: inverted, boundary.
 * mode 16 alarm: preset mcu, button D4 → GND with pull-up. Tray: buzzer, wire. Controls pressed
 *   (0 up, 1 pressed), latch (0 no memory, 1 remembers the press). Pick an outcome: answer key
 *   `sounding` after press-then-release: 1 sounding, 0 silent, 2 sounding since power-on.
 *   Kinds: whilePressed (0 with latch), highPressed (2).
 */
export const electronicsTrack: LearningTrackInput = {
  id: "electronics",
  domain: "engineering",
  title: "Electronics",
  subtitle: "Wire real circuits on a breadboard and watch them work.",
  description:
    "Light LEDs, pick resistors and program a dev board on a simulated breadboard. Build each circuit, press Power, and see exactly where it works or fails.",
  icon: "CircuitBoard",
  colorToken: "amber",
  position: 2,
  status: "published",
};

export const loopsChapter: LearningChapterInput = {
  id: "el-loops",
  trackId: "electronics",
  position: 0,
  title: "Closed loops",
  subtitle: "Light only flows round a closed ring.",
  description: "Close a loop to light an LED, find its direction, discover the board's hidden strips and open the loop with a switch.",
  status: "published",
};

export const resistanceChapter: LearningChapterInput = {
  id: "el-resistance",
  trackId: "electronics",
  position: 1,
  title: "Resistance",
  subtitle: "A resistor is a narrow pipe that keeps the LED alive.",
  description: "Save an LED with a resistor, dim it with a bigger one, pick the right value, chain and branch LEDs, and build a knob dimmer.",
  status: "published",
};

export const devBoardsChapter: LearningChapterInput = {
  id: "el-devboards",
  trackId: "electronics",
  position: 2,
  title: "Dev boards",
  subtitle: "A pin is a switch your code flips.",
  description: "Drive an LED from a dev board pin, blink it, read a button, dim it with fast blinking and read a knob.",
  status: "draft",
};

export const buildsChapter: LearningChapterInput = {
  id: "el-builds",
  trackId: "electronics",
  position: 3,
  title: "Small builds",
  subtitle: "Put it together: lights, sensors, alarms.",
  description: "Combine what you know into a traffic light, a night light and a button alarm.",
  status: "draft",
};

const ANSWER_ONLY = "Pick before Power; Power then runs every option and stops each one's dots at its fault.";

export const loopsModules: LearningModuleInput[] = [
  {
    id: "el-loop-01",
    trackId: "electronics",
    chapterId: "el-loops",
    position: 0,
    title: "A loop lights the lamp",
    interactive: "breadboard",
    estimatedMinutes: 3,
    status: "published",
    spec: {
      targetSkill: "Current only flows round a closed loop: out of +, through the LED, back to −.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 20 },
      stage1Anchoring: {
        visualMetaphor:
          "A ring of light runs out of a battery, round a track, through a little dome that glows, and back in. A section of track lifts away: the light stops everywhere and the dome goes dark.",
        caption: "Light runs round the ring. Break it and everything stops.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Battery +", colorToken: "rose" },
          { label: "Battery −", colorToken: "slate" },
          { label: "Glowing dome", colorToken: "emerald" },
          { label: "Running light", colorToken: "violet" },
        ],
      },
      stage2Exploration: {
        prompt: "Plug in both wires. Pull one out.",
        controls: [
          {
            controlType: "toggle",
            variableName: "outWire",
            label: "Wire from +",
            min: 0,
            max: 1,
            step: 1,
            initial: 1,
            colorToken: "rose",
            stateLabels: ["Loose", "Plugged in"],
            visualSignaling: "The wire's free end seats in the LED's strip; violet dots start or stop round the loop at once.",
          },
          {
            controlType: "toggle",
            variableName: "backWire",
            label: "Wire back to −",
            min: 0,
            max: 1,
            step: 1,
            initial: 0,
            colorToken: "slate",
            stateLabels: ["Loose", "Plugged in"],
            visualSignaling: "The return end seats beside the LED's short leg; the LED glows only while both wires are in.",
          },
        ],
        fixed: { mode: 0, columns: 10, rails: 0, volts: 3, cellOhms: 50, color: 2 },
        spatialContiguityRules: [
          "Dots ride the wires themselves.",
          "A loose end shows a small gap mark at its tip.",
        ],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Which of these boards lights?",
        userAction: ANSWER_ONLY,
        target: { answer: 0, seed: 1 },
        adaptiveFeedback: {
          onCommonMisconception: "Follow the dots: they stop where the ring is broken.",
          onSuccess: "Out of +, through the dome, back to −. A closed loop.",
          byKind: {
            oneWire: "Dots leave + but have no way back. A loop needs a return wire.",
            open: "The ring has a gap. Dots stop at the loose end.",
            sameEnd: "Both wires start at +. Nothing pushes the dots round.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "+ → ▷| → − (a closed loop)",
        caption: "A circuit is a closed loop from + back to −.",
        colorMapping: [
          { symbol: "+", matchesVisual: "Battery + terminal", colorToken: "rose" },
          { symbol: "▷|", matchesVisual: "The LED", colorToken: "emerald" },
          { symbol: "→", matchesVisual: "Dots running round the loop", colorToken: "violet" },
          { symbol: "−", matchesVisual: "Battery − terminal", colorToken: "slate" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Battery turned round: + is now at the bottom.",
        spacedReviewPrompt: "Battery turned round. Which board lights?",
        reviewTarget: { answer: 0, seed: 4, turned: 1 },
        reviewOnSuccess: "That board's ring closes, so dots flow round it.",
        reviewVariants: [
          { prompt: "Which board lights?", target: { answer: 0, seed: 7 }, onSuccess: "That board's ring closes, so dots flow round it." },
          { prompt: "Battery turned round. Which board lights?", target: { answer: 0, seed: 6, turned: 1 }, onSuccess: "That board's ring closes, so dots flow round it." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch the loop close and the LED light.", fade: "guided", target: { build: 1, lit: 1, faults: 0 } },
          {
            prompt: "The + wire is in. Close the loop.",
            fade: "assisted",
            target: { build: 1, lit: 1, faults: 0 },
            presetControls: ["outWire"],
          },
          {
            prompt: "Battery turned round. Wire the loop so the LED lights.",
            fade: "autonomous",
            target: { build: 1, lit: 1, faults: 0, turned: 1 },
          },
        ],
      },
    },
  },
  {
    id: "el-led-direction-01",
    trackId: "electronics",
    chapterId: "el-loops",
    position: 1,
    title: "An LED is a one-way door",
    interactive: "breadboard",
    estimatedMinutes: 3,
    prerequisites: ["el-loop-01"],
    status: "published",
    spec: {
      targetSkill: "An LED lets current through one way only: long leg toward +, flat side toward −.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 1, onScreenWordLimit: 20 },
      stage1Anchoring: {
        visualMetaphor:
          "Water runs through a pipe with a hinged flap. Pushed one way, the flap swings open and the pipe glows; pushed the other way, the flap slams shut and nothing moves.",
        caption: "The door opens one way only.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Long leg", colorToken: "rose" },
          { label: "Flat rim", colorToken: "slate" },
        ],
      },
      stage2Exploration: {
        prompt: "Flip the LED. Watch which way lights it.",
        controls: [
          {
            controlType: "toggle",
            variableName: "flip",
            label: "Long leg",
            min: 0,
            max: 1,
            step: 1,
            initial: 1,
            colorToken: "emerald",
            stateLabels: ["Toward +", "Toward −"],
            visualSignaling: "The LED turns round in place; dots flow through it, or pile up at its shut door.",
          },
        ],
        fixed: { mode: 1, columns: 10, rails: 0, volts: 3, cellOhms: 50, color: 2 },
        spatialContiguityRules: ["Tag the long leg + and the flat rim − on the part itself."],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Which LED lights?",
        userAction: ANSWER_ONLY,
        target: { answer: 0, seed: 1 },
        adaptiveFeedback: {
          onCommonMisconception: "Dots reach the LED and stop at its closed door.",
          onSuccess: "Long leg to +, flat side to −. The door opens.",
          byKind: {
            reversed: "Long leg faces −. The door is shut; dots stop at the LED.",
            sameEnd: "Both legs reach +. Nothing pushes through the door.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "anode (+) ▷| cathode (−)",
        caption: "Current enters the anode. The bar marks the cathode.",
        colorMapping: [
          { symbol: "anode (+)", matchesVisual: "Long leg", colorToken: "rose" },
          { symbol: "▷|", matchesVisual: "The LED: the arrow points the way current flows", colorToken: "emerald" },
          { symbol: "cathode (−)", matchesVisual: "Flat rim, short leg", colorToken: "slate" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Battery turned round: + is now at the bottom.",
        spacedReviewPrompt: "Battery turned round. Which LED lights?",
        reviewTarget: { answer: 0, seed: 4, turned: 1 },
        reviewOnSuccess: "Its long leg still faces +, wherever + sits.",
        reviewVariants: [
          { prompt: "Which LED lights?", target: { answer: 0, seed: 3 }, onSuccess: "Its long leg faces +, so dots pass." },
          { prompt: "Battery turned round. Which LED lights?", target: { answer: 0, seed: 7, turned: 1 }, onSuccess: "Its long leg still faces +, wherever + sits." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch the LED flip and light.", fade: "guided", target: { build: 1, lit: 1, faults: 0 } },
          {
            prompt: "The legs are tagged. Turn the LED so it lights.",
            fade: "assisted",
            target: { build: 1, lit: 1, faults: 0, legs: 1 },
            presetControls: ["legs"],
          },
          {
            prompt: "Battery turned round. Which side does the long leg go?",
            fade: "autonomous",
            target: { build: 1, lit: 1, faults: 0, turned: 1 },
          },
        ],
      },
    },
  },
  {
    id: "el-strips-01",
    trackId: "electronics",
    chapterId: "el-loops",
    position: 2,
    title: "The board's hidden strips",
    interactive: "breadboard",
    estimatedMinutes: 4,
    prerequisites: ["el-led-direction-01"],
    status: "published",
    spec: {
      targetSkill: "Holes a–e of one column are joined underneath, f–j are another strip; the centre gap splits them.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 22 },
      stage1Anchoring: {
        visualMetaphor:
          "The board's plastic turns see-through. Under the holes, metal clips stand in upright rows of five, with a wide gap in the middle. A leg pushed into a hole grips its clip, and the clip glows.",
        caption: "Under the holes, clips join them in fives.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Metal clip", colorToken: "blue" },
          { label: "Centre gap", colorToken: "slate" },
        ],
      },
      stage2Exploration: {
        prompt: "Move the wire end. Watch which holes join.",
        controls: [
          {
            controlType: "drag_handle",
            variableName: "column",
            label: "Column",
            min: 1,
            max: 8,
            step: 1,
            initial: 2,
            colorToken: "blue",
            visualSignaling: "The wire end slides along the board on an x rail; the clip under it lights up blue.",
          },
          {
            controlType: "drag_handle",
            variableName: "row",
            label: "Row",
            min: 0,
            max: 9,
            step: 1,
            initial: 0,
            colorToken: "blue",
            visualSignaling: "Rows a–j on a y rail; crossing the centre gap switches clips. The LED lights only on its own leg's clip.",
          },
        ],
        fixed: { mode: 2, columns: 8, rails: 0, volts: 3, cellOhms: 50, color: 2 },
        spatialContiguityRules: [
          "The joined clip glows under its own holes.",
          "Row letters and column numbers sit on the board edge.",
        ],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Which of these boards lights?",
        userAction: "Pick before Power; on reveal the plastic turns see-through over every option.",
        target: { answer: 0, seed: 1 },
        adaptiveFeedback: {
          onCommonMisconception: "See-through view: the clips show which holes really join.",
          onSuccess: "Wire and leg share one clip, so the loop closes.",
          byKind: {
            row: "Holes along a lettered row are not joined. Clips run up and down.",
            gap: "The clip stops at the centre gap. The wire sits on the other clip.",
            bypass: "+ and − meet on one clip. Current takes the clip and skips the LED.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "column: a–e | gap | f–j",
        caption: "Each column has two strips of five, split by the centre gap.",
        colorMapping: [
          { symbol: "a–e", matchesVisual: "Upper clip", colorToken: "blue" },
          { symbol: "f–j", matchesVisual: "Lower clip", colorToken: "blue" },
          { symbol: "gap", matchesVisual: "Centre gap", colorToken: "slate" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "LED moved below the gap: rows f–j now carry it.",
        spacedReviewPrompt: "LED below the gap. Which board lights?",
        reviewTarget: { answer: 0, seed: 4, side: 1 },
        reviewOnSuccess: "Wire and leg share the lower clip, f to j.",
        reviewVariants: [
          { prompt: "LED above the gap. Which board lights?", target: { answer: 0, seed: 7 }, onSuccess: "Wire and leg share the upper clip, a to e." },
          { prompt: "LED below the gap. Which board lights?", target: { answer: 0, seed: 6, side: 1 }, onSuccess: "Wire and leg share the lower clip, f to j." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch the wire end find the LED's clip.", fade: "guided", target: { column: 5, row: 0 } },
          {
            prompt: "Column is set. Pick the row that lights it.",
            fade: "assisted",
            target: { column: 5, row: 3 },
            presetControls: ["column"],
          },
          { prompt: "LED below the gap. Join the wire to its clip.", fade: "autonomous", target: { column: 5, row: 7, side: 1 } },
        ],
      },
    },
  },
  {
    id: "el-switch-01",
    trackId: "electronics",
    chapterId: "el-loops",
    position: 3,
    title: "A switch opens the loop",
    interactive: "breadboard",
    estimatedMinutes: 4,
    prerequisites: ["el-strips-01"],
    status: "published",
    spec: {
      targetSkill: "A switch is a gap you can close; anywhere in the loop, opening it stops the whole loop.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 22 },
      stage1Anchoring: {
        visualMetaphor:
          "A drawbridge sits in the ring of light. It lifts and every bit of light in the ring stops at once, before and after the bridge; it drops and all of it moves again.",
        caption: "Lift the bridge and the whole ring stops.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Drawbridge switch", colorToken: "blue" },
          { label: "Ring of light", colorToken: "violet" },
        ],
      },
      stage2Exploration: {
        prompt: "Open the switch. Move it to the other side.",
        controls: [
          {
            controlType: "toggle",
            variableName: "closed",
            label: "Switch",
            min: 0,
            max: 1,
            step: 1,
            initial: 1,
            colorToken: "blue",
            stateLabels: ["Open", "Closed"],
            visualSignaling: "The lever lifts and every dot in the loop freezes at once, on both sides of the LED.",
          },
          {
            controlType: "toggle",
            variableName: "side",
            label: "Switch sits",
            min: 0,
            max: 1,
            step: 1,
            initial: 0,
            colorToken: "blue",
            stateLabels: ["Before the LED", "After the LED"],
            visualSignaling: "The switch slides to the return side of the LED; opening it still freezes every dot.",
          },
        ],
        fixed: { mode: 3, columns: 12, rails: 0, volts: 3, cellOhms: 50, color: 2 },
        spatialContiguityRules: ["The open gap is marked on the switch lever itself."],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Switch after the LED. Open it. What happens?",
        userAction: "Choose Goes out, Stays lit or Dims before the switch opens.",
        target: { brightness: 0, side: 1 },
        adaptiveFeedback: {
          onCommonMisconception: "Replay: every dot stops at once, on both sides.",
          onSuccess: "Open it anywhere and the current stops everywhere.",
          byKind: {
            plusOnly: "On either side of the LED, it controls the whole loop.",
            usedUp: "The LED uses no current up. The same dots return to −.",
            unchanged: "The bridge is down, so the loop still runs.",
            swap: "Dark, but the switch sits before the LED. Move it.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "open ─/ ─ : I = 0",
        caption: "An open switch stops the current, I, all the way round.",
        colorMapping: [
          { symbol: "─/ ─", matchesVisual: "The switch lever", colorToken: "blue" },
          { symbol: "I = 0", matchesVisual: "Frozen dots", colorToken: "violet" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Switch moved before the LED; same question.",
        spacedReviewPrompt: "Switch before the LED. Open it. What happens?",
        reviewTarget: { brightness: 0, side: 0 },
        reviewOnSuccess: "Before or after, an open switch stops the whole loop.",
        reviewVariants: [
          { prompt: "Switch before the LED. Close it. What happens?", target: { brightness: 1, side: 0, closed: 1 }, onSuccess: "Closed, the loop is whole again and the LED lights." },
          { prompt: "Switch after the LED. Open it. What happens?", target: { brightness: 0, side: 1 }, onSuccess: "After the LED too, an open switch stops the whole loop." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch the switch open and the dots freeze.", fade: "guided", target: { brightness: 0, side: 0 } },
          {
            prompt: "The switch is open. Close it. What happens?",
            fade: "assisted",
            target: { brightness: 1, side: 1, closed: 1 },
            presetControls: ["side"],
          },
          {
            prompt: "Put the switch after the LED, then turn the LED off.",
            fade: "autonomous",
            target: { build: 1, lit: 0, side: 1, faults: 0 },
          },
        ],
      },
    },
  },
];

export const resistanceModules: LearningModuleInput[] = [
  {
    id: "el-resistor-01",
    trackId: "electronics",
    chapterId: "el-resistance",
    position: 10,
    title: "A resistor saves the LED",
    interactive: "breadboard",
    estimatedMinutes: 4,
    prerequisites: ["el-switch-01"],
    status: "published",
    spec: {
      targetSkill: "On a strong supply an LED needs a resistor in its loop to limit the current.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 1, onScreenWordLimit: 22 },
      stage1Anchoring: {
        visualMetaphor:
          "Light races round a loop into a little dome; the dome flares, smokes and goes dark. A narrow part takes the place of a stretch of wire: the light slows to a stream and a new dome glows steadily.",
        caption: "Too much flow burns it out. A narrow part saves it.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Narrow part", colorToken: "amber" },
          { label: "Glowing dome", colorToken: "emerald" },
        ],
      },
      stage2Exploration: {
        prompt: "Power it with and without the resistor.",
        controls: [
          {
            controlType: "toggle",
            variableName: "resistor",
            label: "Resistor",
            min: 0,
            max: 1,
            step: 1,
            initial: 1,
            colorToken: "amber",
            stateLabels: ["Left out", "In the loop"],
            visualSignaling: "Left out, a plain wire takes its place: the dots race, the LED flares and burns. Back in, the dots slow and a new LED glows.",
          },
        ],
        fixed: { mode: 4, columns: 16, rails: 1, volts: 5, color: 2 },
        spatialContiguityRules: [
          "The current is written beside the wire back to −.",
          "The current that burnt the LED is written in red beside the LED.",
        ],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Which LED survives Power?",
        userAction: ANSWER_ONLY,
        target: { answer: 0, seed: 1 },
        adaptiveFeedback: {
          onCommonMisconception: "Follow the dots: where nothing slows them, the LED burns.",
          onSuccess: "The resistor sits in the loop and slows the current.",
          byKind: {
            bare: "No resistor: nothing slows the dots, and the LED burns.",
            parallel: "The resistor sits beside the LED, not in its loop. The LED still burns.",
            bypass: "Both resistor legs grip one clip. Current skips it and burns the LED.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "+ → ─▭─ → ▷| → −",
        caption: "The resistor goes in the LED's loop, before or after it.",
        colorMapping: [
          { symbol: "─▭─", matchesVisual: "Resistor", colorToken: "amber" },
          { symbol: "▷|", matchesVisual: "LED", colorToken: "emerald" },
          { symbol: "+", matchesVisual: "+ rail", colorToken: "rose" },
          { symbol: "→", matchesVisual: "Dots running round the loop", colorToken: "violet" },
          { symbol: "−", matchesVisual: "− rail", colorToken: "slate" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "The working board has its resistor after the LED.",
        spacedReviewPrompt: "Which LED survives Power?",
        reviewTarget: { answer: 0, seed: 4, side: 1 },
        reviewOnSuccess: "After the LED works too: it is still in the loop.",
        reviewVariants: [
          { prompt: "Which LED survives Power?", target: { answer: 0, seed: 7 }, onSuccess: "Its resistor sits in the loop and holds the current back." },
          { prompt: "Which LED survives Power?", target: { answer: 0, seed: 6, side: 1 }, onSuccess: "After the LED works too: it is still in the loop." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch the resistor slow the dots.", fade: "guided", target: { build: 1, lit: 1, faults: 0 } },
          {
            prompt: "The metal clips show. Which LED survives?",
            fade: "assisted",
            target: { answer: 0, seed: 3, clips: 1 },
            presetControls: ["clips"],
          },
          { prompt: "Place the resistor so the LED survives.", fade: "autonomous", target: { build: 1, lit: 1, faults: 0 } },
        ],
      },
    },
  },
  {
    id: "el-resistance-01",
    trackId: "electronics",
    chapterId: "el-resistance",
    position: 11,
    title: "Bigger resistor, dimmer LED",
    interactive: "breadboard",
    estimatedMinutes: 3,
    prerequisites: ["el-resistor-01"],
    status: "published",
    spec: {
      targetSkill: "More resistance means less current: the LED dims as the resistor grows.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 1, onScreenWordLimit: 22 },
      stage1Anchoring: {
        visualMetaphor:
          "Light streams through the waist of a small part into a glowing dome. The part is swapped for one with a narrower waist, then a narrower one still: the stream thins and slows, and the dome dims.",
        caption: "A narrower part, a thinner stream.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Narrow part", colorToken: "amber" },
          { label: "Stream", colorToken: "violet" },
        ],
      },
      stage2Exploration: {
        prompt: "Swap resistors. Watch the dots and the glow.",
        controls: [
          {
            controlType: "slider",
            variableName: "ohms",
            label: "Resistor",
            min: 100,
            max: 1000,
            step: 10,
            initial: 220,
            colorToken: "amber",
            visualSignaling: "One stop per standard value, 100 Ω to 1 kΩ. The resistor's waist narrows and its value changes; dot speed, current and glow follow at once.",
          },
        ],
        fixed: { mode: 5, columns: 16, rails: 1, volts: 5, color: 2 },
        spatialContiguityRules: ["The ohms sit on the resistor, the current beside the wire back to −."],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Swap 220 Ω for 1 kΩ. How does the LED change?",
        userAction: "Choose Dimmer, Same or Brighter before the swap powers.",
        target: { answer: -1, fromOhms: 220, toOhms: 1000 },
        adaptiveFeedback: {
          onCommonMisconception: "Compare the dots: fewer pass the bigger resistor.",
          onSuccess: "Much more resistance, much less current: dimmer.",
          byKind: {
            bigger: "Bigger resistance narrows the path. Fewer dots, so less glow.",
            same: "The resistor does more than protect: it sets the current.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "I = (V − Vf) / R",
        caption: "Current falls as R grows.",
        colorMapping: [
          { symbol: "I", matchesVisual: "Dot flow", colorToken: "violet" },
          { symbol: "R", matchesVisual: "Resistor", colorToken: "amber" },
          { symbol: "V − Vf", matchesVisual: "Volts left over after the LED", colorToken: "rose" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Swap the other way, 1 kΩ for 330 Ω.",
        spacedReviewPrompt: "Swap 1 kΩ for 330 Ω. How does the LED change?",
        reviewTarget: { answer: 1, fromOhms: 1000, toOhms: 330 },
        reviewOnSuccess: "Less resistance lets more dots through: brighter.",
        reviewVariants: [
          { prompt: "Swap 330 Ω for 1 kΩ. How does the LED change?", target: { answer: -1, fromOhms: 330, toOhms: 1000 }, onSuccess: "More resistance lets fewer dots through: dimmer." },
          { prompt: "Swap 470 Ω for 220 Ω. How does the LED change?", target: { answer: 1, fromOhms: 470, toOhms: 220 }, onSuccess: "Less resistance lets more dots through: brighter." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch the LED dim as the resistor grows.", fade: "guided", target: { build: 1, ohms: 1000 } },
          {
            prompt: "Both currents show. Swap 470 Ω for 150 Ω?",
            fade: "assisted",
            target: { answer: 1, fromOhms: 470, toOhms: 150, amps: 1 },
            presetControls: ["amps"],
          },
          { prompt: "Make the LED as dim as you can.", fade: "autonomous", target: { build: 1, ohms: 1000 } },
        ],
      },
    },
  },
  {
    id: "el-pick-resistor-01",
    trackId: "electronics",
    chapterId: "el-resistance",
    position: 12,
    title: "Pick the resistor",
    interactive: "breadboard",
    estimatedMinutes: 5,
    prerequisites: ["el-resistance-01"],
    status: "published",
    spec: {
      targetSkill: "Choose R = (V − Vf) / I: the leftover voltage divided by the LED's current.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A solid bar of push lies under an empty loop. A red LED drops in and bites a piece off the bar's end; a narrow part drops in and handles the rest, and the LED glows. A blue LED takes its place and bites deeper: less is left over.",
        caption: "The LED takes its bite. The resistor handles the rest.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Push", colorToken: "rose" },
          { label: "LED's bite", colorToken: "emerald" },
          { label: "Resistor", colorToken: "amber" },
        ],
      },
      stage2Exploration: {
        prompt: "Change the resistor and the LED colour. Watch the current.",
        controls: [
          {
            controlType: "slider",
            variableName: "ohms",
            label: "Resistor",
            min: 100,
            max: 1000,
            step: 10,
            initial: 330,
            colorToken: "amber",
            visualSignaling: "One stop per standard value; the current beside the wire follows, and turns green at 20 mA.",
          },
          {
            controlType: "slider",
            variableName: "color",
            label: "LED colour",
            min: 0,
            max: 3,
            step: 1,
            initial: 0,
            colorToken: "emerald",
            visualSignaling: "Red, yellow, green, blue: the LED's bite grows out of the bar under it and the resistor's share shrinks.",
          },
        ],
        fixed: { mode: 6, columns: 16, rails: 1, volts: 5 },
        spatialContiguityRules: [
          "Each part's volts are written on its own stretch of the bar under it.",
          "The current is written beside the wire back to −.",
        ],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "5 V, red LED, 20 mA. Which resistor?",
        userAction: "Pick a resistor value before Power; the board then fits it and shows the current.",
        target: { ohms: 150, volts: 5, color: 0, milliamps: 20 },
        adaptiveFeedback: {
          onCommonMisconception: "Compare your current with the goal beside the wire.",
          onSuccess: "3 V left over ÷ 0.02 A = 150 Ω. The LED glows at full.",
          byKind: {
            ignoreVf: "You used all 5 V. The LED takes its bite first; divide what is left.",
            vfOnly: "That is the LED's own bite. The resistor gets the volts left over.",
            milli: "1000 mA make 1 A. Divide by amps: this resistor is far too small.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "R = (V − Vf) / I = (5 − 2) / 0.02 = 150 Ω",
        caption: "Subtract the LED's bite, then divide by the current in amps.",
        colorMapping: [
          { symbol: "V", matchesVisual: "Supply", colorToken: "rose" },
          { symbol: "Vf", matchesVisual: "LED's bite", colorToken: "emerald" },
          { symbol: "I", matchesVisual: "Dot flow", colorToken: "violet" },
          { symbol: "R", matchesVisual: "Resistor", colorToken: "amber" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Blue LED (3 V bite) on the same supply.",
        spacedReviewPrompt: "5 V, blue LED, 20 mA. Which resistor?",
        reviewTarget: { ohms: 100, volts: 5, color: 3, milliamps: 20 },
        reviewOnSuccess: "2 V left over ÷ 0.02 A = 100 Ω.",
        reviewVariants: [
          { prompt: "5 V, red LED, 10 mA. Which resistor?", target: { ohms: 300, volts: 5, color: 0, milliamps: 10 }, onSuccess: "3 V left over ÷ 0.01 A = 300 Ω." },
          { prompt: "5 V, blue LED, 10 mA. Which resistor?", target: { ohms: 200, volts: 5, color: 3, milliamps: 10 }, onSuccess: "2 V left over ÷ 0.01 A = 200 Ω." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch 150 Ω bring the red LED to 20 mA.", fade: "guided", target: { build: 1, ohms: 150, color: 0, milliamps: 20 } },
          {
            prompt: "Blue LED, 10 mA. The bar shows what is left.",
            fade: "assisted",
            target: { ohms: 200, volts: 5, color: 3, milliamps: 10, bar: 1 },
            presetControls: ["bar"],
          },
          { prompt: "Red LED, 5 V, 10 mA. Pick the resistor.", fade: "autonomous", target: { ohms: 300, volts: 5, color: 0, milliamps: 10 } },
        ],
      },
    },
  },
  {
    id: "el-series-parallel-01",
    trackId: "electronics",
    chapterId: "el-resistance",
    position: 13,
    title: "Chains and branches",
    interactive: "breadboard",
    estimatedMinutes: 4,
    prerequisites: ["el-pick-resistor-01"],
    status: "published",
    spec: {
      targetSkill: "LEDs in a chain share one loop; LEDs side by side each have their own loop.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 22 },
      stage1Anchoring: {
        visualMetaphor:
          "One stream of light runs through two domes. The first dome lifts out: the stream stops and both are dark. Rebuilt with a branch for each dome, the first lifts out again and the other keeps glowing.",
        caption: "One stream through both, or a branch for each.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Stream", colorToken: "violet" },
          { label: "Glowing dome", colorToken: "emerald" },
        ],
      },
      stage2Exploration: {
        prompt: "Switch chain and branches. Pull one LED out.",
        controls: [
          {
            controlType: "toggle",
            variableName: "layout",
            label: "LEDs",
            min: 0,
            max: 1,
            step: 1,
            initial: 0,
            colorToken: "blue",
            stateLabels: ["Chain", "Branches"],
            visualSignaling: "The LEDs regroup; the dots run as one stream through both or split into two streams.",
          },
          {
            controlType: "toggle",
            variableName: "removed",
            label: "First LED",
            min: 0,
            max: 1,
            step: 1,
            initial: 0,
            colorToken: "emerald",
            stateLabels: ["Seated", "Pulled out"],
            visualSignaling: "The first LED lifts out; the streams that ran through it stop, and only those.",
          },
        ],
        fixed: { mode: 7, columns: 16, rails: 1, volts: 5, color: 2 },
        spatialContiguityRules: ["Each stream's current is written beside its own wire back to −."],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Chained LEDs. Pull one out. The other?",
        userAction: "Choose Goes out, The same or Brighter before the LED lifts out.",
        target: { answer: 0, layout: 0 },
        adaptiveFeedback: {
          onCommonMisconception: "Follow each stream: which ones still run all the way round?",
          onSuccess: "One loop through both: break it and both go dark.",
          byKind: {
            ownPath: "In a chain there is one loop. Pull one LED and it opens.",
            shareMore: "Nothing passes to the other LED. Look at its own loop.",
            chainAll: "Branches are separate loops. The other branch keeps flowing.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "chain: one current\nbranches: one each",
        caption: "A chain shares one current. Each branch has its own.",
        colorMapping: [
          { symbol: "chain", matchesVisual: "Single dot stream", colorToken: "violet" },
          { symbol: "branches", matchesVisual: "Split dot streams", colorToken: "violet" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Branch layout: pull one out.",
        spacedReviewPrompt: "Branched LEDs. Pull one out. The other?",
        reviewTarget: { answer: 1, layout: 1 },
        reviewOnSuccess: "Its own branch is still closed, so it stays the same.",
        reviewVariants: [
          { prompt: "LEDs in one chain. Pull one out. The other?", target: { answer: 0, layout: 0 }, onSuccess: "One chain is one path: a gap anywhere stops both." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch both chained LEDs go dark.", fade: "guided", target: { answer: 0, layout: 0 } },
          {
            prompt: "One LED is out. Keep the other one lit.",
            fade: "assisted",
            target: { build: 1, lit: 1, layout: 1, removed: 1 },
            presetControls: ["removed"],
          },
          { prompt: "Make just one LED glow.", fade: "autonomous", target: { build: 1, lit: 1 } },
        ],
      },
    },
  },
  {
    id: "el-potentiometer-01",
    trackId: "electronics",
    chapterId: "el-resistance",
    position: 14,
    title: "A knob for brightness",
    interactive: "breadboard",
    estimatedMinutes: 4,
    prerequisites: ["el-series-parallel-01"],
    status: "published",
    spec: {
      targetSkill: "A potentiometer's middle leg slides along its resistance; middle leg plus one end makes a dimmer.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 1, onScreenWordLimit: 22 },
      stage1Anchoring: {
        visualMetaphor:
          "A pointer rides round a narrow track. The further it turns, the more track the stream of light must pass: the stream thins and the dome dims. It turns back and the dome brightens.",
        caption: "The pointer picks how much track the flow passes.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Pointer", colorToken: "blue" },
          { label: "Track", colorToken: "amber" },
        ],
      },
      stage2Exploration: {
        prompt: "Turn the knob. Watch the track and the glow.",
        controls: [
          {
            controlType: "slider",
            variableName: "turn",
            label: "Knob",
            min: 0,
            max: 1,
            step: 0.05,
            initial: 0.5,
            colorToken: "blue",
            visualSignaling: "The part of the track in use glows amber on the knob; the LED's glow and the dot speed follow.",
          },
        ],
        fixed: { mode: 8, columns: 16, rails: 1, volts: 5, color: 2, safetyOhms: 150, potOhms: 1000 },
        spatialContiguityRules: ["The ohms in use are written beside the knob's track.", "The current is written beside the wire back to −."],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Which knob dims the LED?",
        userAction: ANSWER_ONLY,
        target: { answer: 0, seed: 1 },
        adaptiveFeedback: {
          onCommonMisconception: "Watch every knob turn: only one changes the current.",
          onSuccess: "Middle leg and one end: the knob sets how much track is used.",
          byKind: {
            outerLegs: "The outer legs always use the whole track. Turning changes nothing.",
            wiperOnly: "Only the middle leg is wired. The loop has a gap.",
            bypass: "All its legs grip one clip. Current skips the knob.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "R = turn × track",
        caption: "The middle leg picks how much of the track is in the loop.",
        colorMapping: [
          { symbol: "turn", matchesVisual: "Knob position", colorToken: "blue" },
          { symbol: "track", matchesVisual: "The whole track, end to end", colorToken: "amber" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "The working knob uses the other end of the track.",
        spacedReviewPrompt: "Which knob dims the LED?",
        reviewTarget: { answer: 0, seed: 4, side: 1 },
        reviewOnSuccess: "Middle leg and either end make a dimmer.",
        reviewVariants: [
          { prompt: "Which knob dims the LED?", target: { answer: 0, seed: 7 }, onSuccess: "Middle leg and either end make a dimmer." },
          { prompt: "Which knob dims the LED?", target: { answer: 0, seed: 6, side: 1 }, onSuccess: "Middle leg and either end make a dimmer." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch the knob dim the LED.", fade: "guided", target: { build: 1, turn: 1 } },
          {
            prompt: "The metal clips show. Which knob dims the LED?",
            fade: "assisted",
            target: { answer: 0, seed: 3, clips: 1 },
            presetControls: ["clips"],
          },
          { prompt: "Wire the knob so it dims the LED.", fade: "autonomous", target: { build: 1, legs: 0 } },
        ],
      },
    },
  },
];

export const devBoardsModules: LearningModuleInput[] = [
  {
    id: "el-pin-01",
    trackId: "electronics",
    chapterId: "el-devboards",
    position: 20,
    title: "A pin is a switch your code flips",
    interactive: "breadboard",
    estimatedMinutes: 4,
    prerequisites: ["el-potentiometer-01"],
    status: "draft",
    spec: {
      targetSkill: "An output pin is a + or − terminal the code chooses: HIGH pushes current, LOW does not.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 1, onScreenWordLimit: 22 },
      stage1Anchoring: {
        visualMetaphor:
          "A tiny hand inside a box flips a lever; each flip connects the box's spout to the battery's top or its bottom, and a lamp on the spout lights and darkens.",
        caption: "A little hand inside the box flips the lever.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Lever up", colorToken: "rose" },
          { label: "Lever down", colorToken: "slate" },
          { label: "Lamp", colorToken: "emerald" },
        ],
      },
      stage2Exploration: {
        prompt: "Flip the pin. Watch the LED and the code line.",
        controls: [
          {
            controlType: "toggle",
            variableName: "level",
            label: "Pin D2",
            min: 0,
            max: 1,
            step: 1,
            initial: 1,
            colorToken: "rose",
            stateLabels: ["LOW", "HIGH"],
            visualSignaling: "The pin turns rose (HIGH) or slate (LOW), its code line updates, and the dots start or stop.",
          },
        ],
        fixed: { mode: 9, columns: 16, rails: 1, volts: 3.3, color: 0, pin: 2 },
        spatialContiguityRules: ["The pin's level sits on the header pin and on its code line."],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Code sets D2 HIGH. Which board lights?",
        userAction: ANSWER_ONLY,
        target: { answer: 0, seed: 1 },
        adaptiveFeedback: {
          onCommonMisconception: "Follow the dots from the HIGH pin to where they stop.",
          onSuccess: "D2 HIGH is a + terminal, and the loop returns to GND.",
          byKind: {
            wrongPin: "The code drives D2. This LED hangs on D4, which stays LOW.",
            noGround: "Both ends sit at 3.3 V. Nothing pushes. Return to GND.",
            reversed: "Long leg faces GND. The door is shut.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "digitalWrite(2, HIGH) · led.value(1)",
        caption: "Writing HIGH makes the pin a + terminal; LOW makes it ground.",
        colorMapping: [
          { symbol: "2", matchesVisual: "D2 header pin", colorToken: "blue" },
          { symbol: "HIGH", matchesVisual: "Pin as +", colorToken: "rose" },
          { symbol: "led", matchesVisual: "The LED on D2", colorToken: "emerald" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "The code drives D4 instead.",
        spacedReviewPrompt: "Code sets D4 HIGH. Which board lights?",
        reviewTarget: { answer: 0, seed: 4, pin: 4 },
        reviewOnSuccess: "The LED hangs on D4 and returns to GND.",
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch HIGH light the LED and LOW darken it.", fade: "guided", target: { level: 1 } },
          {
            prompt: "D2 is set HIGH. Which board lights?",
            fade: "assisted",
            target: { answer: 0, seed: 3, level: 1 },
            presetControls: ["level"],
          },
          { prompt: "Wire the LED so D2 HIGH lights it.", fade: "autonomous", target: { build: 1, lit: 1, faults: 0 } },
        ],
      },
    },
  },
  {
    id: "el-blink-01",
    trackId: "electronics",
    chapterId: "el-devboards",
    position: 21,
    title: "Blink",
    interactive: "breadboard",
    estimatedMinutes: 4,
    prerequisites: ["el-pin-01"],
    status: "draft",
    spec: {
      targetSkill: "A blink is on-time plus off-time; delays count milliseconds.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A lighthouse lamp turns on, waits, turns off, waits, again and again, with a sand timer filling during each wait.",
        caption: "On, wait, off, wait. Again.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Lamp on", colorToken: "emerald" },
          { label: "Lamp off", colorToken: "slate" },
        ],
      },
      stage2Exploration: {
        prompt: "Change the on and off times. Count the blinks.",
        controls: [
          {
            controlType: "slider",
            variableName: "onMs",
            label: "On time (ms)",
            min: 100,
            max: 1000,
            step: 50,
            initial: 500,
            colorToken: "emerald",
            visualSignaling: "The on stretch of the timeline under the LED grows; the delay number on its code line changes.",
          },
          {
            controlType: "slider",
            variableName: "offMs",
            label: "Off time (ms)",
            min: 100,
            max: 1000,
            step: 50,
            initial: 500,
            colorToken: "slate",
            visualSignaling: "The off stretch of the timeline grows; the blink counter under the LED ticks slower.",
          },
        ],
        fixed: { mode: 10, columns: 16, rails: 1, volts: 3.3, color: 0, pin: 2 },
        spatialContiguityRules: [
          "A timeline under the LED fills during each wait.",
          "Each delay number sits on its own code line.",
        ],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "On 250 ms, off 250 ms. Blinks in 2 seconds?",
        userAction: "Pick a blink count before the program runs for two seconds.",
        target: { blinks: 4, onMs: 250, offMs: 250, seconds: 2 },
        adaptiveFeedback: {
          onCommonMisconception: "Count along the timeline: each blink is on plus off.",
          onSuccess: "Each blink takes 500 ms. Four in two seconds.",
          byKind: {
            onOnly: "One blink is on plus off: 500 ms. Two seconds hold four.",
            milli: "The delay counts milliseconds. 250 ms is a quarter second.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "blinks = time / (on + off)",
        caption: "One blink lasts the on-time plus the off-time.",
        colorMapping: [
          { symbol: "on", matchesVisual: "Lit stretch of the timeline", colorToken: "emerald" },
          { symbol: "off", matchesVisual: "Dark stretch of the timeline", colorToken: "slate" },
          { symbol: "time", matchesVisual: "Whole timeline", colorToken: "blue" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Slower blink over a longer run.",
        spacedReviewPrompt: "On 500 ms, off 500 ms. Blinks in 3 seconds?",
        reviewTarget: { blinks: 3, onMs: 500, offMs: 500, seconds: 3 },
        reviewOnSuccess: "Each blink takes a full second. Three in three seconds.",
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch a 1-second blink: on 500, off 500.", fade: "guided", target: { onMs: 500, offMs: 500 } },
          {
            prompt: "On is 200 ms. Set off so it blinks twice a second.",
            fade: "assisted",
            target: { onMs: 200, offMs: 300 },
            presetControls: ["onMs"],
          },
          { prompt: "Blink once every 800 ms, lit half the time.", fade: "autonomous", target: { onMs: 400, offMs: 400 } },
        ],
      },
    },
  },
  {
    id: "el-button-read-01",
    trackId: "electronics",
    chapterId: "el-devboards",
    position: 22,
    title: "Read a button",
    interactive: "breadboard",
    estimatedMinutes: 5,
    prerequisites: ["el-blink-01"],
    status: "draft",
    spec: {
      targetSkill: "With a pull-up an input reads 1 when the button is up and 0 when pressed; with nothing it floats.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 22 },
      stage1Anchoring: {
        visualMetaphor:
          "A spring holds a gate up toward a lit sign; pressing a pedal yanks the gate down to the floor. Without the spring, the gate flaps in the wind.",
        caption: "The spring holds it up. Pressing pulls it down.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Spring", colorToken: "rose" },
          { label: "Pedal", colorToken: "blue" },
          { label: "Floor", colorToken: "slate" },
        ],
      },
      stage2Exploration: {
        prompt: "Press the button. Turn the pull-up on and off.",
        controls: [
          {
            controlType: "toggle",
            variableName: "pressed",
            label: "Button",
            min: 0,
            max: 1,
            step: 1,
            initial: 0,
            colorToken: "blue",
            stateLabels: ["Up", "Pressed"],
            visualSignaling: "The cap goes down and joins D4 to GND; the reading on the pin drops to 0.",
          },
          {
            controlType: "toggle",
            variableName: "pull",
            label: "Pull-up",
            min: 0,
            max: 1,
            step: 1,
            initial: 1,
            colorToken: "rose",
            stateLabels: ["Off", "On"],
            visualSignaling: "A small spring appears from D4 to 3.3 V; without it an unpressed pin's reading flickers.",
          },
        ],
        fixed: { mode: 11, columns: 16, rails: 1, volts: 3.3, pin: 4 },
        spatialContiguityRules: ["The reading (0, 1 or a flicker) sits on the D4 pin."],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Pull-up on, button up. What does D4 read?",
        userAction: "Choose 1, 0 or Flickers before the program reads the pin.",
        target: { reading: 1, pressed: 0, pull: 1 },
        adaptiveFeedback: {
          onCommonMisconception: "Watch the spring: it holds the pin until the button grounds it.",
          onSuccess: "The pull-up holds D4 at 1 until the button grounds it.",
          byKind: {
            pressedHigh: "Up means the spring holds the pin at 1. Pressing pulls it to 0.",
            floating: "The pull-up is on, so the pin never floats.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "pinMode(4, INPUT_PULLUP) · Pin(4, Pin.IN, Pin.PULL_UP)",
        caption: "A pull-up holds the pin at 1; the pressed button pulls it to 0.",
        colorMapping: [
          { symbol: "PULLUP", matchesVisual: "Spring to 3.3 V", colorToken: "rose" },
          { symbol: "4", matchesVisual: "D4 pin", colorToken: "blue" },
          { symbol: "GND", matchesVisual: "Button's other leg", colorToken: "slate" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Pressed; in practice, pull-up off (floating).",
        spacedReviewPrompt: "Pull-up on, button pressed. What does D4 read?",
        reviewTarget: { reading: 0, pressed: 1, pull: 1 },
        reviewOnSuccess: "Pressed joins D4 to GND: it reads 0.",
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch the reading as the button goes down.", fade: "guided", target: { reading: 0, pressed: 1, pull: 1 } },
          {
            prompt: "Pull-up is off, button up. What does D4 read?",
            fade: "assisted",
            target: { reading: -1, pressed: 0, pull: 0 },
            presetControls: ["pull"],
          },
          { prompt: "Make D4 read a steady 1.", fade: "autonomous", target: { pressed: 0, pull: 1 } },
        ],
      },
    },
  },
  {
    id: "el-pwm-01",
    trackId: "electronics",
    chapterId: "el-devboards",
    position: 23,
    title: "Dimming by blinking fast",
    interactive: "breadboard",
    estimatedMinutes: 4,
    prerequisites: ["el-button-read-01"],
    status: "draft",
    spec: {
      targetSkill: "PWM blinks too fast to see; brightness follows the share of time the pin is on.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 22 },
      stage1Anchoring: {
        visualMetaphor:
          "A lamp blinks slowly, then faster and faster until the eye sees a steady, softer glow; a bar under it fills a slice for the time it is on.",
        caption: "Blink fast enough and it looks dimmer.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "On slice", colorToken: "emerald" },
          { label: "Off slice", colorToken: "slate" },
        ],
      },
      stage2Exploration: {
        prompt: "Change the on-share. Slow it down to see the blinks.",
        controls: [
          {
            controlType: "slider",
            variableName: "duty",
            label: "On-share",
            min: 0,
            max: 1,
            step: 0.05,
            initial: 0.5,
            colorToken: "emerald",
            visualSignaling: "The on slice of the bar under the LED grows and the LED's steady glow follows it.",
          },
          {
            controlType: "toggle",
            variableName: "slow",
            label: "Speed",
            min: 0,
            max: 1,
            step: 1,
            initial: 0,
            colorToken: "slate",
            stateLabels: ["Real", "Slowed down"],
            visualSignaling: "Slowed down, the steady glow splits into visible full-height blinks.",
          },
        ],
        fixed: { mode: 12, columns: 16, rails: 1, volts: 3.3, color: 0, pin: 5 },
        spatialContiguityRules: ["The on-share bar sits right under the LED."],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "On a quarter of the time. How bright?",
        userAction: "Pick a brightness before the program runs.",
        target: { brightness: 0.25, duty: 0.25 },
        adaptiveFeedback: {
          onCommonMisconception: "Slow it down: count how long the LED is on.",
          onSuccess: "On a quarter of the time: a quarter of full brightness.",
          byKind: {
            offTime: "Three quarters is the off-share. The LED glows for the on-share.",
            peak: "Each pulse is full height, but the eye averages: a quarter.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "analogWrite(5, 64) · duty_u16(16384) → 25 % on",
        caption: "The number sets the on-share: 64 of 255 is a quarter.",
        colorMapping: [
          { symbol: "64", matchesVisual: "On slice", colorToken: "emerald" },
          { symbol: "5", matchesVisual: "D5 pin", colorToken: "blue" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Three quarters on.",
        spacedReviewPrompt: "On three quarters of the time. How bright?",
        reviewTarget: { brightness: 0.75, duty: 0.75 },
        reviewOnSuccess: "On three quarters of the time: three quarters bright.",
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch the blinks speed up into a soft glow.", fade: "guided", target: { duty: 0.5 } },
          {
            prompt: "On-share is set. How bright is it?",
            fade: "assisted",
            target: { brightness: 0.1, duty: 0.1 },
            presetControls: ["duty"],
          },
          { prompt: "Set the LED to 60 percent brightness.", fade: "autonomous", target: { duty: 0.6 } },
        ],
      },
    },
  },
  {
    id: "el-analog-read-01",
    trackId: "electronics",
    chapterId: "el-devboards",
    position: 24,
    title: "Reading a knob",
    interactive: "breadboard",
    estimatedMinutes: 4,
    prerequisites: ["el-pwm-01"],
    status: "draft",
    spec: {
      targetSkill: "An analog pin reads a voltage as a number from 0 to 1023, in proportion to the knob.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 1, onScreenWordLimit: 20 },
      stage1Anchoring: {
        visualMetaphor: "A float rides up a tank as it fills; a ruler beside it reads the level as the water rises and falls.",
        caption: "The level rises, the ruler reads it.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Float", colorToken: "blue" },
          { label: "Ruler", colorToken: "violet" },
        ],
      },
      stage2Exploration: {
        prompt: "Turn the knob. Watch the number on A0.",
        controls: [
          {
            controlType: "slider",
            variableName: "turn",
            label: "Knob",
            min: 0,
            max: 1,
            step: 0.05,
            initial: 0.2,
            colorToken: "blue",
            visualSignaling: "The knob's middle leg slides; a level bar on A0 rises and its reading updates at once.",
          },
        ],
        fixed: { mode: 13, columns: 16, rails: 1, volts: 3.3 },
        spatialContiguityRules: ["The reading sits on the A0 pin, the voltage on the middle leg."],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Knob at halfway. What does A0 read?",
        userAction: "Pick a reading before the program reads A0.",
        target: { reading: 512, turn: 0.5 },
        tolerance: 2,
        adaptiveFeedback: {
          onCommonMisconception: "Compare the level bar with the full 0 to 1023 scale.",
          onSuccess: "Half the voltage, half the scale: about 512.",
          byKind: {
            digital: "A0 reads a level, not just on or off. Halfway reads half.",
            percent: "The scale runs to 1023, not 100. Halfway is about 512.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "reading = turn × 1023",
        caption: "The reading scales the pin's voltage onto 0 to 1023.",
        colorMapping: [
          { symbol: "turn", matchesVisual: "Knob position", colorToken: "blue" },
          { symbol: "reading", matchesVisual: "Level bar on A0", colorToken: "violet" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Knob at a quarter.",
        spacedReviewPrompt: "Knob at a quarter. What does A0 read?",
        reviewTarget: { reading: 256, turn: 0.25 },
        reviewOnSuccess: "A quarter of the scale: about 256.",
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch the reading climb as the knob turns.", fade: "guided", target: { turn: 1 } },
          {
            prompt: "Knob at three quarters. What does A0 read?",
            fade: "assisted",
            target: { reading: 767, turn: 0.75 },
            presetControls: ["turn"],
          },
          { prompt: "Turn the knob until A0 reads about 205.", fade: "autonomous", target: { turn: 0.2 } },
        ],
      },
    },
  },
];

export const buildsModules: LearningModuleInput[] = [
  {
    id: "el-traffic-light-01",
    trackId: "electronics",
    chapterId: "el-builds",
    position: 30,
    title: "Traffic light",
    interactive: "breadboard",
    estimatedMinutes: 6,
    prerequisites: ["el-analog-read-01"],
    status: "draft",
    spec: {
      targetSkill: "A sequence is pins switched in order, each held for its delay.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "Three lamps on a pole take turns: one glows, waits, hands over to the next, and the round starts again.",
        caption: "Three lamps take turns, round and round.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Lamps", colorToken: "emerald" },
          { label: "Waiting time", colorToken: "slate" },
        ],
      },
      stage2Exploration: {
        prompt: "Scrub through time. Change how long green stays on.",
        controls: [
          {
            controlType: "slider",
            variableName: "time",
            label: "Time (s)",
            min: 0,
            max: 7,
            step: 0.5,
            initial: 0,
            colorToken: "slate",
            visualSignaling: "A playhead slides along the timeline rail; the lamp lit at that moment glows and its code line is pointed at.",
          },
          {
            controlType: "slider",
            variableName: "greenSeconds",
            label: "Green (s)",
            min: 1,
            max: 4,
            step: 1,
            initial: 3,
            colorToken: "emerald",
            visualSignaling: "Green's block on the timeline stretches and the yellow block slides along after it.",
          },
        ],
        fixed: { mode: 14, columns: 24, rails: 1, volts: 3.3, redSeconds: 3, yellowSeconds: 1 },
        spatialContiguityRules: ["Each lamp's block on the timeline sits in that lamp's colour."],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Red 3s, green 3s, yellow 1s. Which lamp at 6.5s?",
        userAction: "Pick a lamp before the playhead runs to 6.5 s.",
        target: { lamp: 1, time: 6.5 },
        adaptiveFeedback: {
          onCommonMisconception: "Follow the playhead along the code's order, block by block.",
          onSuccess: "Red to 3 s, green to 6 s, yellow until 7 s.",
          byKind: {
            listOrder: "The code runs red, green, yellow, not top to bottom.",
            restart: "The round lasts 7 s, so at 6.5 s yellow is still on.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "red 3 s → green 3 s → yellow 1 s → repeat",
        caption: "Each lamp's pin goes HIGH for its time, then the next one's.",
        colorMapping: [
          { symbol: "3 s", matchesVisual: "Lamp blocks on the timeline", colorToken: "slate" },
          { symbol: "green", matchesVisual: "Green lamp", colorToken: "emerald" },
          { symbol: "repeat", matchesVisual: "Playhead wrapping round", colorToken: "blue" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Ask at another moment of the round.",
        spacedReviewPrompt: "Red 3s, green 3s, yellow 1s. Which lamp at 4s?",
        reviewTarget: { lamp: 2, time: 4 },
        reviewOnSuccess: "Between 3 s and 6 s green is on.",
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch one full round of the light.", fade: "guided", target: { time: 7 } },
          {
            prompt: "Green is 2 s. Which lamp at 5.5 s?",
            fade: "assisted",
            target: { lamp: 1, time: 5.5, greenSeconds: 2 },
            presetControls: ["greenSeconds"],
          },
          { prompt: "Build the three lamps and run the light.", fade: "autonomous", target: { build: 1, lit: 1, faults: 0 } },
        ],
      },
    },
  },
  {
    id: "el-night-light-01",
    trackId: "electronics",
    chapterId: "el-builds",
    position: 31,
    title: "Night light",
    interactive: "breadboard",
    estimatedMinutes: 6,
    prerequisites: ["el-traffic-light-01"],
    status: "draft",
    spec: {
      targetSkill: "A sensor reading compared with a threshold decides when the LED turns on.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "The sun sets over a little house; as the sky darkens past a line on a gauge, a lamp in the window switches on.",
        caption: "When the sky drops past the line, the lamp turns on.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Sky light", colorToken: "amber" },
          { label: "Line on the gauge", colorToken: "violet" },
          { label: "Window lamp", colorToken: "emerald" },
        ],
      },
      stage2Exploration: {
        prompt: "Dim the room. Move the line. Watch the LED.",
        controls: [
          {
            controlType: "slider",
            variableName: "light",
            label: "Room light",
            min: 0,
            max: 1,
            step: 0.05,
            initial: 0.6,
            colorToken: "amber",
            visualSignaling: "The room darkens around the sensor; the reading on A0 falls with it.",
          },
          {
            controlType: "slider",
            variableName: "threshold",
            label: "Turn-on line",
            min: 0,
            max: 1023,
            step: 10,
            initial: 300,
            colorToken: "violet",
            visualSignaling: "A line on the A0 gauge moves; the LED switches the moment the reading crosses below it.",
          },
        ],
        fixed: { mode: 15, columns: 24, rails: 1, volts: 3.3, color: 1 },
        spatialContiguityRules: ["The reading and the turn-on line share one gauge on A0."],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Below 300 turns it on. Which reading lights it?",
        userAction: "Pick a reading before the room light changes.",
        target: { reading: 200, threshold: 300 },
        adaptiveFeedback: {
          onCommonMisconception: "Compare each reading with the line on the gauge.",
          onSuccess: "200 sits below the line, so the LED turns on.",
          byKind: {
            inverted: "Darker reads lower. Only readings under 300 turn the LED on.",
            boundary: "Below 300 leaves out 300 itself.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "if reading < threshold: LED on",
        caption: "The code compares the reading with the line, every moment.",
        colorMapping: [
          { symbol: "reading", matchesVisual: "Gauge needle on A0", colorToken: "amber" },
          { symbol: "threshold", matchesVisual: "Turn-on line", colorToken: "violet" },
          { symbol: "LED on", matchesVisual: "Window lamp", colorToken: "emerald" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "A higher turn-on line.",
        spacedReviewPrompt: "Below 600 turns it on. Which reading lights it?",
        reviewTarget: { reading: 450, threshold: 600 },
        reviewOnSuccess: "450 sits below 600, so the LED turns on.",
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch the room darken until the LED switches on.", fade: "guided", target: { light: 0.2 } },
          {
            prompt: "The line is at 500. Which reading lights it?",
            fade: "assisted",
            target: { reading: 400, threshold: 500 },
            presetControls: ["threshold"],
          },
          { prompt: "Set the line so the LED turns on below 700.", fade: "autonomous", target: { threshold: 700 } },
        ],
      },
    },
  },
  {
    id: "el-alarm-01",
    trackId: "electronics",
    chapterId: "el-builds",
    position: 32,
    title: "Button alarm",
    interactive: "breadboard",
    estimatedMinutes: 6,
    prerequisites: ["el-night-light-01"],
    status: "draft",
    spec: {
      targetSkill: "A variable can remember a press: the alarm keeps sounding after the button is released.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A doorbell rings only while pressed. Next to it, a mousetrap-style latch snaps shut on one press, and its bell keeps ringing after the finger lifts.",
        caption: "One rings while held. One remembers the press.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Press", colorToken: "blue" },
          { label: "Latch", colorToken: "violet" },
          { label: "Bell", colorToken: "emerald" },
        ],
      },
      stage2Exploration: {
        prompt: "Press and release. Turn the memory on and off.",
        controls: [
          {
            controlType: "toggle",
            variableName: "pressed",
            label: "Button",
            min: 0,
            max: 1,
            step: 1,
            initial: 0,
            colorToken: "blue",
            stateLabels: ["Up", "Pressed"],
            visualSignaling: "D4 reads 0 while pressed; the code line that checks it lights up and the buzzer answers.",
          },
          {
            controlType: "toggle",
            variableName: "latch",
            label: "Remember press",
            min: 0,
            max: 1,
            step: 1,
            initial: 1,
            colorToken: "violet",
            stateLabels: ["No", "Yes"],
            visualSignaling: "A box named armed appears beside the code; once set by a press, it stays set and the buzzer keeps sounding.",
          },
        ],
        fixed: { mode: 16, columns: 20, rails: 1, volts: 3.3, pin: 4, buzzerPin: 5 },
        spatialContiguityRules: ["The armed box sits next to its code line."],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Press, then release. Is the alarm sounding?",
        userAction: "Choose Sounding, Silent or Sounding since power-on before the press plays.",
        target: { sounding: 1, latch: 1 },
        adaptiveFeedback: {
          onCommonMisconception: "Replay the press and watch the armed box.",
          onSuccess: "The press set armed, and armed keeps the buzzer on.",
          byKind: {
            whilePressed: "The code stored the press in armed. It stays on.",
            highPressed: "With a pull-up, released reads 1: no alarm until pressed.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "if read(D4) == 0: armed = True · buzzer = armed",
        caption: "The variable remembers the press after the button lets go.",
        colorMapping: [
          { symbol: "read(D4) == 0", matchesVisual: "Pressed button", colorToken: "blue" },
          { symbol: "armed", matchesVisual: "Latch box", colorToken: "violet" },
          { symbol: "buzzer", matchesVisual: "Buzzer", colorToken: "emerald" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "No memory: the buzzer follows the button.",
        spacedReviewPrompt: "No memory. Press, then release. Is it sounding?",
        reviewTarget: { sounding: 0, latch: 0 },
        reviewOnSuccess: "Without armed, the buzzer stops when the button lifts.",
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch one press arm the alarm.", fade: "guided", target: { sounding: 1, latch: 1 } },
          {
            prompt: "Memory is off. Press, then release. Sounding?",
            fade: "assisted",
            target: { sounding: 0, latch: 0 },
            presetControls: ["latch"],
          },
          { prompt: "Fit the buzzer so the alarm sounds.", fade: "autonomous", target: { build: 1, sounding: 1, faults: 0 } },
        ],
      },
    },
  },
];
