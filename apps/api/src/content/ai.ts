import type { LearningChapterInput, LearningModuleInput, LearningTrackInput } from "@versado/validation";

/**
 * Course (track): Artificial Intelligence. Spec: `curriculum_specification_artificial_intelligence.md` (repo root).
 * Chapter 2 is in `ai-neurons.ts`, chapter 3 in `ai-training.ts`, chapter 4 in `ai-attention.ts`. Chapter 1, Learning from examples: a rule with one knob is fitted to past days of a lemonade stand (hours of
 * sun in, cups sold out). Nothing here needs the Mathematics course, and no formal name comes before Stage 4.
 *
 * One colour vocabulary for the whole course: what goes in is blue, the true answer emerald, what the machine
 * may change violet, what the machine says ink, and a miss dashed ink.
 *
 * Board contracts (apps/web/src/components/learning/interactives/):
 * - `rule-fit` — `stage2Exploration.fixed.mode`: 1 guess | 2 miss | 3 bend.
 *   guess: past days at x1..x3 on the rule `truth` · x; the new day is `ask`.   controls w, x
 *          kinds nearest, oneMore, sameJump. `build: 1`: turn the rule through the days (kind tilt).
 *   miss:  days at 2, 4 and 6 with true answers y1..y3, and a rule of tilt `w`.  control w
 *          kinds cancelled, lengths, sumSquared. `build: 1`: turn to the fewest tiles (kind notLowest).
 *   bend:  `set` picks one of the board's six example sets.                      controls bend, fresh
 *          kinds memorised, tooStiff. The answer is the bend the days really follow.
 * - `downhill` — `fixed.mode`: 1 feel | 2 rate. A valley with its bottom at `low`, `width` times the squared
 *   distance high, on a floor of `base`; the ball starts at `at`.
 *   feel:  answers side (-1 left, 1 right) and size (1 short, 2 long: long from a steepness of 1.2).  control w
 *          kinds uphill, tooBold, tooShy. `build: 1`: put the ball where the ground is level (kind notLevel).
 *   rate:  six steps of size `rate`; end 1 hardly moved, 2 bottom, 3 climbed out.  controls rate, steps
 *          kinds biggerFaster, alwaysSettles, crossing. `build: 1`: choose a rate that settles.
 *
 * Feedback is shared by the gate, every practice item and the review, which use other numbers: a `byKind` text
 * points at what the board shows, never at a value.
 */
export const aiTrack: LearningTrackInput = {
  id: "artificial-intelligence",
  domain: "software",
  title: "Artificial Intelligence",
  subtitle: "See how machines learn, from one rule to a language model.",
  description:
    "Turn the knobs yourself: fit a rule to examples, roll it downhill to fewer misses, and see what a machine really learns and when to doubt it.",
  icon: "BrainCircuit",
  colorToken: "emerald",
  position: 3,
  status: "published",
};

export const learningChapter: LearningChapterInput = {
  id: "ai-learning",
  trackId: "artificial-intelligence",
  position: 0,
  title: "Learning from examples",
  subtitle: "A machine learns by missing a little less each time.",
  description:
    "Fit a rule to past days, measure its misses, step downhill to a better one, and test it on days it never saw. The same steps are behind price estimates, delivery times and spam filters.",
  status: "published",
};

const TRACK = { trackId: "artificial-intelligence", chapterId: "ai-learning", status: "published" } as const;
const TILT = { controlType: "slider", variableName: "w", label: "Tilt", colorToken: "violet" } as const;

