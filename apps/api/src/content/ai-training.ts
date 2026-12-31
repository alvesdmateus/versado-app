import type { LearningChapterInput, LearningModuleInput } from "@versado/validation";

/**
 * Artificial Intelligence, chapter 3: How networks train. Spec: `curriculum_specification_artificial_intelligence.md`.
 * One miss is traced back through the links, shared out over the wires, averaged over the examples, and rolled
 * down to a valley. Colours and feedback rules as in `ai.ts`.
 *
 * Board contracts (apps/web/src/components/learning/interactives/):
 * - `blame-chain` — `stage2Exploration.fixed.mode`: 1 chain | 2 share | 3 votes.
 *   chain: a nudge `n` passes the links f1, f2 (and f3); the answer is their product.      controls n, f2
 *          kinds adds, lastOnly. `build: 1`: set n so that the miss moves by `want` (kinds wrongWay, offTarget).
 *          Keep every stop between -8 and 8. `part: 1` lets an assisted item draw all stops but the last.
 *   share: inputs x1..x3 (0 to 3) on wires w1..w3, and a lamp `gap` too dim (or, below 0, too bright).   controls x1, gap
 *          kinds equalShare, silentToo, thickest. One input must be loudest, one silent, and the thickest wire quiet.
 *          `first: 1` lets an assisted item draw the first wire's change.
 *   votes: examples ask for v1..v6; the knob takes their average.                          controls count, v1
 *          kinds loudest, lastSeen, summed. `build: 1`: set v1 so that the average is `want` (kind offTarget).
 *          `sum: 1` lets an assisted item draw the votes added up.
 * - `twin-valleys` — two valleys; `tilt` above 0 makes the left one deeper. Balls start at `at` and `to`.  controls steps, at
 *          kinds alwaysLowest, alwaysApart, startIrrelevant. `build: 1`: start in the deeper valley's reach (kind wrongHill).
 *          `one: 1` lets an assisted item roll the first ball.
 *
 * Honest limits: real links bend, so a factor only holds for a small nudge, and a real network has a valley in
 * millions of directions, not one. The pictures keep the idea, not the size.
 */
export const trainingChapter: LearningChapterInput = {
  id: "ai-training",
  trackId: "artificial-intelligence",
  position: 2,
  title: "How networks train",
  subtitle: "One miss tells every knob which way to turn.",
  description:
    "Trace a miss back through the links, see which wires must change and let every example vote. You will know why training takes so much data, time and electricity, and why two runs never end quite alike.",
  status: "published",
};

const TRACK = { trackId: "artificial-intelligence", chapterId: "ai-training", status: "published" } as const;

