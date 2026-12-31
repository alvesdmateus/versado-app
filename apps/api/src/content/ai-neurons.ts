import type { LearningChapterInput, LearningModuleInput } from "@versado/validation";

/**
 * Artificial Intelligence, chapter 2: Neurons and layers. Spec: `curriculum_specification_artificial_intelligence.md`.
 * A neuron is a lamp fed by wires. It adds up what arrives, wakes past a point, and so draws one straight border;
 * a middle layer draws several, and stacked layers read a digit. Colours and feedback rules as in `ai.ts`.
 *
 * Board contracts (apps/web/src/components/learning/interactives/):
 * - `neuron` — `stage2Exploration.fixed.mode`: 1 add | 2 wake.
 *   add:  inputs x1..x3 (0 off, 1 on) on wires w1..w3 (below 0 holds back).      controls w1, x3
 *         kinds unweighted, signLost, offToo. `build: 1`: set w1 so that `want` arrives (kind offTarget).
 *         Keep every running total between -4 and 9. `part: 1` in a target lets an assisted item draw all steps but the last.
 *   wake: the lamp gets `x`, then `add` more, and wakes at `t`; change 1 stays off, 2 wakes, 3 stays full (4 brighter and 5 goes off are never true).   controls t, x
 *         kinds noThreshold, unbounded, overload, asleep. `build: 1`: off at `lo`, lit at `hi`. `curve: 1` lets an assisted item draw the light.
 * - `neuron-border` — `fixed.mode`: 1 one | 2 layer. A spot is a day: one input across, one up.
 *   one:  the neuron w1 · across + w2 · up > t lights exactly one of the days (ax, ay), (bx, by), (cx, cy).   controls turn, shift
 *         kinds ignoresOne, otherSide. `build: 1`: split the days of `set` (kinds otherSide, notSplit). `border: 1` lets an assisted item draw it.
 *   layer: `set` picks one of the board's day sets; the answer is how many borders it needs.   controls a, b
 *         kinds oneIsEnough, louder, tooMany, hopeless. `build: 1`: place both borders. `one: 1` lets an assisted item draw the best single one.
 * - `digit-layers` — dots, seven strokes, ten digits. `digit` with `rub` dots or the stroke `gone` rubbed out,
 *   or `noise` for one of the board's random pictures.   controls digit, rub
 *         kinds saysUnsure, needsExact, otherStrokes. `peek: 1` lets an assisted item draw the strokes of both digits.
 *
 * Honest limit: the strokes of lesson 5 are set by hand. Trained networks often find patterns nobody can name.
 */
export const neuronsChapter: LearningChapterInput = {
  id: "ai-neurons",
  trackId: "artificial-intelligence",
  position: 1,
  title: "Neurons and layers",
  subtitle: "Simple parts, stacked, recognise messy things.",
  description:
    "Wire up a single neuron, see the one straight line it can draw, then stack a few until they read a digit. The same parts read post codes, sort photos and point at a spot on a scan.",
  status: "published",
};

const TRACK = { trackId: "artificial-intelligence", chapterId: "ai-neurons", status: "published" } as const;

