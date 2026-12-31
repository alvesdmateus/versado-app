# Artificial Intelligence Curriculum Specification
**Architecture reference:** `intuitive_interactive_learning.md` (the bible)
**Course id:** `artificial-intelligence` · **Domain:** `software`
**Boards:** `rule-fit`, `downhill` (built); `neuron`, `neuron-border`, `digit-layers`, `blame-chain`, `token-cutter`, `word-arrows`, `attention`, `next-word` (planned)
**Content:** `apps/api/src/content/ai.ts` (chapter 1 is published; its header is the board contract)
**Pedagogical sequence:** See it → Turn it → Predict it → Name it

---

## What the learner does

The learner is the machine. They turn the knobs a machine would turn, see the misses shrink or grow, and find
out by hand why it learns, what it learns, and where it fails. The course runs from one rule with one knob to a
language model, and each chapter adds one idea to the last. It answers three questions all the way: how does it
work, how does it train, and why is it used.

Nothing here needs the Mathematics course. Someone who took it will recognise slopes and arrows.

## Course rules (on top of the bible)

1. **Everyday words until Stage 4.** Rule, knob, miss, step, new day. The names of the field (weight, cost,
   gradient, learning rate, overfitting, token, attention) come last, on the thing the learner just moved.
   `content.test.ts` checks chapter 1 for this.
2. **The wrong options are the ways people get it wrong.** Every option is the result of a named misconception,
   and a miss draws that reasoning on the board. Feedback never repeats a value: practice and reviews share it.
3. **Honest pictures.** A board that simplifies says so in the lesson or here. Boards calculate what they show;
   nothing is staged. Probabilities made by hand (chapter 5) are labelled as such.
