import type { LearningChapterInput, LearningModuleInput, LearningTrackInput } from "@versado/validation";

/**
 * Course (track): Programming, in Python. Spec: `curriculum_specification_programming.md` (repo root).
 * Chapter 1, Values & names: a variable is a labelled box, a value is a token that drops into it.
 * Code is never the anchor (Stage 1 shows boxes and tokens only); from Stage 2 a short program sits
 * beside the boxes and a line pointer, dragged down its rail, runs it line by line. Every prediction
 * asks what a program prints; wrong options are named misconceptions the board replays.
 *
 * Board contracts (apps/web/src/components/learning/interactives/):
 * - `name-box` — `stage2Exploration.fixed.mode`: 0 assign | 1 update | 2 copy | 3 swap.
 *   assign:  x = first · x = second · print(x)          controls second, step   kinds first, added, both
 *   update:  x = start · x = x + add (twice) · print(x)  controls add, step      kinds once, unchanged, equation
 *   copy:    a = first · b = a · a = later · print(b)    controls first, step    kinds linked, added
 *   swap:    a = a · b = b · (t = a ·) a = b · b = a|t · print(a, b)   controls spare (toggle), step
 *            kinds swapped, backwards (no spare) | lost, unchanged (with spare)
 *   `step` is the line pointer: a vertical rail beside the code, 0 = before line 1.
 *   Practice targets carry `write: 1`: the learner builds the program for a printed `goal` (assign,
 *   update, copy) by dropping values into its blanks, or puts the lines of a swap in order (swap), and
 *   the board runs it on check. kind unset: a line reads the spare box before anything is in it.
 * - `value-kinds` — print(a + b) with a and b each a number or text (aText / bText toggles).
 *   Result 0 = numbers add, 1 = text joins, 2 = error (number with text). kinds numeric, joins,
 *   error, converts, text (a printed result picked wrong). Practice `write: 1` targets carry the wanted
 *   result as `goal`; a miss there is named after the pieces the learner set: merged, joined, bounced.
 *
 * Feedback is shared by the gate, every practice item and the review, which all use other numbers: a
 * `byKind` text that more than one of them can show points at the line or the box, never at a value.
 */
export const programmingTrack: LearningTrackInput = {
  id: "programming",
  domain: "software",
  title: "Programming",
  subtitle: "Write small programs in Python by moving values and running lines.",
  description:
    "See what a program does before you write it: names are boxes, values drop into them, and a pointer runs the code line by line while you predict what it prints.",
  icon: "Code",
  colorToken: "violet",
  position: 1,
  status: "published",
};

export const valuesChapter: LearningChapterInput = {
  id: "py-values",
  trackId: "programming",
  position: 0,
  title: "Values & names",
  subtitle: "Boxes with names: values go in, values come out.",
  description: "Variables as named boxes: assigning, updating, copying and swapping values, and the kinds of value + works on.",
  status: "published",
};

const BUDGET = { maxSimultaneousVariables: 2, onScreenWordLimit: 25 } as const;

/** The line pointer: the same rail in every name-box lesson. */
const stepControl = (lines: number) =>
  ({
    controlType: "slider",
    variableName: "step",
    label: "Line",
    min: 0,
    max: lines,
    step: 1,
    initial: 0,
    colorToken: "slate",
    visualSignaling: "The pointer slides to the line; that line's effect plays on the boxes",
  }) as const;