export const neuronsModules: LearningModuleInput[] = [
  {
    ...TRACK,
    id: "ai-inputs-01",
    position: 5,
    title: "Loud and quiet inputs",
    interactive: "neuron",
    estimatedMinutes: 3,
    spec: {
      targetSkill: "A neuron multiplies each input by its own weight, which can be negative, and adds the results up.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "Sun, then a day off, then rain light up and send a pulse down their wires to one lamp. The thick wires brighten it, and the rain's flat-ended wire dims it again.",
        caption: "Open the stand today? Sun says yes. Rain holds back.",
        durationSeconds: 9,
        pretrainingElements: [
          { label: "What goes in", colorToken: "blue" },
          { label: "Loud and quiet wires", colorToken: "violet" },
          { label: "The lamp", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Now switch the rain off and on. Its wire holds back.",
        first: { prompt: "Make the sun's wire louder. More reaches the lamp.", variableName: "w1" },
        controls: [
          { controlType: "slider", variableName: "w1", label: "Sun's wire", min: -3, max: 4, step: 1, initial: 1, colorToken: "violet", visualSignaling: "The wire grows thicker, flips to a flat end below zero, and its step beside the lamp grows with it" },
          { controlType: "toggle", variableName: "x3", label: "Rain", min: 0, max: 1, step: 1, initial: 1, colorToken: "blue", stateLabels: ["Off", "On"], visualSignaling: "The rain's disc fills or empties and its step down appears or goes" },
        ],
        fixed: { mode: 1, w1: 3, w2: 2, w3: -2, x1: 1, x2: 1, x3: 1 },
        spatialContiguityRules: ["Each wire carries its own number", "The sum is written on the lamp, and the steps beside it end at the same height"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "All three inputs are on. How much reaches the lamp?",
        userAction: "Add up what the wires carry, pick the sum, then see the steps drawn",
        target: { w1: 3, w2: 1, w3: -2, x1: 1, x2: 1, x3: 1 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Follow the steps beside the lamp: one for each lit input.",
          onSuccess: "3 and 1 push, and the rain takes 2 away: 2 arrives.",
          byKind: {
            unweighted: "You counted the lit inputs. A loud wire brings more than a quiet one.",
            signLost: "You let every wire push. The flat end holds back, so it steps down.",
            offToo: "An input that is off sends nothing, however loud its wire.",
            offTarget: "The steps end off the dotted line. Change the sun's wire by that gap.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "sum = w·x + w·x + w·x",
        caption: "Each input x is multiplied by its own weight w. A neuron adds them up.",
        colorMapping: [
          { symbol: "sum", matchesVisual: "What the lamp holds", colorToken: "ink" },
          { symbol: "w", matchesVisual: "Each wire's thickness, and its flat end when it holds back", colorToken: "violet" },
          { symbol: "x", matchesVisual: "The discs that send, 1 when on and 0 when off", colorToken: "blue" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Other wires, and an input that is off: its wire counts for nothing.",
        spacedReviewPrompt: "The day off is out. How much reaches the lamp?",
        reviewTarget: { w1: 2, w2: 3, w3: -2, x1: 1, x2: 0, x3: 1 },
        reviewOnSuccess: "2 pushes, 2 holds back, and the input that is off sends nothing.",
        reviewVariants: [
          { prompt: "All three inputs are on. How much reaches the lamp?", target: { w1: 4, w2: 1, w3: -3, x1: 1, x2: 1, x3: 1 }, onSuccess: "4 and 1 push, 3 holds back: 2 arrives." },
          { prompt: "The rain is off. How much reaches the lamp?", target: { w1: 4, w2: -1, w3: 1, x1: 1, x2: 1, x3: 0 }, onSuccess: "4 pushes and 1 holds back. The rain sends nothing: 3." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch each lit input add its step.", fade: "guided", target: { w1: 2, w2: 3, w3: -1, x1: 1, x2: 1, x3: 1 } },
          { prompt: "Two steps are drawn. Where does the last one end?", fade: "assisted", target: { w1: 3, w2: 2, w3: -4, x1: 1, x2: 1, x3: 1, part: 1 }, presetControls: ["part"] },
          { prompt: "Set the sun's wire so the steps end on the dotted line.", fade: "autonomous", target: { w2: 2, w3: -1, x1: 1, x2: 1, x3: 1, want: 5, build: 1 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-threshold-01",
    position: 6,
    title: "When a neuron wakes up",
    interactive: "neuron",
    estimatedMinutes: 4,
    prerequisites: ["ai-inputs-01"],
    spec: {
      targetSkill: "A neuron stays off until enough arrives, then turns on, and its output never leaves the range from off to full.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A post slides along the floor under a lamp. For a long way nothing happens. Then the lamp comes on within a few steps, and after that it stays just as bright.",
        caption: "More and more arrives. Off, off, then suddenly awake.",
        durationSeconds: 9,
        pretrainingElements: [
          { label: "What arrives", colorToken: "blue" },
          { label: "The lamp's light", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Now move the waking point. The whole curve goes along.",
        first: { prompt: "Send more to the lamp. Find where it wakes.", variableName: "x" },
        controls: [
          { controlType: "slider", variableName: "t", label: "Wakes at", min: 2, max: 10, step: 0.5, initial: 8, colorToken: "violet", visualSignaling: "The peg on the floor and the whole curve slide together" },
          { controlType: "drag_handle", variableName: "x", label: "Input", min: 0, max: 12, step: 0.5, initial: 2, colorToken: "blue", visualSignaling: "The post slides along the floor, its top rides the curve and the lamp above it follows" },
        ],
        fixed: { mode: 2, t: 6 },
        spatialContiguityRules: ["The lamp hangs over the post that feeds it", "The waking point is written under its own peg"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "A little more arrives. What does the lamp do?",
        userAction: "Compare where the arrow ends with the peg, pick what the lamp does, then see its curve",
        target: { x: 1, add: 3, t: 6 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "See where the arrow ends: before the peg or past it?",
          onSuccess: "The arrow ends before the peg, so the lamp stays off.",
          byKind: {
            noThreshold: "Before the peg the lamp stays off, however much the input grew.",
            unbounded: "The lamp was already full. Past the top of the curve there is no more light.",
            overload: "Too much never puts it out. Past the peg the curve stays at the top.",
            asleep: "The arrow carries it past the peg. That is where the lamp wakes.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "light = squash(x + b)",
        caption: "b is the bias: it moves the waking point. Squash keeps light between 0 and 1.",
        colorMapping: [
          { symbol: "light", matchesVisual: "The height of the curve over the post", colorToken: "ink" },
          { symbol: "x", matchesVisual: "What arrives, along the floor", colorToken: "blue" },
          { symbol: "b", matchesVisual: "The peg on the floor stands at −b", colorToken: "violet" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "The same push before the peg, across it, and where the lamp is already full.",
        spacedReviewPrompt: "A little more arrives. What does the lamp do?",
        reviewTarget: { x: 5, add: 3, t: 6 },
        reviewOnSuccess: "The arrow crosses the peg, so the lamp wakes.",
        reviewVariants: [
          { prompt: "A little more arrives. What does the lamp do?", target: { x: 8, add: 3, t: 5 }, onSuccess: "It was already full. More input adds no more light." },
          { prompt: "A little more arrives. What does the lamp do?", target: { x: 0, add: 4, t: 7 }, onSuccess: "It still ends before the peg, so it stays off." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch the arrow cross the peg.", fade: "guided", target: { x: 3, add: 4, t: 5 } },
          { prompt: "The curve is drawn. What does the lamp do?", fade: "assisted", target: { x: 8, add: 3, t: 4, curve: 1 }, presetControls: ["curve"] },
          { prompt: "Move the peg: off at the first post, lit at the second.", fade: "autonomous", target: { lo: 3, hi: 7, build: 1 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-border-01",
    position: 7,
    title: "A neuron draws a line",
    interactive: "neuron-border",
    estimatedMinutes: 4,
    prerequisites: ["ai-threshold-01"],
    spec: {
      targetSkill: "A neuron with two inputs splits the plane with one straight border, and both inputs decide where a point falls.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "Filled and hollow dots lie scattered on a field. A straight line swings in with one side hatched, until every filled dot lies on the hatched side and every hollow one off it.",
        caption: "Each dot is a day. The lamp lights for one side.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Days, right and wrong", colorToken: "emerald" },
          { label: "The border", colorToken: "violet" },
          { label: "The lit side", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Now shift it until no dot is ringed.",
        first: { prompt: "Turn the border. Filled dots belong on the lit side.", variableName: "turn" },
        controls: [
          { controlType: "slider", variableName: "turn", label: "Turn", min: 0, max: 345, step: 15, initial: 180, colorToken: "violet", visualSignaling: "The border swings with its arrow, and both wires of the neuron change with it" },
          { controlType: "slider", variableName: "shift", label: "Shift", min: -4, max: 4, step: 0.5, initial: -2, colorToken: "violet", visualSignaling: "The border slides along its arrow and the neuron's waking point changes" },
        ],
        fixed: { mode: 1, set: 0 },
        spatialContiguityRules: ["The arrow stands on the border and points to the lit side", "The neuron beside the plane shows the two wires that make this border"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Which of the three days lights this lamp?",
        userAction: "Read each day's two inputs, weigh them with the wires, pick a day, then see the border",
        target: { w1: 1, w2: -1, t: 2, ax: 6, ay: 7, bx: 5, by: 1, cx: 2, cy: 4 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Only one day lies on the hatched side. Its number passes the waking point.",
          onSuccess: "5 pushes and 1 holds back: 4 passes the waking point, 2.",
          byKind: {
            ignoresOne: "That day leads on one input alone. The lamp adds up both.",
            otherSide: "The lit side is where the arrow points. That day lies behind it.",
            notSplit: "The ringed dots are on the wrong side. Turn first, then shift.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "w₁ · x + w₂ · y > t",
        caption: "Where both sides are equal, the neuron has its border. It is always straight.",
        colorMapping: [
          { symbol: "w₁", matchesVisual: "The wire from the input across", colorToken: "violet" },
          { symbol: "x", matchesVisual: "How far across the day lies", colorToken: "blue" },
          { symbol: "w₂", matchesVisual: "The wire from the input up", colorToken: "violet" },
          { symbol: "y", matchesVisual: "How far up the day lies", colorToken: "blue" },
          { symbol: "t", matchesVisual: "The sum at which the lamp wakes", colorToken: "violet" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Two wires that push, a stronger wire, and one that holds back: the border turns each time.",
        spacedReviewPrompt: "Which of the three days lights this lamp?",
        reviewTarget: { w1: 1, w2: 1, t: 8, ax: 7, ay: 0, bx: 5, by: 4, cx: 1, cy: 6 },
        reviewOnSuccess: "Neither input leads, but together they pass the waking point.",
        reviewVariants: [
          { prompt: "Which of the three days lights this lamp?", target: { w1: 2, w2: 1, t: 10, ax: 1, ay: 7, bx: 3, by: 2, cx: 5, cy: 1 }, onSuccess: "The louder wire counts double, so this day passes." },
          { prompt: "Which of the three days lights this lamp?", target: { w1: -1, w2: 1, t: 1, ax: 6, ay: 6, bx: 7, by: 3, cx: 2, cy: 5 }, onSuccess: "Across holds back and up pushes. Only here does up win." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch the border fall between the days.", fade: "guided", target: { w1: 1, w2: 2, t: 9, ax: 6, ay: 1, bx: 3, by: 4, cx: 2, cy: 2 } },
          { prompt: "The border is drawn. Which day lights the lamp?", fade: "assisted", target: { w1: 2, w2: -1, t: 9, ax: 8, ay: 8, bx: 6, by: 1, cx: 1, cy: 0, border: 1 }, presetControls: ["border"] },
          { prompt: "Turn and shift the border until no dot is ringed.", fade: "autonomous", target: { set: 1, build: 1 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-layers-01",
    position: 8,
    title: "Two lines beat one",
    interactive: "neuron-border",
    estimatedMinutes: 4,
    prerequisites: ["ai-border-01"],
    spec: {
      targetSkill: "Patterns no single line can split need a middle layer: each neuron in it draws a line, and the next neuron combines them.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "The filled dots lie in a strip between the hollow ones. One line slides in and leaves half of them on the wrong side. A second line arrives, and only the strip between them stays hatched.",
        caption: "One line cannot fence them in. A second one helps.",
        durationSeconds: 9,
        pretrainingElements: [
          { label: "Days, right and wrong", colorToken: "emerald" },
          { label: "Two borders", colorToken: "violet" },
          { label: "The lit strip", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Now bring the second border in, until no dot is ringed.",
        first: { prompt: "Slide the first border. Some dots stay ringed.", variableName: "a" },
        controls: [
          { controlType: "slider", variableName: "a", label: "First border", min: -5, max: 5, step: 0.5, initial: -5, colorToken: "violet", visualSignaling: "One edge of the lit strip slides across the days" },
          { controlType: "slider", variableName: "b", label: "Second border", min: -5, max: 5, step: 0.5, initial: 5, colorToken: "violet", visualSignaling: "The other edge slides in, and a second neuron appears in the middle row" },
        ],
        fixed: { mode: 2, set: 2 },
        spatialContiguityRules: ["A day on the wrong side is ringed where it lies", "Each neuron in the middle row stands for one border"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Filled days should light the lamp. How many borders will do?",
        userAction: "Look for one straight cut, pick how many borders it takes, then see them drawn",
        target: { set: 4 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Try to draw one straight cut between filled and hollow days.",
          onSuccess: "The hollow days sit in the middle, so it takes a border on each side.",
          byKind: {
            oneIsEnough: "The dashed border is the best single one. It still leaves days ringed.",
            louder: "Louder wires turn or move the border. They never bend it.",
            tooMany: "Look again: one straight cut already keeps the two kinds apart.",
            hopeless: "There is a cut. Look for one side where every day is filled.",
            otherSide: "Most days are ringed. Swap the sides of your borders.",
            notSplit: "The ringed days are on the wrong side. Slide the border next to them.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "x, y → h₁, h₂ → light",
        caption: "h₁ and h₂ form a hidden layer: each draws a border, the last neuron combines them.",
        colorMapping: [
          { symbol: "x", matchesVisual: "The input across", colorToken: "blue" },
          { symbol: "y", matchesVisual: "The input up", colorToken: "blue" },
          { symbol: "h₁", matchesVisual: "The first border's neuron", colorToken: "violet" },
          { symbol: "h₂", matchesVisual: "The second border's neuron", colorToken: "violet" },
          { symbol: "light", matchesVisual: "The lamp that reads both", colorToken: "ink" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "A strip, an outside, and days that one border splits after all.",
        spacedReviewPrompt: "Filled days should light the lamp. How many borders will do?",
        reviewTarget: { set: 3 },
        reviewOnSuccess: "Hollow days lie on both sides of the strip: one border each.",
        reviewVariants: [
          { prompt: "Filled days should light the lamp. How many borders will do?", target: { set: 6 }, onSuccess: "One straight cut is enough here, so one neuron will do." },
          { prompt: "Filled days should light the lamp. How many borders will do?", target: { set: 7 }, onSuccess: "The filled days form a strip, so it takes a border on each side." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch two borders fence the filled days in.", fade: "guided", target: { set: 3 } },
          { prompt: "The best single border is dashed. How many will do?", fade: "assisted", target: { set: 5, one: 1 }, presetControls: ["one"] },
          { prompt: "Place both borders until no dot is ringed.", fade: "autonomous", target: { set: 7, build: 1 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-digits-01",
    position: 9,
    title: "From strokes to digits",
    interactive: "digit-layers",
    estimatedMinutes: 4,
    prerequisites: ["ai-layers-01"],
    spec: {
      targetSkill: "Stacked layers turn dots into strokes and strokes into a digit, and the network names one even when shown noise.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A digit made of dots lights up. Seven discs in the middle come on, one for each stroke they find. Their wires meet at one digit on the right, whose bar shoots out.",
        caption: "Dots make strokes. Strokes make a digit.",
        durationSeconds: 9,
        pretrainingElements: [
          { label: "Dots of a picture", colorToken: "blue" },
          { label: "Wires", colorToken: "violet" },
          { label: "What the network says", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Now rub out dots. When does the answer change?",
        first: { prompt: "Pick another digit. Watch which strokes light up.", variableName: "digit" },
        controls: [
          { controlType: "slider", variableName: "digit", label: "Digit", min: 0, max: 9, step: 1, initial: 4, colorToken: "blue", visualSignaling: "The dots redraw, other strokes light up and the longest bar moves to another digit" },
          { controlType: "slider", variableName: "rub", label: "Dots rubbed out", min: 0, max: 10, step: 1, initial: 0, colorToken: "blue", visualSignaling: "Dots vanish, a stroke that loses too many goes out, and the bars change length" },
        ],
        fixed: { digit: 3, rub: 0 },
        spatialContiguityRules: ["Each stroke is drawn inside its own disc", "Each bar starts at its own digit"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "These dots are random. What will the network answer?",
        userAction: "Compare the lit strokes with the digits you know, pick an answer, then see the bars",
        target: { noise: 0 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "The longest bar wins, whatever the picture is.",
          onSuccess: "It names a 7 and seems sure. Nothing tells it this is noise.",
          byKind: {
            saysUnsure: "It has no way to say so. One of the ten bars is always longest.",
            needsExact: "It needs no perfect picture. The strokes left still fit one digit best.",
            otherStrokes: "Compare the lit strokes again. The other digit shares more of them.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "answer = f₂(f₁(x))",
        caption: "f₁ and f₂ are layers. We set these strokes; trained networks often find messier ones.",
        colorMapping: [
          { symbol: "answer", matchesVisual: "The longest bar", colorToken: "ink" },
          { symbol: "f₂", matchesVisual: "The wires from strokes to digits", colorToken: "violet" },
          { symbol: "f₁", matchesVisual: "The wires from dots to strokes", colorToken: "violet" },
          { symbol: "x", matchesVisual: "The dots of the picture", colorToken: "blue" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Damaged digits and other noise: the lit strokes decide, not what was meant.",
        spacedReviewPrompt: "A stroke of this digit is gone. What will the network answer?",
        reviewTarget: { digit: 8, gone: 3 },
        reviewOnSuccess: "Without its middle stroke, an 8 has the strokes of a 0.",
        reviewVariants: [
          { prompt: "These dots are random. What will the network answer?", target: { noise: 3 }, onSuccess: "Enough strokes light up by chance to look like a 2." },
          { prompt: "A stroke of this digit is gone. What will the network answer?", target: { digit: 2, gone: 6 }, onSuccess: "The strokes that are left still fit a 2 best." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch the light pass from dots to strokes to a digit.", fade: "guided", target: { digit: 9, rub: 3 } },
          { prompt: "Two digits are drawn as strokes. Which one fits better?", fade: "assisted", target: { digit: 5, gone: 3, peek: 1 }, presetControls: ["peek"] },
          { prompt: "Random dots again. What will the network answer?", fade: "autonomous", target: { noise: 1 } },
        ],
      },
    },
  },
];