4. **No model runs in the app** and nothing the learner types is sent anywhere.
5. **Why it is used.** Each chapter ends with a use and a limit: when it helps, and when to doubt it.
6. **Our own examples and words.** The order of ideas was checked against the public lessons on neural networks
   and language models at 3blue1brown.com (texts read in the author's public repository). No text, picture or
   example is taken from them.

## Curriculum overview

| # | Chapter | Tagline | Lessons | Boards | Status |
| :-- | :-- | :-- | :-: | :-- | :-- |
| 1 | Learning from examples | *A machine learns by missing a little less each time.* | 5 | `rule-fit`, `downhill` | **Published** |
| 2 | Neurons and layers | *Simple parts, stacked, recognise messy things.* | 5 | `neuron`, `neuron-border`, `digit-layers` | Planned |
| 3 | How networks train | *One miss tells every knob which way to turn.* | 4 | `blame-chain`, `downhill` | Planned |
| 4 | Words and attention | *Words look at each other to find their meaning.* | 6 | `token-cutter`, `word-arrows`, `attention` | Planned |
| 5 | Large language models | *Guess the next word, again and again.* | 5 | `next-word` | Planned |

**25 lessons, 10 boards.** Each chapter is one story on the Trello board.

### Shared visual vocabulary (all chapters)

| Thing | Look | Colour token |
| :-- | :-- | :-- |
| What goes in (an example's input, a new day, a step taken) | Post, arrow or ring | `blue` |
| The true answer, and what the ground says | Filled dot, short piece of ground | `emerald` |
| What the machine may change (a knob, a weight) | The climb of the rule, the ball | `violet` |
| What the machine says (its rule, its guess) | Solid line, large dot | `ink` |
| A miss | Dashed line or ring | `ink`, dashed |

Rules: every pair that must be told apart also differs in shape or dash, so the boards read in grey. Amber and
rose are not used. Board fault red only marks a real error.

---

## Chapter 1 · Learning from examples
**Tagline:** *A machine learns by missing a little less each time.*
**Story:** a lemonade stand. Across is the hours of sun, up is the cups sold.
**Used for:** price estimates, delivery times, spam filters. **Limit:** a rule can be perfect on what it has seen
and useless on what it has not (1.5).

### Lesson 1.1 · A rule from examples
```yaml
module_id: "ai-rule-01"
board: "rule-fit"             # mode 1: guess
target_skill: "A machine that learns finds a rule that runs through past examples, and uses it to guess a case it never saw."
stage_1_anchoring: "Dots land one by one. A rod swings up through them, and a post rises to meet it."
stage_2_exploration: { controls: [w (tilt), x (sun)], first: w }
stage_3_prediction_loop:
  challenge_prompt: "The next day has 5 hours of sun. How many cups?"
  options: [10 right, 8 nearest, 9 oneMore, 12 sameJump]
  misconceptions:
    nearest: "The closest past day's answer is repeated"
    oneMore: "One more in is taken as one more out"
    sameJump: "The last jump is repeated, whatever distance it covered"
    tilt: "(build task) the rule still misses some dots"
stage_4_formalization: "guess = w · x"      # w is a weight
```

### Lesson 1.2 · Count the misses
```yaml
module_id: "ai-misses-01"
board: "rule-fit"             # mode 2: miss
target_skill: "A rule is scored by its misses squared and added up, so misses on both sides count and big ones count most."
stage_1_anchoring: "Each gap grows a square of tiles; the squares shrink as the rod swings closer."
stage_2_exploration: { controls: [w (tilt)] }
stage_3_prediction_loop:
  challenge_prompt: "Each gap becomes a square. How many tiles in all?"
  options: [6 right, 0 cancelled, 4 lengths, 16 sumSquared]
  misconceptions:
    cancelled: "Too high and too low make up for each other"
    lengths: "The gaps are added without squaring"
    sumSquared: "The gaps are added first and squared after"
    notLowest: "(build task) another tilt fills fewer tiles"
stage_4_formalization: "cost = (true − guess)² + …"
```

### Lesson 1.3 · Feel for downhill
```yaml
module_id: "ai-downhill-01"
board: "downhill"             # mode 1: feel
target_skill: "The ground under the current setting tells a machine which way to turn its knob, and how far, without seeing the whole valley."
stage_1_anchoring: "A ball in thick fog steps downhill, in shorter and shorter steps, until the ground is level."
stage_2_exploration: { controls: [w (tilt)], note: "a small picture of the rule hangs in the valley and tilts with the ball" }
stage_3_prediction_loop:
  challenge_prompt: "Which step does the ground ask for?"
  answers: [side: left | right, size: short | long]
  misconceptions:
    uphill: "The step goes to the side where the ground rises"
    tooBold: "A long step on nearly level ground"
    tooShy: "A short step on steep ground"
    notLevel: "(build task) the ground still leans where the ball stands"
stage_4_formalization: "step = −slope"      # gradient, gradient descent
```
Simplification: long and short are read from the steepness alone (long from 1.2 on). The lesson's step is exactly
the slope, turned round; its size becomes a choice in 1.4.

### Lesson 1.4 · How big a step?
```yaml
module_id: "ai-step-size-01"
board: "downhill"             # mode 2: rate
target_skill: "The size of each step decides whether learning creeps, settles or climbs out of the valley."
stage_1_anchoring: "Three valleys: one ball shuffles, one lands at the bottom, one leaps out."
stage_2_exploration: { controls: [rate (step size), steps (steps taken)], first: steps }
stage_3_prediction_loop:
  challenge_prompt: "This is the first step. Where is the ball after six?"
  options: [still far up, at the bottom, climbed out]
  misconceptions:
    biggerFaster: "A bigger step always arrives sooner"
    alwaysSettles: "Small steps must be at the bottom by now"
    crossing: "Crossing the bottom is taken for climbing out"
    tooShy: "Steps that cover most of the way are taken for creeping ones"
stage_4_formalization: "new w = w − rate · slope"   # learning rate
```

### Lesson 1.5 · Learn, don't memorise
```yaml
module_id: "ai-memorise-01"
board: "rule-fit"             # mode 3: bend
target_skill: "A rule that hits every known example can fail on new ones, so a machine is tested on examples it never saw."
stage_1_anchoring: "A calm rod passes close to every dot, then writhes to touch them all; new dots land far away."
stage_2_exploration: { controls: [bend (bends), fresh (new days)], first: bend }
stage_3_prediction_loop:
  challenge_prompt: "New days are coming. Which rule will miss them least?"
  options: [one bend, straight or flat, through every dot]
  misconceptions:
    memorised: "Hitting every known dot is taken for the best rule"
    tooStiff: "The calmest rule is picked although the days follow a bend or a climb"
stage_4_formalization: "test cost ≫ training cost"   # overfitting
```
The rules are fitted to the dots by the board itself (`fitRule`), and the bars count real misses.

---

## Chapter 2 · Neurons and layers (planned)
**Used for:** reading post codes, sorting photos, finding a spot on a scan. **Limit:** shown noise, a network still
answers with confidence.

| # | Lesson | Board | The idea | Named misses |
| :-- | :-- | :-- | :-- | :-- |
| 2.1 | Loud and quiet inputs | `neuron` | Each wire has a weight; the lamp adds up what arrives | `unweighted`, `signLost` |
| 2.2 | When a neuron wakes up | `neuron` | A threshold moves the waking point; a squash keeps the light between off and full | `noThreshold`, `unbounded` |
| 2.3 | A neuron draws a line | `neuron-border` | Two inputs and one neuron make one straight border | `otherSide`, `ignoresOne` |
| 2.4 | Two lines beat one | `neuron-border` | Corners no single line can split need a middle layer | `oneIsEnough`, `moreInputs` |
| 2.5 | From strokes to digits | `digit-layers` | Edges make strokes, strokes make a digit | `saysUnsure`, `needsExact` |

Say plainly that the tidy "edges, then strokes" story is a hope, not what every trained network does.

## Chapter 3 · How networks train (planned)
**Used for:** understanding why training takes data, time and electricity, and why two runs differ.

| # | Lesson | Board | The idea | Named misses |
| :-- | :-- | :-- | :-- | :-- |
| 3.1 | Pass the blame back | `blame-chain` | A change travels link by link; the factors multiply | `adds`, `lastOnly` |
| 3.2 | Loud inputs take more blame | `blame-chain` | A wire that carries a lot changes the result most | `equalShare`, `silentToo` |
| 3.3 | Every example gets a vote | `blame-chain` | The average of a batch decides | `loudest`, `lastSeen` |
| 3.4 | Where the ball ends up | `downhill` | Two starts, two valleys | `alwaysLowest`, `startIrrelevant` |

## Chapter 4 · Words and attention (planned)
**Used for:** translation, search and every chatbot.

| # | Lesson | Board | The idea | Named misses |
| :-- | :-- | :-- | :-- | :-- |
| 4.1 | Cut the text | `token-cutter` | Text becomes pieces, not always whole words | `wholeWords`, `letters` |
| 4.2 | Words as arrows | `word-arrows` | Close arrows mean similar things; one step can carry one meaning | `nearestWord`, `wrongWay` |
| 4.3 | Do two arrows agree? | `word-arrows` | Same way high, right angle zero, opposite negative | `lengthOnly`, `angleIgnored` |
| 4.4 | From scores to shares | `attention` | Scores become shares that add up to one | `proportional`, `winnerTakesAll` |
| 4.5 | Words look at each other | `attention` | A word leans another way in another sentence, and may not look ahead | `neighbour`, `peeks`, `fixedMeaning` |
| 4.6 | Where facts live | `word-arrows` | A question, a threshold and an answer added to the arrow | `halfMatch`, `replaces` |

Say that real models use thousands of directions, and that what one attention head does here is a simplification.

## Chapter 5 · Large language models (planned)
**Used for:** writing, coding and summarising with help. **Limit:** a likely sentence is not a true one.

| # | Lesson | Board | The idea | Named misses |
| :-- | :-- | :-- | :-- | :-- |
| 5.1 | Guess the next word | `next-word` | Every word gets a chance; the text before it moves the chances | `looksUp`, `ignoresContext` |
| 5.2 | Safe or surprising | `next-word` | One dial flattens or sharpens the chances | `changesOrder`, `alwaysTop` |
| 5.3 | One word at a time | `next-word` | Each word goes back in; only so much text fits | `plansAhead`, `remembersAll` |
| 5.4 | Learn by hiding words, then by feedback | `next-word` | The true next word goes up a little; then people's choices steer it | `storesText`, `oneReading`, `sameGoal` |
| 5.5 | Sure and wrong | `next-word` | Sounding sure is not being right; pick the jobs that fit | `sureIsTrue`, `knowsItsLimits` |