export const valuesModules: LearningModuleInput[] = [
  {
    id: "py-variable-01",
    trackId: "programming",
    chapterId: "py-values",
    position: 0,
    title: "A name holds one value",
    interactive: "name-box",
    estimatedMinutes: 3,
    status: "published",
    spec: {
      targetSkill: "A variable is a named box holding one value; assigning again replaces it.",
      cognitiveLoadBudget: BUDGET,
      stage1Anchoring: {
        visualMetaphor:
          "A box with a tag on its lip. A token drops in; a second token drops in and knocks the first out through the floor.",
        caption: "One box, one value. A new one pushes the old out.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Box with a name", colorToken: "blue" },
          { label: "Value token", colorToken: "amber" },
        ],
      },
      stage2Exploration: {
        prompt: "Drag the value on line 2. Step the pointer down.",
        controls: [
          {
            controlType: "drag_handle",
            variableName: "second",
            label: "Line 2 value",
            min: 0,
            max: 9,
            step: 1,
            initial: 9,
            colorToken: "amber",
            visualSignaling: "The token on line 2 and the one in the box change together",
          },
          stepControl(3),
        ],
        fixed: { mode: 0, first: 4 },
        spatialContiguityRules: [
          "The name tag sits on the box's lip",
          "Each value flies from its line into the box",
          "The printed value appears in the output tray under the code",
        ],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "What does this program print?",
        userAction: "Read the three lines, pick what print(x) shows, then watch the program run",
        target: { first: 3, second: 8 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Only line 2's value reaches print. Line 1's value was replaced.",
          onSuccess: "8 replaced 3. A name holds only its latest value.",
          byKind: {
            first: "Line 2 ran too: its value landed in x and pushed line 1's out.",
            added: "A box never adds. The new value replaces the old one.",
            both: "A box holds one value. Line 1's fell out when line 2's landed.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "x = 8",
        caption: "= puts the value on the right into the box on the left.",
        colorMapping: [
          { symbol: "x", matchesVisual: "The box's name tag", colorToken: "blue" },
          { symbol: "=", matchesVisual: "The drop into the box", colorToken: "slate" },
          { symbol: "8", matchesVisual: "The value token", colorToken: "amber" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Different values in the same two assignments; only the last one counts.",
        spacedReviewPrompt: "What does this program print?",
        reviewOnSuccess: "2 replaced 9. Only the latest value stays in x.",
        reviewTarget: { first: 9, second: 2 },
        reviewVariants: [
          { prompt: "What does this program print?", target: { first: 7, second: 3 }, onSuccess: "3 replaced 7. Only the latest value stays in x." },
          { prompt: "What does this program print?", target: { first: 1, second: 6 }, onSuccess: "6 replaced 1. Only the latest value stays in x." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch: x gets 2, then 6, and prints 6.", fade: "guided", target: { write: 1, first: 2, goal: 6 } },
          {
            prompt: "Line 1 is set. Make the program print 5.",
            fade: "assisted",
            target: { write: 1, first: 7, goal: 5 },
            presetControls: ["first"],
          },
          { prompt: "Make the program print 1.", fade: "autonomous", target: { write: 1, first: 4, goal: 1 } },
        ],
      },
    },
  },
  {
    id: "py-update-01",
    trackId: "programming",
    chapterId: "py-values",
    position: 1,
    title: "Update from the old value",
    interactive: "name-box",
    estimatedMinutes: 4,
    prerequisites: ["py-variable-01"],
    status: "published",
    spec: {
      targetSkill: "x = x + 2 reads the box's current value first, then stores the new value back.",
      cognitiveLoadBudget: BUDGET,
      stage1Anchoring: {
        visualMetaphor:
          "A token lifts out of its box, small tokens join it, and the bigger token drops back into the same box.",
        caption: "Take the value out, add to it, put it back.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Box x", colorToken: "blue" },
          { label: "Amount added", colorToken: "emerald" },
        ],
      },
      stage2Exploration: {
        prompt: "Change the amount. Step through both updates.",
        controls: [
          {
            controlType: "slider",
            variableName: "add",
            label: "Amount",
            min: 1,
            max: 5,
            step: 1,
            initial: 2,
            colorToken: "emerald",
            visualSignaling: "Both '+ n' tokens in the code and the joining pieces resize",
          },
          stepControl(4),
        ],
        fixed: { mode: 1, start: 5 },
        spatialContiguityRules: [
          "The amount sits on each update line and on the piece that joins",
          "The box shows the value it holds after the pointer's line",
        ],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "What does this program print?",
        userAction: "Read the four lines, pick what print(x) shows, then watch the program run",
        target: { start: 5, add: 3 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Each update line reads the box first, adds, then stores the sum.",
          onSuccess: "5, then 8, then 11. Each line reads the box first.",
          byKind: {
            once: "Both update lines run. The second one adds to the first one's sum.",
            unchanged: "An update line is an instruction: read x, add, store the sum.",
            equation: "Python never solves for x. It reads x now and stores the sum.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "x = x + 3",
        caption: "The right side is worked out first, from the old value.",
        colorMapping: [
          { symbol: "x", matchesVisual: "The box the value is read from and stored in", colorToken: "blue" },
          { symbol: "+ 3", matchesVisual: "The piece that joins", colorToken: "emerald" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "A different start and amount: two updates in a row.",
        spacedReviewPrompt: "What does this program print?",
        reviewOnSuccess: "4, then 9, then 14. Each update starts from the box.",
        reviewTarget: { start: 4, add: 5 },
        reviewVariants: [
          { prompt: "What does this program print?", target: { start: 2, add: 3 }, onSuccess: "2, then 5, then 8. Each update starts from the box." },
          { prompt: "What does this program print?", target: { start: 6, add: 2 }, onSuccess: "6, then 8, then 10. Each update starts from the box." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch: x goes 2, 6, 10.", fade: "guided", target: { write: 1, start: 2, goal: 10 } },
          {
            prompt: "The start is set. Add the amount so x ends at 9.",
            fade: "assisted",
            target: { write: 1, start: 1, goal: 9 },
            presetControls: ["start"],
          },
          { prompt: "Make the program print 12.", fade: "autonomous", target: { write: 1, start: 6, goal: 12 } },
        ],
      },
    },
  },
  {
    id: "py-copy-01",
    trackId: "programming",
    chapterId: "py-values",
    position: 2,
    title: "Copying takes the value",
    interactive: "name-box",
    estimatedMinutes: 4,
    prerequisites: ["py-update-01"],
    status: "published",
    spec: {
      targetSkill: "b = a copies a's current value into b; changing a later leaves b alone.",
      cognitiveLoadBudget: BUDGET,
      stage1Anchoring: {
        visualMetaphor:
          "Two boxes. A twin of the first box's token flies into the second; then the first box's token is replaced while the twin stays.",
        caption: "A copy flies over. The boxes stay separate.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Box a", colorToken: "blue" },
          { label: "Box b", colorToken: "violet" },
        ],
      },
      stage2Exploration: {
        prompt: "Set a's first value. Step through and watch b.",
        controls: [
          {
            controlType: "drag_handle",
            variableName: "first",
            label: "Line 1 value",
            min: 0,
            max: 8,
            step: 1,
            initial: 4,
            colorToken: "amber",
            visualSignaling: "The value on line 1 and its token change together",
          },
          stepControl(4),
        ],
        fixed: { mode: 2, later: 9 },
        spatialContiguityRules: ["The twin flies from box a into box b on line 2"],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "What does print(b) show?",
        userAction: "Read the four lines, pick what print(b) shows, then watch the program run",
        target: { first: 4, later: 9 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Line 2 gave b its own copy. Line 3 only touches box a.",
          onSuccess: "b kept 4. Line 3 only changed box a.",
          byKind: {
            linked: "b got its copy on line 2. Line 3 changes box a only.",
            added: "Nothing adds here. b keeps the copy it was given.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "b = a",
        caption: "b gets a's value at that moment, not a link to a.",
        colorMapping: [
          { symbol: "b", matchesVisual: "The box receiving the twin", colorToken: "violet" },
          { symbol: "a", matchesVisual: "The box the twin leaves", colorToken: "blue" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Copy, then change the original: the copy stays put.",
        spacedReviewPrompt: "What does print(b) show?",
        reviewOnSuccess: "b kept 6. Changing a later never reaches b.",
        reviewTarget: { first: 6, later: 1 },
        reviewVariants: [
          { prompt: "What does print(b) show?", target: { first: 3, later: 8 }, onSuccess: "b kept 3. Changing a later never reaches b." },
          { prompt: "What does print(b) show?", target: { first: 7, later: 2 }, onSuccess: "b kept 7. Changing a later never reaches b." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch: b keeps the 4 it copied.", fade: "guided", target: { write: 1, later: 9, goal: 4 } },
          {
            prompt: "Line 3 is set. Make print(b) show 6.",
            fade: "assisted",
            target: { write: 1, later: 2, goal: 6 },
            presetControls: ["later"],
          },
          { prompt: "Make print(b) show 1.", fade: "autonomous", target: { write: 1, later: 5, goal: 1 } },
        ],
      },
    },
  },
  {
    id: "py-swap-01",
    trackId: "programming",
    chapterId: "py-values",
    position: 3,
    title: "Swapping needs a spare box",
    interactive: "name-box",
    estimatedMinutes: 4,
    prerequisites: ["py-copy-01"],
    status: "published",
    spec: {
      targetSkill: "Swapping two values needs a third box; a = b then b = a loses a's value.",
      cognitiveLoadBudget: BUDGET,
      stage1Anchoring: {
        visualMetaphor:
          "Two boxes try to trade tokens directly and one token falls out, lost. Then a spare box holds one token while they trade.",
        caption: "Trade through a spare box, or one value is lost.",
        durationSeconds: 9,
        pretrainingElements: [
          { label: "Box a", colorToken: "blue" },
          { label: "Box b", colorToken: "violet" },
          { label: "Spare box t", colorToken: "slate" },
        ],
      },
      stage2Exploration: {
        prompt: "Try it with and without the spare box.",
        controls: [
          {
            controlType: "toggle",
            variableName: "spare",
            label: "Spare box",
            min: 0,
            max: 1,
            step: 1,
            initial: 0,
            colorToken: "slate",
            visualSignaling: "The spare box appears and its line slots into the program",
            stateLabels: ["Without", "With"],
          },
          stepControl(6),
        ],
        fixed: { mode: 3, a: 2, b: 7 },
        spatialContiguityRules: ["A value that is overwritten falls out of its box on that line"],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "What does print(a, b) show?",
        userAction: "Read the lines, pick what print(a, b) shows, then watch the program run",
        target: { a: 2, b: 7, spare: 0 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Watch the outlined line: a value falls out before anyone saved it.",
          onSuccess: "Both hold 7. The 2 fell out on line 3.",
          byKind: {
            swapped: "Line 3 overwrote a's 2 before line 4 could copy it. The 2 is gone.",
            backwards: "a = b copies b's value into a: right to left.",
            lost: "The spare box parked a's value first, so nothing was lost.",
            unchanged: "Three lines ran, and each one moved a value.",
            unset: "The outlined line reads t while it is still empty. Python stops there.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "t = a\na = b\nb = t",
        caption: "Park one value first; then the trade loses nothing.",
        colorMapping: [
          { symbol: "t", matchesVisual: "The spare box", colorToken: "slate" },
          { symbol: "a", matchesVisual: "Box a", colorToken: "blue" },
          { symbol: "b", matchesVisual: "Box b", colorToken: "violet" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "With the spare box: predict the swapped pair.",
        spacedReviewPrompt: "What does print(a, b) show?",
        reviewOnSuccess: "a holds 1 and b holds 5: the spare box saved the 5.",
        reviewTarget: { a: 5, b: 1, spare: 1 },
        reviewVariants: [
          { prompt: "What does print(a, b) show?", target: { a: 2, b: 9, spare: 0 }, onSuccess: "Both hold 9: the 2 was replaced before anything saved it." },
          { prompt: "What does print(a, b) show?", target: { a: 8, b: 3, spare: 1 }, onSuccess: "a holds 3 and b holds 8: the spare box saved the 8." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch the spare box swap 4 and 9.", fade: "guided", target: { write: 1, a: 4, b: 9 } },
          { prompt: "Fill the two blank lines to swap 3 and 6.", fade: "autonomous", target: { write: 1, a: 3, b: 6 } },
        ],
      },
    },
  },
  {
    id: "py-types-01",
    trackId: "programming",
    chapterId: "py-values",
    position: 4,
    title: "Numbers add, text joins",
    interactive: "value-kinds",
    estimatedMinutes: 4,
    prerequisites: ["py-swap-01"],
    status: "published",
    spec: {
      targetSkill: "Quotes make text: + adds numbers, joins text, and refuses a number with text.",
      cognitiveLoadBudget: BUDGET,
      stage1Anchoring: {
        visualMetaphor:
          "Two round number tokens merge into one bigger token; two flat text tiles click together side by side; a token and a tile bounce apart.",
        caption: "Numbers merge. Text tiles join. Mixed pieces bounce.",
        durationSeconds: 9,
        pretrainingElements: [
          { label: "Number token", colorToken: "amber" },
          { label: "Text tile", colorToken: "violet" },
        ],
      },
      stage2Exploration: {
        prompt: "Flip each value between number and text.",
        controls: [
          {
            controlType: "toggle",
            variableName: "aText",
            label: "Left value",
            min: 0,
            max: 1,
            step: 1,
            initial: 0,
            colorToken: "slate",
            visualSignaling: "Quotes appear on the left piece and it turns into a flat tile",
            stateLabels: ["Number", "Text"],
          },
          {
            controlType: "toggle",
            variableName: "bText",
            label: "Right value",
            min: 0,
            max: 1,
            step: 1,
            initial: 0,
            colorToken: "slate",
            visualSignaling: "Quotes appear on the right piece and it turns into a flat tile",
            stateLabels: ["Number", "Text"],
          },
        ],
        fixed: { a: 3, b: 4 },
        spatialContiguityRules: ["Quotes are drawn on the piece itself when it becomes text"],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: 'What does print("5" + "2") show?',
        userAction: "Pick the printed result, then watch the two pieces meet",
        target: { a: 5, b: 2, aText: 1, bText: 1 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Look at the quotes: they decide what + does.",
          onSuccess: 'Two text tiles joined into "52".',
          byKind: {
            numeric: "Quotes make text. Text tiles join side by side; they never add.",
            error: "Two text tiles do fit together: + joins them.",
            joins: "A number and a text tile do not fit. Python stops with an error.",
            converts: "Python never turns text into a number by itself: this is an error.",
            text: "No quotes here: two numbers merge into their sum.",
            merged: "Two numbers merge into one sum. Quotes turn a value into text.",
            joined: "Two text tiles join side by side. Without quotes, a value is a number.",
            bounced: "A number and a text tile bounce apart. Both must be the same kind.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: '5 + 2 → 7\n"5" + "2" → "52"',
        caption: "The kind of value decides what + does.",
        colorMapping: [
          { symbol: "7", matchesVisual: "The merged number token", colorToken: "amber" },
          { symbol: '"52"', matchesVisual: "The joined text tiles", colorToken: "violet" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "A number with text: predict the error.",
        spacedReviewPrompt: 'What does print(5 + "2") show?',
        reviewOnSuccess: "A number and text bounce apart: Python stops with an error.",
        reviewTarget: { a: 5, b: 2, aText: 0, bText: 1 },
        reviewVariants: [
          { prompt: "What does print(\"4\" + \"3\") show?", target: { a: 4, b: 3, aText: 1, bText: 1 }, onSuccess: "Two pieces of text join end to end: 43." },
          { prompt: "What does print(6 + 3) show?", target: { a: 6, b: 3, aText: 0, bText: 0 }, onSuccess: "Two numbers add up: 9." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: 'Watch: two text tiles join into "52".', fade: "guided", target: { write: 1, a: 5, b: 2, goal: 1 } },
          {
            prompt: 'The left is text. Make it print "38".',
            fade: "assisted",
            target: { write: 1, a: 3, b: 8, goal: 1 },
            presetControls: ["aText"],
          },
          { prompt: "Make it print 10.", fade: "autonomous", target: { write: 1, a: 4, b: 6, goal: 0 } },
          { prompt: "Make Python stop with an error.", fade: "autonomous", target: { write: 1, a: 1, b: 9, goal: 2 } },
        ],
      },
    },
  },
];
