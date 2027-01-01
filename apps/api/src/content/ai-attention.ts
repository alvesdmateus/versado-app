import type { LearningChapterInput, LearningModuleInput } from "@versado/validation";

/**
 * Artificial Intelligence, chapter 4: Words and attention. Spec: `curriculum_specification_artificial_intelligence.md`.
 * Text is cut into pieces, every piece becomes an arrow, and the arrows listen to each other and pick up facts:
 * what a transformer does with a sentence. Colours and feedback rules as in `ai.ts`.
 *
 * Board contracts (apps/web/src/components/learning/interactives/):
 * - `token-cutter` — `text` picks one of its samples (0 to 2 are for exploring).            controls known, sample
 *          kinds wholeWords, letters. `part: 1` lets an assisted item cut the first word.
 * - `word-arrows` — `stage2Exploration.fixed.mode`: 1 step | 2 agree | 3 fact.
 *   step:  `scene` picks a set of six words.                                                controls from, turn
 *          kinds wrongWay, nearestWord, samePair. `start: 1` draws the first half of the step.
 *   agree: the asking arrow (qx, qy) and three offers (ax, ay), (bx, by), (cx, cy).          controls x, y
 *          kinds lengthOnly, angleIgnored. The longest offer is never the best. `one: 1` shows A's score.
 *   fact:  `fact` picks a fact, `who` a name: 1 both parts, 2 first name only, 3 surname only. controls x, y
 *          kinds halfMatch, replaces, passesOver. `sum: 1` shows how far the name reaches.
 * - `attention` — mode: 1 shares | 2 look.
 *   shares: scores s1..s3 (0 to 5), one of them highest.                                     controls s1, s2
 *          kinds proportional, winnerTakesAll, equalShare. `build: 1`: set s1 so that its share is `want` (kind offTarget).
 *          `rest: 1` shows the other two shares.
 *   look:  `text` picks a sentence (0 and 1 are for exploring).                              controls who, sentence
 *          kinds neighbour, peeks, fixedMeaning. `later: 1` marks the words that come too late.
 *
 * Honest limits: real models use thousands of directions instead of two, learn their own scores, and run many such
 * looks side by side, most of them hard to read. The words on the boards are English examples, like the lessons.
 */
export const attentionChapter: LearningChapterInput = {
  id: "ai-attention",
  trackId: "artificial-intelligence",
  position: 3,
  title: "Words and attention",
  subtitle: "Words become arrows that listen to each other.",
  description:
    "Cut a text into pieces, turn words into arrows and let them look at each other. It is what translation, search and every chatbot do with your sentence. Real models use thousands of directions where these boards draw two.",
  status: "published",
};

const TRACK = { trackId: "artificial-intelligence", chapterId: "ai-attention", status: "published" } as const;