export const trainingModules: LearningModuleInput[] = [
  {
    ...TRACK,
    id: "ai-blame-01",
    position: 10,
    title: "Pass the blame back",
    interactive: "blame-chain",
    estimatedMinutes: 4,
    prerequisites: ["ai-digits-01"],
    spec: {
      targetSkill: "A small change to an early knob reaches the miss through every link between them, and the links' factors multiply.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor: "A knob turns a little and a short arrow rises above it. The arrow at the next stop is taller, and the one over the miss taller still.",
        caption: "One small turn. Each link passes it on, larger.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "The knob", colorToken: "violet" },
          { label: "The links", colorToken: "emerald" },
          { label: "What moves", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Now change the second link. The first stop stays put.",
        first: { prompt: "Turn the knob a little. Follow it to the miss.", variableName: "n" },
        controls: [
          { controlType: "slider", variableName: "n", label: "Turn", min: -2, max: 2, step: 0.5, initial: 1, colorToken: "violet", visualSignaling: "The knob turns and every arrow along the chain grows or flips with it" },
          { controlType: "slider", variableName: "f2", label: "Second link", min: -2, max: 2, step: 1, initial: 1, colorToken: "emerald", visualSignaling: "Only the arrow after this link changes, and it flips when the link turns negative" },
        ],
        fixed: { mode: 1, n: 1, f1: 2, f2: 2 },
        spatialContiguityRules: ["Each link carries its own factor", "Each arrow stands over its own stop"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "The knob turns by 1. How far does the miss move?",
        userAction: "Carry the turn through both links, pick how far the miss moves, then watch it travel",
        target: { n: 1, f1: 2, f2: 3 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Follow the arrows: each one is the one before it, times its link.",
          onSuccess: "The turn becomes 2, and the next link triples that: 6.",
          byKind: {
            adds: "You added the links. Each one works on what the last one passed on.",
            lastOnly: "You used the last link alone. The change was already resized before it.",
            wrongWay: "The miss moved away from the dotted line. Turn the knob the other way.",
            offTarget: "Right way, wrong amount. The links resize every turn by the same factor.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "slope = link₁ · link₂",
        caption: "Go back from the miss and multiply link by link: this is backpropagation.",
        colorMapping: [
          { symbol: "slope", matchesVisual: "How far the miss moves for a turn of 1", colorToken: "ink" },
          { symbol: "link₁", matchesVisual: "The factor between the knob and the first stop", colorToken: "emerald" },
          { symbol: "link₂", matchesVisual: "The factor between the first stop and the miss", colorToken: "emerald" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "A link that turns the change around, a third link, and a larger turn.",
        spacedReviewPrompt: "The knob turns by 1. How far does the miss move?",
        reviewTarget: { n: 1, f1: 3, f2: -2 },
        reviewOnSuccess: "3 times −2 is −6: this turn makes the miss smaller.",
        reviewVariants: [
          { prompt: "Three links now. How far does the miss move?", target: { n: 1, f1: 2, f2: 2, f3: -1 }, onSuccess: "2, then 4, then the last link turns it around: −4." },
          { prompt: "The knob turns by 2. How far does the miss move?", target: { n: 2, f1: 2, f2: -1 }, onSuccess: "2 becomes 4, and the last link turns it around: −4." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch the turn pass from link to link.", fade: "guided", target: { n: 1, f1: 2, f2: -3 } },
          { prompt: "The first stop is drawn. How far does the miss move?", fade: "assisted", target: { n: 1, f1: 3, f2: 2, part: 1 }, presetControls: ["part"] },
          { prompt: "Turn the knob until the miss would reach the dotted line.", fade: "autonomous", target: { f1: 2, f2: -1, want: -4, build: 1 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-share-01",
    position: 11,
    title: "Loud inputs take more blame",
    interactive: "blame-chain",
    estimatedMinutes: 4,
    prerequisites: ["ai-blame-01"],
    spec: {
      targetSkill: "A wire's share of the correction is the gap times what its input carried, so a silent input's wire does not change.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor: "A lamp is dimmer than it should be. An arrow grows on each wire: long where the input is full, short where it is small, and none where it is empty.",
        caption: "The lamp is too dim. Which wires could have helped?",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "What goes in", colorToken: "blue" },
          { label: "Wires and changes", colorToken: "violet" },
          { label: "The light it should give", colorToken: "emerald" },
        ],
      },
      stage2Exploration: {
        prompt: "Now change the gap. Too bright turns every arrow around.",
        first: { prompt: "Make the top input louder, then silent. Watch its arrow.", variableName: "x1" },
        controls: [
          { controlType: "slider", variableName: "x1", label: "Top input", min: 0, max: 3, step: 1, initial: 1, colorToken: "blue", visualSignaling: "The disc fills or empties and the arrow on its own wire grows or goes" },
          { controlType: "slider", variableName: "gap", label: "Gap", min: -2, max: 2, step: 1, initial: 1, colorToken: "emerald", visualSignaling: "The mark moves away from the light's bar and all arrows grow, shrink or flip together" },
        ],
        fixed: { mode: 2, x1: 3, x2: 2, x3: 0, w1: 1, w2: 2, w3: 3, gap: 2 },
        spatialContiguityRules: ["Each change stands on its own wire", "The gap is drawn beside the light it belongs to"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "The lamp is too dim. Which wire should change most?",
        userAction: "Compare what the inputs carry, pick the wire that changes most, then see every change",
        target: { x1: 1, x2: 3, x3: 0, w1: 3, w2: 1, w3: 2, gap: 2 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Compare the inputs: the fuller the disc, the longer its wire's arrow.",
          onSuccess: "The middle input is the loudest, so its wire can close most of the gap.",
          byKind: {
            equalShare: "The wires did not all take part. A quiet input adds little through its wire.",
            silentToo: "Nothing came through that wire. Changing it would not move the light now.",
            thickest: "Thick is not the same as loud. Look at what the inputs carry.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "change = rate · gap · x",
        caption: "Every weight changes by its own input x times the gap, scaled by the learning rate.",
        colorMapping: [
          { symbol: "change", matchesVisual: "The arrow on the wire", colorToken: "violet" },
          { symbol: "gap", matchesVisual: "From the light it gives to the light it should give", colorToken: "ink" },
          { symbol: "x", matchesVisual: "What the input carries", colorToken: "blue" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "The loudest input moves, and sometimes the lamp is too bright instead.",
        spacedReviewPrompt: "The lamp is too bright. Which wire should change most?",
        reviewTarget: { x1: 0, x2: 1, x3: 3, w1: 2, w2: 3, w3: 1, gap: -1 },
        reviewOnSuccess: "The bottom input is the loudest, so its wire is turned down most.",
        reviewVariants: [
          { prompt: "The lamp is too dim. Which wire should change most?", target: { x1: 3, x2: 0, x3: 1, w1: 1, w2: 2, w3: 3, gap: 1 }, onSuccess: "The top input carries most, so its wire changes most." },
          { prompt: "The lamp is too dim. Which wire should change most?", target: { x1: 1, x2: 0, x3: 2, w1: 3, w2: 1, w3: 2, gap: 2 }, onSuccess: "The bottom input is louder than the top one, and the middle is silent." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch each wire take its share.", fade: "guided", target: { x1: 2, x2: 0, x3: 1, w1: 1, w2: 2, w3: 3, gap: 2 } },
          { prompt: "The top wire's change is drawn. Which changes most?", fade: "assisted", target: { x1: 1, x2: 0, x3: 3, w1: 3, w2: 2, w3: 1, gap: 2, first: 1 }, presetControls: ["first"] },
          { prompt: "Now it is too bright. Which wire should change most?", fade: "autonomous", target: { x1: 3, x2: 1, x3: 0, w1: 1, w2: 3, w3: 2, gap: -2 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-votes-01",
    position: 12,
    title: "Every example gets a vote",
    interactive: "blame-chain",
    estimatedMinutes: 4,
    prerequisites: ["ai-share-01"],
    spec: {
      targetSkill: "Each example asks for its own change to a knob, and the knob follows the average of their requests.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor: "One arrow pulls a knob far to the right. More arrows arrive, some to the left, and with each one the knob settles closer to a calm middle.",
        caption: "Each example pulls its own way. The knob settles between.",
        durationSeconds: 9,
        pretrainingElements: [
          { label: "What an example asks", colorToken: "emerald" },
          { label: "The knob", colorToken: "violet" },
        ],
      },
      stage2Exploration: {
        prompt: "Now pull the first vote. The others hold the knob back.",
        first: { prompt: "Let more examples vote. Watch the knob calm down.", variableName: "count" },
        controls: [
          { controlType: "slider", variableName: "count", label: "Votes", min: 1, max: 6, step: 1, initial: 1, colorToken: "emerald", visualSignaling: "One more arrow joins and the knob moves to the new average" },
          { controlType: "slider", variableName: "v1", label: "First vote", min: -6, max: 6, step: 1, initial: 5, colorToken: "emerald", visualSignaling: "The first arrow stretches or flips and the knob follows by only a part of it" },
        ],
        fixed: { mode: 3, v1: 5, v2: -2, v3: 1, v4: 4, v5: -1, v6: 2 },
        spatialContiguityRules: ["All votes start at the knob's own zero line", "The average is written under the knob"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Three examples vote. Where does the knob go?",
        userAction: "Weigh the three votes against each other, pick the step, then see the knob move",
        target: { v1: 5, v2: 3, v3: -2 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Add the votes, then share the sum among all of them.",
          onSuccess: "5 and 3 minus 2 make 6, shared by three votes: 2.",
          byKind: {
            loudest: "You followed the biggest vote. The other examples count just as much.",
            lastSeen: "You followed the last vote. The order does not matter, all count.",
            summed: "You added the votes. Now share that sum among the examples.",
            offTarget: "The average is not on the ring yet. The other votes pull it too.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "step = average(v₁, v₂, v₃)",
        caption: "Averaging a small batch for every step is called stochastic gradient descent.",
        colorMapping: [
          { symbol: "step", matchesVisual: "Where the knob goes", colorToken: "violet" },
          { symbol: "v₁", matchesVisual: "What the first example asks for", colorToken: "emerald" },
          { symbol: "v₂", matchesVisual: "What the second example asks for", colorToken: "emerald" },
          { symbol: "v₃", matchesVisual: "What the third example asks for", colorToken: "emerald" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "One loud vote against two quiet ones, four voters, and a majority that pulls left.",
        spacedReviewPrompt: "Three examples vote. Where does the knob go?",
        reviewTarget: { v1: -6, v2: 2, v3: 1 },
        reviewOnSuccess: "They add up to −3, shared by three votes: −1.",
        reviewVariants: [
          { prompt: "Four examples vote. Where does the knob go?", target: { v1: 6, v2: 5, v3: -2, v4: -1 }, onSuccess: "They add up to 8, shared by four votes: 2." },
          { prompt: "Three examples vote. Where does the knob go?", target: { v1: -3, v2: -5, v3: 2 }, onSuccess: "They add up to −6, shared by three votes: −2." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch the knob settle between the votes.", fade: "guided", target: { v1: -1, v2: 6, v3: -2 } },
          { prompt: "The sum is marked. Where does the knob go?", fade: "assisted", target: { v1: -3, v2: 5, v3: 4, sum: 1 }, presetControls: ["sum"] },
          { prompt: "Set the first vote so the knob lands in the ring.", fade: "autonomous", target: { v2: 3, v3: -4, want: -1, build: 1 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-valleys-01",
    position: 13,
    title: "Where the ball ends up",
    interactive: "twin-valleys",
    estimatedMinutes: 4,
    prerequisites: ["ai-votes-01"],
    spec: {
      targetSkill: "Stepping downhill ends in the valley on the start's side of the hill, which need not be the deepest one.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor: "Two balls stand on two slopes of the same land, with a hill between them. Both roll downhill, and each comes to rest in its own valley.",
        caption: "Same land, same steps. Two starts, two valleys.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Two starts", colorToken: "violet" },
          { label: "Their steps", colorToken: "blue" },
        ],
      },
      stage2Exploration: {
        prompt: "Now move the start. Where does the other valley win?",
        first: { prompt: "Let the ball step downhill until it rests.", variableName: "steps" },
        controls: [
          { controlType: "slider", variableName: "steps", label: "Steps", min: 0, max: 16, step: 1, initial: 0, colorToken: "blue", visualSignaling: "The ball moves on along the ground and leaves a mark at each step" },
          { controlType: "drag_handle", variableName: "at", label: "Start", min: 1, max: 7, step: 0.5, initial: 1.5, colorToken: "violet", visualSignaling: "The start slides along the land and the whole path jumps to the other valley past the hill" },
        ],
        fixed: { tilt: -0.4, at: 1.3, to: 6.8 },
        spatialContiguityRules: ["The ball rests on the ground it rolls over", "The start is marked down to the knob's own axis"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Both balls roll downhill. Where do they end?",
        userAction: "Find the hill between the starts, pick where the balls end, then watch them roll",
        target: { tilt: 0.4, at: 1.3, to: 6.8 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Follow each ball by itself: it only ever goes down from where it stands.",
          onSuccess: "The hill lies between them, so each ball rests on its own side.",
          byKind: {
            alwaysLowest: "A ball cannot see the deeper valley. It would have to climb the hill first.",
            alwaysApart: "Look for the hill. Both balls start on the same side of it.",
            startIrrelevant: "The start matters. Each ball goes down on its own side of the hill.",
            wrongHill: "This ball rests in the other valley. Start it past the hill.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "w₀ → local minimum",
        caption: "Networks start at a random w₀, so two training runs end in two different places.",
        colorMapping: [
          { symbol: "w₀", matchesVisual: "Where the ball starts", colorToken: "violet" },
          { symbol: "local minimum", matchesVisual: "The valley it comes to rest in", colorToken: "ink" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Two starts on one side of the hill, near the deeper valley or near the shallow one.",
        spacedReviewPrompt: "Both balls roll downhill. Where do they end?",
        reviewTarget: { tilt: 0.4, at: 4.8, to: 7 },
        reviewOnSuccess: "Both start past the hill, so neither can reach the deeper valley.",
        reviewVariants: [
          { prompt: "Both balls roll downhill. Where do they end?", target: { tilt: -0.4, at: 4.7, to: 6.9 }, onSuccess: "Both start on the deeper side, so both end there." },
          { prompt: "Both balls roll downhill. Where do they end?", target: { tilt: -0.4, at: 3.2, to: 5 }, onSuccess: "They start close together, but the hill stands between them." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch both balls find a place to rest.", fade: "guided", target: { tilt: -0.4, at: 1.5, to: 4.9 } },
          { prompt: "One ball has rolled. Where do both end?", fade: "assisted", target: { tilt: 0.4, at: 1.1, to: 3.3, one: 1 }, presetControls: ["one"] },
          { prompt: "Start the ball where it will reach the ringed valley.", fade: "autonomous", target: { tilt: -0.4, build: 1 } },
        ],
      },
    },
  },
];