export const learningModules: LearningModuleInput[] = [
  {
    ...TRACK,
    id: "ai-rule-01",
    position: 0,
    title: "A rule from examples",
    interactive: "rule-fit",
    estimatedMinutes: 3,
    spec: {
      targetSkill: "A machine that learns finds a rule that runs through past examples, and uses it to guess a case it never saw.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "Dots land one by one on a field. A straight rod swings up until it runs through all of them, and then a new post rises to meet it.",
        caption: "One rule runs through the past. It also reaches a new day.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Past days", colorToken: "emerald" },
          { label: "The rule", colorToken: "ink" },
          { label: "A new day", colorToken: "blue" },
        ],
      },
      stage2Exploration: {
        prompt: "Slide the new day. The rule guesses its cups.",
        first: { prompt: "More sun, more cups. Tilt the rule through the dots.", variableName: "w" },
        controls: [
          { ...TILT, min: 0.5, max: 3, step: 0.5, initial: 0.5, visualSignaling: "The rule swings around its corner and the gap from each dot shrinks or grows with it" },
          {
            controlType: "drag_handle",
            variableName: "x",
            label: "Sun",
            min: 0,
            max: 6,
            step: 1,
            initial: 5,
            colorToken: "blue",
            visualSignaling: "The post slides along the floor and ends where it meets the rule, with the guess beside it",
          },
        ],
        fixed: { mode: 1, truth: 2, x1: 1, x2: 2, x3: 4 },
        spatialContiguityRules: ["The climb for one step stands on the first step itself", "The guess is written where the post meets the rule"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "The next day has 5 hours of sun. How many cups?",
        userAction: "Read the rule from the dots alone, pick the new day's cups, then see the rule drawn",
        target: { truth: 2, x1: 1, x2: 2, x3: 4, ask: 5 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "The dashed gap runs from your guess to the rule the dots follow.",
          onSuccess: "Every hour of sun brought 2 cups, so 5 hours bring 10.",
          byKind: {
            nearest: "You repeated the closest day. The rule keeps climbing past it.",
            oneMore: "You added one cup per hour. Compare how much the dots climb per hour.",
            sameJump: "You repeated the last jump. Check how many hours that jump covered.",
            tilt: "Some dots are still off the rule. Follow the dashed gaps.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "guess = w · x",
        caption: "w is a weight: the number the machine changes to learn.",
        colorMapping: [
          { symbol: "guess", matchesVisual: "Where the post meets the rule", colorToken: "ink" },
          { symbol: "w", matchesVisual: "The rule's climb for one step", colorToken: "violet" },
          { symbol: "x", matchesVisual: "The new day's place on the floor", colorToken: "blue" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Other days and a steeper rule; the shortcuts that skip the rule give other wrong answers.",
        spacedReviewPrompt: "The next day has 4 hours of sun. How many cups?",
        reviewTarget: { truth: 2, x1: 1, x2: 3, ask: 4 },
        reviewOnSuccess: "Two cups an hour, for 4 hours: 8 cups.",
        reviewVariants: [
          { prompt: "The next day has 6 hours of sun. How many cups?", target: { truth: 2, x1: 2, x2: 5, ask: 6 }, onSuccess: "Two cups an hour, for 6 hours: 12 cups." },
          { prompt: "The next day has 4 hours of sun. How many cups?", target: { truth: 3, x1: 1, x2: 2, ask: 4 }, onSuccess: "Three cups an hour, for 4 hours: 12 cups." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch the rule find the dots, then the new day.", fade: "guided", target: { truth: 2, x1: 3, x2: 5, ask: 6 } },
          { prompt: "The rule is set. How many cups in 4 hours?", fade: "assisted", target: { truth: 3, x1: 1, x2: 3, ask: 4 }, presetControls: ["w"] },
          { prompt: "Tilt the rule until it runs through every dot.", fade: "autonomous", target: { truth: 2.5, x1: 1, x2: 2, x3: 4, build: 1 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-misses-01",
    position: 1,
    title: "Count the misses",
    interactive: "rule-fit",
    estimatedMinutes: 4,
    prerequisites: ["ai-rule-01"],
    spec: {
      targetSkill: "A rule is scored by its misses squared and added up, so misses on both sides count and big ones count most.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 1, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A rod hangs below three dots. Each gap grows a square tile patch. As the rod swings closer, the patches shrink and the bar beside them drops.",
        caption: "No rule hits every dot. Smaller squares, better rule.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Past days", colorToken: "emerald" },
          { label: "The rule and its misses", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Tilt the rule. Make the bar as short as you can.",
        controls: [{ ...TILT, min: 0.6, max: 1.4, step: 0.05, initial: 0.7, visualSignaling: "Each square grows or shrinks with its gap, and the bar beside the board follows their total" }],
        fixed: { mode: 2, y1: 4, y2: 3, y3: 6 },
        spatialContiguityRules: ["Each square sits on its own gap with its tiles counted in it", "The total stands on top of the bar"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Each gap becomes a square. How many tiles in all?",
        userAction: "Read the three gaps, pick the tiles their squares hold together, then see them grow",
        target: { w: 1, y1: 4, y2: 3, y3: 5 },
        tolerance: 0.1,
        adaptiveFeedback: {
          onCommonMisconception: "The dashed mark on the bar is your total. The squares show the real one.",
          onSuccess: "4 and 1 and 1 make 6 tiles. The largest gap counts most.",
          byKind: {
            cancelled: "Too high and too low do not cancel out. Each gap fills its own square.",
            lengths: "You added the gaps themselves. Each one becomes a whole square of tiles.",
            sumSquared: "You added first and squared after. Square each gap on its own.",
            notLowest: "Another tilt fills fewer tiles. The dashed mark shows how few.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "cost = (true − guess)² + …",
        caption: "The cost adds one square per example. Learning means making it smaller.",
        colorMapping: [
          { symbol: "cost", matchesVisual: "The bar beside the board", colorToken: "ink" },
          { symbol: "true", matchesVisual: "The dot of a past day", colorToken: "emerald" },
          { symbol: "guess", matchesVisual: "The rule under or over that dot", colorToken: "ink" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Other gaps, one of them negative; and a rule to turn until its squares are smallest.",
        spacedReviewPrompt: "Each gap becomes a square. How many tiles in all?",
        reviewTarget: { w: 1, y1: 1, y2: 6, y3: 6 },
        reviewOnSuccess: "1 and 4 make 5 tiles: each gap squared on its own, then added.",
        reviewVariants: [
          { prompt: "Each gap becomes a square. How many tiles in all?", target: { w: 1, y1: 4, y2: 6, y3: 5 }, onSuccess: "4 and 4 and 1 make 9 tiles: gaps on both sides count." },
          { prompt: "Each gap becomes a square. How many tiles in all?", target: { w: 0.5, y1: 3, y2: 1, y3: 2 }, onSuccess: "4 and 1 and 1 make 6 tiles: the largest gap counts most." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch each gap fill its square, then add them.", fade: "guided", target: { w: 1, y1: 3, y2: 2, y3: 6 } },
          { prompt: "The rule is set. How many tiles do its misses fill?", fade: "assisted", target: { w: 1, y1: 4, y2: 2, y3: 8 }, presetControls: ["w"] },
          { prompt: "Tilt the rule until its misses fill the fewest tiles.", fade: "autonomous", target: { y1: 4, y2: 5, y3: 7, build: 1 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-downhill-01",
    position: 2,
    title: "Feel for downhill",
    interactive: "downhill",
    estimatedMinutes: 4,
    prerequisites: ["ai-misses-01"],
    spec: {
      targetSkill: "The ground under the current setting tells a machine which way to turn its knob, and how far, without seeing the whole valley.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 1, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A ball stands on a slope in thick fog and sees only the ground beneath it. It steps downhill again and again, in shorter steps, until the ground is level.",
        caption: "Fog all around. The ground underfoot is enough.",
        durationSeconds: 9,
        pretrainingElements: [
          { label: "The ball", colorToken: "violet" },
          { label: "Ground underfoot", colorToken: "emerald" },
        ],
      },
      stage2Exploration: {
        prompt: "Move the ball. Watch the rule above and the step below.",
        controls: [
          {
            controlType: "drag_handle",
            variableName: "w",
            label: "Tilt",
            min: 0,
            max: 8,
            step: 0.25,
            initial: 1,
            colorToken: "violet",
            visualSignaling: "The ball rides the valley, the small rule tilts with it, and the step arrow turns and shrinks with the ground",
          },
        ],
        fixed: { mode: 1, low: 4 },
        spatialContiguityRules: ["The rule for the current tilt hangs in the valley above the ball", "The step arrow starts under the ball"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Which step does the ground ask for?",
        userAction: "Read the piece of ground in the fog, pick a side and a length, then see the valley",
        target: { low: 5.5, at: 1 },
        tolerance: 0.25,
        adaptiveFeedback: {
          onCommonMisconception: "The solid arrow is the step the ground asks for; the dashed one is yours.",
          onSuccess: "Steep ground: a long step, and downhill is to the right.",
          byKind: {
            uphill: "Your step climbs, and the misses with it. Step to the lower side.",
            tooBold: "Right way, too far. The ground is almost level, so the bottom is near.",
            tooShy: "Right way, too timid. The ground is steep, so take a long step.",
            notLevel: "The ground still leans there. The dashed arrow points to the level spot.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "step = −slope",
        caption: "The slope is the gradient. Stepping against it, again and again, is gradient descent.",
        colorMapping: [
          { symbol: "step", matchesVisual: "The arrow under the ball", colorToken: "blue" },
          { symbol: "slope", matchesVisual: "The ground under the ball", colorToken: "emerald" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "The ball stands on the other side, or on gentle ground far from the bottom.",
        spacedReviewPrompt: "Which step does the ground ask for?",
        reviewTarget: { low: 2, at: 6.5 },
        reviewOnSuccess: "Steep ground that rises to the right: a long step to the left.",
        reviewVariants: [
          { prompt: "Which step does the ground ask for?", target: { low: 5, at: 4 }, onSuccess: "Nearly level ground that falls to the right: a short step right." },
          { prompt: "Which step does the ground ask for?", target: { low: 5.5, at: 2 }, onSuccess: "Steep ground that falls to the right: a long step right." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch the ground choose the step, then the fog lift.", fade: "guided", target: { low: 3, at: 4 } },
          { prompt: "Downhill is left. How far does the ground ask for?", fade: "assisted", target: { low: 2, at: 7, width: 0.06, side: -1 }, presetControls: ["side"] },
          { prompt: "Feel your way through the fog to the level spot.", fade: "autonomous", target: { low: 5.5, build: 1 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-step-size-01",
    position: 3,
    title: "How big a step?",
    interactive: "downhill",
    estimatedMinutes: 4,
    prerequisites: ["ai-downhill-01"],
    spec: {
      targetSkill: "The size of each step decides whether learning creeps, settles or climbs out of the valley.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "The same slope three times. One ball shuffles and hardly moves, one lands at the bottom, and one leaps across and up the other side, higher each time.",
        caption: "Too timid, just right, too bold.",
        durationSeconds: 10,
        pretrainingElements: [
          { label: "The ball", colorToken: "violet" },
          { label: "Its steps", colorToken: "blue" },
        ],
      },
      stage2Exploration: {
        prompt: "Now change both. When does the ball climb out?",
        first: { prompt: "Take six steps. Does the ball reach the bottom?", variableName: "steps" },
        controls: [
          { controlType: "slider", variableName: "rate", label: "Step size", min: 0.2, max: 4.6, step: 0.2, initial: 0.4, colorToken: "blue", visualSignaling: "Every step stretches or shrinks at once, so the whole walk changes shape" },
          { controlType: "slider", variableName: "steps", label: "Steps taken", min: 1, max: 6, step: 1, initial: 1, colorToken: "violet", visualSignaling: "The ball moves on by one step and leaves a mark where it stood" },
        ],
        fixed: { mode: 2, low: 4, at: 1 },
        spatialContiguityRules: ["Each step is drawn on the valley from the place it left to the place it reached"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "This is the first step. Where is the ball after six?",
        userAction: "Judge the first step against the valley's bottom, pick where the walk ends, then watch it",
        target: { low: 4, at: 1, rate: 4.6 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "The dashed ring is your spot. The walk shows where the ball really stands.",
          onSuccess: "It landed higher than it started, so every step climbs further out.",
          byKind: {
            biggerFaster: "That step landed higher than it began. The next ones climb further still.",
            alwaysSettles: "Steps this small barely move. Six of them leave most of the way.",
            crossing: "Crossing the bottom is fine when the ball lands lower than before.",
            tooShy: "Each step covers much of the way that is left. Six are enough.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "new w = w − rate · slope",
        caption: "The rate is the learning rate. Every weight in a network is updated this way.",
        colorMapping: [
          { symbol: "w", matchesVisual: "The ball's place, before and after", colorToken: "violet" },
          { symbol: "rate", matchesVisual: "How far a step goes", colorToken: "blue" },
          { symbol: "slope", matchesVisual: "The ground under the ball", colorToken: "emerald" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "A step that crosses the bottom but lands lower, a creeping one, and one that climbs out.",
        spacedReviewPrompt: "This is the first step. Where is the ball after six?",
        reviewTarget: { low: 5, at: 1, rate: 3 },
        reviewOnSuccess: "It crosses the bottom, but lands lower every time: it settles.",
        reviewVariants: [
          { prompt: "This is the first step. Where is the ball after six?", target: { low: 5.5, at: 1.5, rate: 0.2 }, onSuccess: "Tiny steps: after six the ball is still far up." },
          { prompt: "This is the first step. Where is the ball after six?", target: { low: 4, at: 1.5, rate: 4.6 }, onSuccess: "The first step landed higher, so the walk climbs out." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch six steps that cover most of the way each.", fade: "guided", target: { low: 5, at: 1, rate: 1.2 } },
          { prompt: "The step size is set. Where do six steps end?", fade: "assisted", target: { low: 5, at: 1, rate: 0.2 }, presetControls: ["rate"] },
          { prompt: "Set a step size that reaches the bottom in six steps.", fade: "autonomous", target: { low: 4, at: 1, build: 1 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-memorise-01",
    position: 4,
    title: "Learn, don't memorise",
    interactive: "rule-fit",
    estimatedMinutes: 4,
    prerequisites: ["ai-misses-01"],
    spec: {
      targetSkill: "A rule that hits every known example can fail on new ones, so a machine is tested on examples it never saw.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A calm rod passes close to every dot. Then it writhes until it touches all of them, and new dots land far away from it.",
        caption: "It touches every dot. Then new days arrive.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Days it has seen", colorToken: "emerald" },
          { label: "New days", colorToken: "blue" },
          { label: "The rule", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Now show the new days. Which bend misses them least?",
        first: { prompt: "Let the rule bend more. Watch its bar shrink.", variableName: "bend" },
        controls: [
          { controlType: "slider", variableName: "bend", label: "Bends", min: 0, max: 4, step: 1, initial: 0, colorToken: "violet", visualSignaling: "The rule bends towards the dots and the bar of known misses shrinks at once" },
          { controlType: "toggle", variableName: "fresh", label: "New days", min: 0, max: 1, step: 1, initial: 0, colorToken: "blue", stateLabels: ["Hidden", "Shown"], visualSignaling: "New rings land with their gaps to the rule, and their own bar rises" },
        ],
        fixed: { mode: 3, set: 0 },
        spatialContiguityRules: ["Each bar stands over the mark of the days it counts", "Every gap runs from its own dot or ring to the rule"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "New days are coming. Which rule will miss them least?",
        userAction: "Try the three rules on the known days, pick one, then see the new days arrive",
        target: { set: 1 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "The new days' bar shows how far your rule is from them.",
          onSuccess: "One bend follows the days. It misses a little, and fits new ones.",
          byKind: {
            memorised: "It learned each dot by heart, bumps included. New days fall between the bumps.",
            tooStiff: "This rule is too stiff: it misses the known days and the new ones.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "test cost ≫ training cost",
        caption: "Then the machine has overfitted: it memorised its examples and learned no rule.",
        colorMapping: [
          { symbol: "test cost", matchesVisual: "The bar of the new days", colorToken: "blue" },
          { symbol: "training cost", matchesVisual: "The bar of the known days", colorToken: "emerald" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Days that follow a straight rule and days that follow a bent one take turns.",
        spacedReviewPrompt: "New days are coming. Which rule will miss them least?",
        reviewTarget: { set: 2 },
        reviewOnSuccess: "The days fall in a straight line, give or take. The new ones do too.",
        reviewVariants: [
          { prompt: "New days are coming. Which rule will miss them least?", target: { set: 5 }, onSuccess: "One bend follows these days, and the new ones land close to it." },
          { prompt: "New days are coming. Which rule will miss them least?", target: { set: 4 }, onSuccess: "A straight rule follows these days, and the new ones as well." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch the rule that hits every dot meet new days.", fade: "guided", target: { set: 0 } },
          { prompt: "The new days are here. Which rule misses them least?", fade: "assisted", target: { set: 3 }, presetControls: ["fresh"] },
          { prompt: "Only the known days. Which rule will hold up?", fade: "autonomous", target: { set: 4 } },
        ],
      },
    },
  },
];