export const attentionModules: LearningModuleInput[] = [
  {
    ...TRACK,
    id: "ai-tokens-01",
    position: 14,
    title: "Cut the text",
    interactive: "token-cutter",
    estimatedMinutes: 4,
    prerequisites: ["ai-valleys-01"],
    spec: {
      targetSkill: "A machine cuts text into the pieces it knows, which can be whole words, parts of words or single letters.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor: "Two long strips of dots lie side by side. Cuts run through them from left to right and leave pieces of uneven length.",
        caption: "Text goes in whole. It is cut before anything reads it.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Your text", colorToken: "blue" },
          { label: "The pieces", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Now try another text with the same shelf size.",
        first: { prompt: "Teach the machine more pieces. Watch the cuts.", variableName: "known" },
        controls: [
          { controlType: "slider", variableName: "known", label: "Known pieces", min: 0, max: 6, step: 1, initial: 0, colorToken: "violet", visualSignaling: "One more piece lands on the shelf and the text is cut into fewer, longer parts" },
          { controlType: "slider", variableName: "sample", label: "Text", min: 1, max: 3, step: 1, initial: 1, colorToken: "blue", visualSignaling: "Another text appears, cut with its own shelf" },
        ],
        fixed: { text: 0, known: 4 },
        spatialContiguityRules: ["Each cut stands between the letters it parts", "The known pieces lie right under the text"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "How many pieces does the machine cut here?",
        userAction: "Lay the known pieces over the text from the left, pick how many parts that makes, then watch the cuts",
        target: { text: 3 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Start at the left and always take the longest known piece that fits.",
          onSuccess: "It knows cat and sleep, but not cats: the s is cut off.",
          byKind: {
            wholeWords: "You counted words. The machine only has the pieces on its shelf.",
            letters: "You counted letters. Where a longer known piece fits, it takes that one.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "text → tokens",
        caption: "The pieces are called tokens. Models read, write and are often billed by them.",
        colorMapping: [
          { symbol: "text", matchesVisual: "The letters you typed", colorToken: "blue" },
          { symbol: "tokens", matchesVisual: "The framed pieces", colorToken: "ink" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "One long word, and words the machine has never seen.",
        spacedReviewPrompt: "How many pieces does the machine cut here?",
        reviewTarget: { text: 7 },
        reviewOnSuccess: "Rain and day are known; the y and the s are left over.",
        reviewVariants: [
          { prompt: "How many pieces does the machine cut here?", target: { text: 8 }, onSuccess: "One word, three known parts: re, paint, ing." },
          { prompt: "How many pieces does the machine cut here?", target: { text: 9 }, onSuccess: "Old is known. Yeti is not, so it is spelled out." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch the cuts run from left to right.", fade: "guided", target: { text: 4 } },
          { prompt: "The first word is cut. How many pieces in all?", fade: "assisted", target: { text: 5, part: 1 }, presetControls: ["part"] },
          { prompt: "One word is new here. How many pieces?", fade: "autonomous", target: { text: 6 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-words-01",
    position: 15,
    title: "Words as arrows",
    interactive: "word-arrows",
    estimatedMinutes: 4,
    prerequisites: ["ai-tokens-01"],
    spec: {
      targetSkill: "Words get places where nearness means likeness, and one step can carry the same change of meaning from word to word.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor: "Dots lie scattered over a board. One arrow leads from a dot to another, and the very same arrow fits from a second dot and a third.",
        caption: "Every word has a place. The same step fits again.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Words", colorToken: "blue" },
          { label: "One step", colorToken: "violet" },
        ],
      },
      stage2Exploration: {
        prompt: "Now start from another word. Does the step still fit?",
        first: { prompt: "Take the step forwards, then backwards. Read where it ends.", variableName: "turn" },
        controls: [
          { controlType: "slider", variableName: "turn", label: "Step", min: -1, max: 1, step: 0.5, initial: 0.5, colorToken: "violet", visualSignaling: "The arrow grows out of the ringed word, or turns round and leads back" },
          { controlType: "slider", variableName: "from", label: "Start word", min: 1, max: 3, step: 1, initial: 1, colorToken: "blue", visualSignaling: "The ring jumps to another word and takes the same arrow along" },
        ],
        fixed: { mode: 1 },
        spatialContiguityRules: ["Each word is written under its own dot", "The step starts at the ringed word"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Take the same step from the ringed word. Where do you land?",
        userAction: "Carry the drawn arrow over to the ringed word, pick the word it ends at, then watch the step",
        target: { scene: 0 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Move the drawn arrow over without turning or stretching it.",
          onSuccess: "Pond to lake is a step to something larger: town to city.",
          byKind: {
            wrongWay: "You took the step backwards. Follow the arrow's head, not its tail.",
            nearestWord: "You took the closest word. Close means related, but the step leads on.",
            samePair: "The drawn step ends there. Take it again, but from the ringed word.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "city ≈ town + step",
        caption: "A word's arrow is its embedding. Real ones use thousands of directions.",
        colorMapping: [
          { symbol: "city", matchesVisual: "The arrow to the word you land near", colorToken: "ink" },
          { symbol: "town", matchesVisual: "The arrow to the word you start from", colorToken: "blue" },
          { symbol: "step", matchesVisual: "The change of meaning", colorToken: "violet" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Steps to older, hotter and longer things, in other directions.",
        spacedReviewPrompt: "Take the same step from the ringed word. Where do you land?",
        reviewTarget: { scene: 4 },
        reviewOnSuccess: "The step makes a puppy a dog, and a child an adult.",
        reviewVariants: [
          { prompt: "Take the same step from the ringed word. Where do you land?", target: { scene: 5 }, onSuccess: "The step means grown up: a chick becomes a hen." },
          { prompt: "Take the same step from the ringed word. Where do you land?", target: { scene: 6 }, onSuccess: "The step leads to the next longer time: week to month." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch the step move over to the ringed word.", fade: "guided", target: { scene: 1 } },
          { prompt: "Half the step is drawn. Where does it end?", fade: "assisted", target: { scene: 2, start: 1 }, presetControls: ["start"] },
          { prompt: "Take the step from the ringed word. Where do you land?", fade: "autonomous", target: { scene: 3 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-agree-01",
    position: 16,
    title: "Do two arrows agree?",
    interactive: "word-arrows",
    estimatedMinutes: 4,
    prerequisites: ["ai-words-01"],
    spec: {
      targetSkill: "Two arrows score high when they point the same way, zero at a right angle, and below zero when they point apart.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor: "A thin arrow swings away from a thick one. The shadow it throws along the thick arrow shrinks to nothing, then grows out backwards.",
        caption: "One arrow swings away. Its shadow on the other shrinks, then flips.",
        durationSeconds: 9,
        pretrainingElements: [
          { label: "The asking arrow", colorToken: "blue" },
          { label: "The other arrow", colorToken: "violet" },
          { label: "Shadow and score", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Now move the tip up and down. What happens to the score?",
        first: { prompt: "Pull the tip left and right. Watch the score.", variableName: "x" },
        controls: [
          { controlType: "drag_handle", variableName: "x", label: "Across", min: -4, max: 4, step: 1, initial: 1, colorToken: "violet", visualSignaling: "The tip moves sideways and the shadow along the asking arrow grows, shrinks or flips" },
          { controlType: "drag_handle", variableName: "y", label: "Up", min: -3, max: 3, step: 1, initial: 2, colorToken: "violet", visualSignaling: "The tip moves up or down while shadow and score stay as they are" },
        ],
        fixed: { mode: 2, qx: 3, qy: 0 },
        spatialContiguityRules: ["The score stands at the moving arrow's tip", "The shadow lies on the asking arrow"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Which arrow agrees most with the thick one?",
        userAction: "Judge how far each arrow goes the thick one's way, pick one, then see all three scores",
        target: { qx: 3, qy: 0, ax: 0, ay: 3, bx: 2, by: 1, cx: -2, cy: -1 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Ask of each arrow: how far does it go the thick one's way?",
          onSuccess: "B goes furthest the thick arrow's way, so it scores highest.",
          byKind: {
            lengthOnly: "That arrow is the longest. Only the part along the thick arrow counts.",
            angleIgnored: "Look where they point. Going against the thick arrow counts below zero.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "score = a · b",
        caption: "Multiply matching parts and add them up: this score is the dot product.",
        colorMapping: [
          { symbol: "score", matchesVisual: "How far b goes a's way, times a's length", colorToken: "ink" },
          { symbol: "a", matchesVisual: "The asking arrow", colorToken: "blue" },
          { symbol: "b", matchesVisual: "The arrow that answers", colorToken: "violet" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "The thick arrow points down or aslant, and a long arrow tempts.",
        spacedReviewPrompt: "Which arrow agrees most with the thick one?",
        reviewTarget: { qx: 2, qy: -2, ax: 1, ay: -2, bx: -1, by: 2, cx: -3, cy: -3 },
        reviewOnSuccess: "A goes the thick arrow's way, C goes sideways, B goes against it.",
        reviewVariants: [
          { prompt: "Which arrow agrees most with the thick one?", target: { qx: 0, qy: -3, ax: 4, ay: -1, bx: 1, by: 2, cx: 1, cy: -2 }, onSuccess: "C is short, but it goes further down than A does." },
          { prompt: "Which arrow agrees most with the thick one?", target: { qx: 3, qy: 1, ax: -1, ay: 3, bx: 2, by: 0, cx: -2, cy: -1 }, onSuccess: "A stands at a right angle, so its length earns nothing." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch the three scores appear.", fade: "guided", target: { qx: 0, qy: 3, ax: 1, ay: 2, bx: -4, by: 1, cx: 0, cy: -2 } },
          { prompt: "A's score is shown. Which arrow agrees most?", fade: "assisted", target: { qx: 2, qy: 2, ax: -2, ay: -2, bx: 4, by: -3, cx: 1, cy: 2, one: 1 }, presetControls: ["one"] },
          { prompt: "Which arrow agrees most with the thick one?", fade: "autonomous", target: { qx: -3, qy: 1, ax: 3, ay: -1, bx: -2, by: 1, cx: 2, cy: 3 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-shares-01",
    position: 17,
    title: "From scores to shares",
    interactive: "attention",
    estimatedMinutes: 4,
    prerequisites: ["ai-agree-01"],
    spec: {
      targetSkill: "Scores become shares that add up to one whole, and a small lead in score becomes a large lead in share.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor: "Three rows of dots, each one dot shorter. Beside them three bars grow: the first far ahead, the last hardly there.",
        caption: "One dot more here. Far more there.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Scores", colorToken: "blue" },
          { label: "Shares", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Now raise the second score. Who pays for it?",
        first: { prompt: "Raise the first score, one point at a time.", variableName: "s1" },
        controls: [
          { controlType: "slider", variableName: "s1", label: "First score", min: 0, max: 5, step: 1, initial: 1, colorToken: "blue", visualSignaling: "Its bar shoots up while the other two shrink, and the three still make one whole" },
          { controlType: "slider", variableName: "s2", label: "Second score", min: 0, max: 5, step: 1, initial: 1, colorToken: "blue", visualSignaling: "The second bar grows and takes its share from both others" },
        ],
        fixed: { mode: 1, s1: 3, s2: 2, s3: 1 },
        spatialContiguityRules: ["Each share stands in the row of its score", "Each percentage ends its own bar"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "What share does the highest score get?",
        userAction: "Compare the three scores, pick the share of the highest one, then watch the bars fill",
        target: { s1: 3, s2: 2, s3: 1 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Every extra point makes a share almost three times as large.",
          onSuccess: "One point ahead is nearly three times the share, yet the others keep some.",
          byKind: {
            proportional: "You split by the points themselves. A lead in points grows when it becomes a share.",
            winnerTakesAll: "The highest score wins, but the others keep a small share.",
            equalShare: "You split evenly. A higher score takes a larger share.",
            offTarget: "The bar does not end at the dotted mark yet. One point moves it a lot.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "share = softmax(score)",
        caption: "Each score becomes a power of e, divided by their sum: softmax.",
        colorMapping: [
          { symbol: "share", matchesVisual: "The filled part of the bar", colorToken: "ink" },
          { symbol: "score", matchesVisual: "The dots in the same row", colorToken: "blue" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "The highest score moves to another row and leads by two points.",
        spacedReviewPrompt: "What share does the highest score get?",
        reviewTarget: { s1: 2, s2: 4, s3: 3 },
        reviewOnSuccess: "The gaps are one point each, so the shares are 67, 24 and 9.",
        reviewVariants: [
          { prompt: "What share does the highest score get?", target: { s1: 3, s2: 3, s3: 5 }, onSuccess: "Two points ahead of both others leaves them about a tenth each." },
          { prompt: "What share does the highest score get?", target: { s1: 4, s2: 1, s3: 3 }, onSuccess: "One point ahead of the next, three ahead of the last." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch the scores become shares.", fade: "guided", target: { s1: 1, s2: 3, s3: 1 } },
          { prompt: "Two shares are shown. What is left for the highest?", fade: "assisted", target: { s1: 3, s2: 3, s3: 4, rest: 1 }, presetControls: ["rest"] },
          { prompt: "Set the first score so its bar meets the mark.", fade: "autonomous", target: { s2: 2, s3: 2, want: 79, build: 1 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-look-01",
    position: 18,
    title: "Words look at each other",
    interactive: "attention",
    estimatedMinutes: 5,
    prerequisites: ["ai-shares-01"],
    spec: {
      targetSkill: "A word shares its look out over the words before it, and the ones that matter most turn its meaning.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor: "Blank words stand in a column. Lines run from one of them up to those before it, one line far thicker than the rest, and its arrow tips over.",
        caption: "A word looks back at the others, and its meaning leans.",
        durationSeconds: 9,
        pretrainingElements: [
          { label: "Words", colorToken: "blue" },
          { label: "How much it looks", colorToken: "ink" },
          { label: "Its new meaning", colorToken: "violet" },
        ],
      },
      stage2Exploration: {
        prompt: "Now swap the sentence. Where does the last-but-one word lean?",
        first: { prompt: "Let one word after another look back.", variableName: "who" },
        controls: [
          { controlType: "slider", variableName: "who", label: "Word that looks", min: 1, max: 6, step: 1, initial: 1, colorToken: "blue", visualSignaling: "The frame moves down and lines run only to the words above it" },
          { controlType: "slider", variableName: "sentence", label: "Sentence", min: 1, max: 2, step: 1, initial: 1, colorToken: "blue", visualSignaling: "Another sentence appears, and the same word's arrow tips the other way" },
        ],
        fixed: { mode: 2, text: 0 },
        spatialContiguityRules: ["Each line ends at the word it looks at", "Each percentage stands at its own line"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Which word does the framed one look at most?",
        userAction: "Find the word that settles what the framed one means, pick it, then watch the lines",
        target: { text: 2 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Ask which earlier word settles what the framed one means.",
          onSuccess: "River settles it: this bank holds water, not money.",
          byKind: {
            neighbour: "You took the word right before it. Being close does not make it helpful.",
            peeks: "That word comes later. Here a word only looks back.",
            fixedMeaning: "On its own the word has two meanings. Another word has to settle it.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "new = word + share · clue",
        caption: "Every word takes in a share of the others: attention, the heart of a transformer.",
        colorMapping: [
          { symbol: "new", matchesVisual: "The arrow as it leans now", colorToken: "violet" },
          { symbol: "word", matchesVisual: "The framed word as it came in", colorToken: "blue" },
          { symbol: "share", matchesVisual: "How thick the line is", colorToken: "ink" },
          { symbol: "clue", matchesVisual: "The word it looks at", colorToken: "blue" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Other words with two meanings, and helpers further away or right at the start.",
        spacedReviewPrompt: "Which word does the framed one look at most?",
        reviewTarget: { text: 6 },
        reviewOnSuccess: "The cave makes this bat an animal, not a stick.",
        reviewVariants: [
          { prompt: "Which word does the framed one look at most?", target: { text: 7 }, onSuccess: "Spiders settle it: this web is not online." },
          { prompt: "Which word does the framed one look at most?", target: { text: 8 }, onSuccess: "The concert makes this bass an instrument, not a fish." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch the framed word find its clue.", fade: "guided", target: { text: 3 } },
          { prompt: "Later words are dashed. Where does it look most?", fade: "assisted", target: { text: 4, later: 1 }, presetControls: ["later"] },
          { prompt: "Which word does the framed one look at most?", fade: "autonomous", target: { text: 5 } },
        ],
      },
    },
  },
  {
    ...TRACK,
    id: "ai-facts-01",
    position: 19,
    title: "Where facts live",
    interactive: "word-arrows",
    estimatedMinutes: 4,
    prerequisites: ["ai-look-01"],
    spec: {
      targetSkill: "A fact can be stored as a question with a border: an arrow that crosses it gets the answer added.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor: "An arrow grows towards a hatched corner. The moment it crosses the border, a second arrow joins on at its tip and pulls it a new way.",
        caption: "Past the border, something is added.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "A name", colorToken: "blue" },
          { label: "Border and fact", colorToken: "violet" },
          { label: "What comes out", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Now add the surname. When does the fact join on?",
        first: { prompt: "Raise the first name alone. Can it cross the border?", variableName: "x" },
        controls: [
          { controlType: "drag_handle", variableName: "x", label: "First name", min: 0, max: 4, step: 0.5, initial: 1, colorToken: "blue", visualSignaling: "The arrow's tip moves right, but alone it never reaches the hatched side" },
          { controlType: "drag_handle", variableName: "y", label: "Surname", min: 0, max: 4, step: 0.5, initial: 0, colorToken: "blue", visualSignaling: "The tip rises, crosses the border, and the fact's arrow joins on" },
        ],
        fixed: { mode: 3, fact: 0 },
        spatialContiguityRules: ["Each part of the name is written at its own axis", "The fact's arrow starts at the name's tip"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "What happens to this name's arrow?",
        userAction: "Check whether the arrow crosses the border, pick what happens to it, then watch",
        target: { fact: 0, who: 2 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Look at the tip: is it past the border or not?",
          onSuccess: "Only the first name fits, so the arrow stops short of the border.",
          byKind: {
            halfMatch: "Only one part of the name fits. That is not enough to cross the border.",
            replaces: "A fact never takes the word's place. At most it is added to the arrow.",
            passesOver: "Both parts fit, so the tip lies past the border and the fact joins on.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "out = word + fact",
        caption: "Past a threshold, the answer is added. Many such neurons seem to hold a model's facts.",
        colorMapping: [
          { symbol: "out", matchesVisual: "The arrow that leaves", colorToken: "ink" },
          { symbol: "word", matchesVisual: "The name that came in", colorToken: "blue" },
          { symbol: "fact", matchesVisual: "The arrow that is added past the border", colorToken: "violet" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Another fact, full names and names that share only one part.",
        spacedReviewPrompt: "What happens to this name's arrow?",
        reviewTarget: { fact: 2, who: 2 },
        reviewOnSuccess: "Dickens shares the first name only, so nothing is added.",
        reviewVariants: [
          { prompt: "What happens to this name's arrow?", target: { fact: 0, who: 1 }, onSuccess: "Both parts fit, so her birthplace is added to the name." },
          { prompt: "What happens to this name's arrow?", target: { fact: 0, who: 3 }, onSuccess: "The surname alone stops short of the border." },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch the fact join on past the border.", fade: "guided", target: { fact: 1, who: 1 } },
          { prompt: "Crossing takes more than 5. What happens here?", fade: "assisted", target: { fact: 1, who: 3, sum: 1 }, presetControls: ["sum"] },
          { prompt: "What happens to this name's arrow?", fade: "autonomous", target: { fact: 2, who: 1 } },
        ],
      },
    },
  },
];
