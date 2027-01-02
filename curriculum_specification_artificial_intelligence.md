# Artificial Intelligence Curriculum Specification
**Architecture reference:** `intuitive_interactive_learning.md` (the bible)
**Course id:** `artificial-intelligence` · **Domain:** `software`
**Boards:** `rule-fit`, `downhill`, `neuron`, `neuron-border`, `digit-layers`, `blame-chain`, `twin-valleys`, `token-cutter`, `word-arrows`, `attention` (built); `next-word` (planned)
**Content:** `apps/api/src/content/ai.ts`, `ai-neurons.ts`, `ai-training.ts` and `ai-attention.ts` (chapters 1 to 4, published); each header is its board contract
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
   `content.test.ts` checks every published lesson for this.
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
| 2 | Neurons and layers | *Simple parts, stacked, recognise messy things.* | 5 | `neuron`, `neuron-border`, `digit-layers` | **Published** |
| 3 | How networks train | *One miss tells every knob which way to turn.* | 4 | `blame-chain`, `twin-valleys` | **Published** |
| 4 | Words and attention | *Words look at each other to find their meaning.* | 6 | `token-cutter`, `word-arrows`, `attention` | **Published** |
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

## Chapter 2 · Neurons and layers
**Tagline:** *Simple parts, stacked, recognise messy things.*
**Story:** the lamp over the lemonade stand. It lights on days worth opening; sun and a day off push, rain holds back.
**Used for:** reading post codes, sorting photos, finding a spot on a scan. **Limit:** shown noise, a network still
answers with confidence (2.5).

A lamp that is off is an empty ring, one that is lit is filled **and** has rays, so it reads in both themes and in grey.
A wire that pushes ends in an arrowhead, one that holds back in a flat end.

### Lesson 2.1 · Loud and quiet inputs
```yaml
module_id: "ai-inputs-01"
board: "neuron"               # mode 1: add
target_skill: "A neuron multiplies each input by its own weight, which can be negative, and adds the results up."
stage_1_anchoring: "Sun, a day off, then rain send a pulse to one lamp; thick wires brighten it, the rain dims it."
stage_2_exploration: { controls: [w1 (sun's wire), x3 (rain)], first: w1 }
stage_3_prediction_loop:
  challenge_prompt: "All three inputs are on. How much reaches the lamp?"
  misconceptions:
    unweighted: "Lit inputs are counted, whatever their wires"
    signLost: "A wire that holds back is added as a push"
    offToo: "The wire of an input that is off is added too"
stage_4_formalization: "sum = w·x + w·x + w·x"   # weight
```

### Lesson 2.2 · When a neuron wakes up
```yaml
module_id: "ai-threshold-01"
board: "neuron"               # mode 2: wake
target_skill: "A neuron stays off until enough arrives, then turns on, and its output never leaves the range from off to full."
stage_1_anchoring: "A post slides along the floor under a lamp. Nothing, nothing, then it comes on, and stays just as bright."
stage_2_exploration: { controls: [t (wakes at), x (input)], first: x }
stage_3_prediction_loop:
  challenge_prompt: "A little more arrives. What does the lamp do?"
  options: "off lamp: stays off, gets brighter, wakes up; lit lamp: stays as bright, gets brighter, goes off"
  misconceptions:
    noThreshold: "Any extra input is expected to add light"
    asleep: "The push past the waking point is missed"
    unbounded: "A full lamp is expected to get brighter still"
    overload: "Too much input is expected to put the lamp out"
stage_4_formalization: "light = squash(x + b)"   # bias
```

### Lesson 2.3 · A neuron draws a line
```yaml
module_id: "ai-border-01"
board: "neuron-border"        # mode 1: one
target_skill: "A neuron with two inputs splits the plane with one straight border, and both inputs decide where a point falls."
stage_1_anchoring: "A line swings in over filled and hollow dots until every filled one lies on its hatched side."
stage_2_exploration: { controls: [turn, shift], first: turn }
stage_3_prediction_loop:
  challenge_prompt: "Which of the three days lights this lamp?"
  misconceptions:
    ignoresOne: "The day that leads on one input is picked"
    otherSide: "A day behind the border is picked"
stage_4_formalization: "w₁ · x + w₂ · y > t"
```

### Lesson 2.4 · Two lines beat one
```yaml
module_id: "ai-layers-01"
board: "neuron-border"        # mode 2: layer
target_skill: "Patterns no single line can split need a middle layer: each neuron in it draws a line, and the next neuron combines them."
stage_1_anchoring: "One line leaves half the dots wrong. A second arrives, and only the strip between them stays hatched."
stage_2_exploration: { controls: [a (first border), b (second border)], first: a }
stage_3_prediction_loop:
  challenge_prompt: "Filled days should light the lamp. How many borders will do?"
  misconceptions:
    oneIsEnough: "A single straight cut is expected to manage"
    louder: "Louder wires are expected to bend the border"
    tooMany: "A second border is asked for where one will do"
    hopeless: "A cut that exists is not seen"
stage_4_formalization: "x, y → h₁, h₂ → light"   # hidden layer
```
A test searches every direction and shift: no single border splits the sets that ask for two.

### Lesson 2.5 · From strokes to digits
```yaml
module_id: "ai-digits-01"
board: "digit-layers"
target_skill: "Stacked layers turn dots into strokes and strokes into a digit, and the network names one even when shown noise."
stage_1_anchoring: "The dots of a digit light up, then the strokes they hold, then one digit on the right."
stage_2_exploration: { controls: [digit, rub (dots rubbed out)], first: digit }
stage_3_prediction_loop:
  challenge_prompt: "These dots are random. What will the network answer?"
  options: "the answer, the digit closest behind it, not sure"
  misconceptions:
    saysUnsure: "The network is expected to notice that it is shown noise"
    needsExact: "A damaged digit is expected to stop it"
    otherStrokes: "The digit that shares fewer of the lit strokes is picked"
stage_4_formalization: "answer = f₂(f₁(x))"   # layers
```
The board is a real, small network: every bar is worked out from the dots, for noise too. Its strokes are set by hand,
and Stage 4 says so. The tidy "edges, then strokes" story is a hope, not what every trained network does.

---

## Chapter 3 · How networks train
**Tagline:** *One miss tells every knob which way to turn.*
**Story:** the network from chapter 2 misses. The miss is traced back through the links, shared out over the wires,
averaged over the examples, and rolled down to a valley.
**Used for:** knowing why training takes data, time and electricity. **Limit:** two runs end in different places (3.4).

A link's factor and an example's request are given, so they are emerald; what the machine changes is violet. The two
balls differ by filled and hollow, never by colour alone.

### Lesson 3.1 · Pass the blame back
```yaml
module_id: "ai-blame-01"
board: "blame-chain"          # mode 1: chain
target_skill: "A small change to an early knob reaches the miss through every link between them, and the links' factors multiply."
stage_1_anchoring: "A knob turns a little. The arrow at the next stop is taller, and the one over the miss taller still."
stage_2_exploration: { controls: [n (turn), f2 (second link)], first: n }
stage_3_prediction_loop:
  challenge_prompt: "The knob turns by 1. How far does the miss move?"
  misconceptions:
    adds: "The links' factors are added"
    lastOnly: "Only the link before the miss is counted"
stage_4_formalization: "slope = link₁ · link₂"   # backpropagation
```

### Lesson 3.2 · Loud inputs take more blame
```yaml
module_id: "ai-share-01"
board: "blame-chain"          # mode 2: share
target_skill: "A wire's share of the correction is the gap times what its input carried, so a silent input's wire does not change."
stage_1_anchoring: "A lamp is too dim. An arrow grows on each wire: long where the input is full, none where it is empty."
stage_2_exploration: { controls: [x1 (top input), gap], first: x1 }
stage_3_prediction_loop:
  challenge_prompt: "The lamp is too dim. Which wire should change most?"
  misconceptions:
    equalShare: "All wires are expected to change alike"
    silentToo: "The wire of a silent input is changed"
    thickest: "A thick wire is taken for a loud input"
stage_4_formalization: "change = rate · gap · x"
```
In every task the thickest wire carries a quiet input, so weight and input cannot be confused by luck.

### Lesson 3.3 · Every example gets a vote
```yaml
module_id: "ai-votes-01"
board: "blame-chain"          # mode 3: votes
target_skill: "Each example asks for its own change to a knob, and the knob follows the average of their requests."
stage_1_anchoring: "One arrow pulls a knob far to the right. More arrive, some to the left, and the knob settles between."
stage_2_exploration: { controls: [count (votes), v1 (first vote)], first: count }
stage_3_prediction_loop:
  challenge_prompt: "Three examples vote. Where does the knob go?"
  misconceptions:
    loudest: "The biggest vote is followed"
    lastSeen: "The last vote is followed"
    summed: "The votes are added but not shared out"
stage_4_formalization: "step = average(v₁, v₂, v₃)"   # stochastic gradient descent
```

### Lesson 3.4 · Where the ball ends up
```yaml
module_id: "ai-valleys-01"
board: "twin-valleys"
target_skill: "Stepping downhill ends in the valley on the start's side of the hill, which need not be the deepest one."
stage_1_anchoring: "Two balls on two slopes of the same land, a hill between them. Each comes to rest in its own valley."
stage_2_exploration: { controls: [steps, at (start)], first: steps }
stage_3_prediction_loop:
  challenge_prompt: "Both balls roll downhill. Where do they end?"
  misconceptions:
    alwaysLowest: "The ball is expected to find the deepest valley"
    alwaysApart: "Two starts are expected to mean two ends"
    startIrrelevant: "The start is ignored"
stage_4_formalization: "w₀ → local minimum"
```
It has its own board because `downhill` has one valley, and its fog and step sizes would only distract here.

## Chapter 4 · Words and attention
**Tagline:** *Words look at each other to find their meaning.*
**Story:** one sentence on its way through a language model: cut into pieces, turned into arrows, compared, blended and
topped up with facts.
**Used for:** translation, search and every chatbot. **Limit:** the cuts and the facts are only what was learnt: an
unknown word falls apart into letters (4.1), and a fact can be missing or wrong.

Words that go in are blue; what was learnt (known pieces, steps, borders, facts) is violet; results are ink. The words
on the boards are English examples in every app language, like the lessons themselves. Real models use thousands of
directions where the boards draw two, learn their own scores, and run many looks side by side, most of them hard to
read. The chapter's text says the first; the scores here are set by hand.

### Lesson 4.1 · Cut the text
```yaml
module_id: "ai-tokens-01"
board: "token-cutter"        
target_skill: "A machine cuts text into the pieces it knows, which can be whole words, parts of words or single letters."
stage_1_anchoring: "Cuts run through two strips of dots and leave pieces of uneven length."
stage_2_exploration: { controls: [known (pieces on the shelf), sample (text)], first: known }
stage_3_prediction_loop:
  challenge_prompt: "How many pieces does the machine cut here?"
  misconceptions:
    wholeWords: "Words are counted"
    letters: "Letters are counted"
stage_4_formalization: "text → tokens"   # tokens
```
The board always takes the longest known piece from the left. Real cutters merge pieces in the order they learnt them,
which mostly ends the same way.

### Lesson 4.2 · Words as arrows
```yaml
module_id: "ai-words-01"
board: "word-arrows"          # mode 1: step
target_skill: "Words get places where nearness means likeness, and one step can carry the same change of meaning from word to word."
stage_1_anchoring: "The same arrow fits from one dot, a second and a third."
stage_2_exploration: { controls: [turn (step), from (start word)], first: turn }
stage_3_prediction_loop:
  challenge_prompt: "Take the same step from the ringed word. Where do you land?"
  misconceptions:
    wrongWay: "The step is taken backwards"
    nearestWord: "The closest word is taken"
    samePair: "The drawn step's own end is taken"
stage_4_formalization: "city ≈ town + step"   # embedding
```
The answer lies close to where the step ends, never exactly on it, as in real models.

### Lesson 4.3 · Do two arrows agree?
```yaml
module_id: "ai-agree-01"
board: "word-arrows"          # mode 2: agree
target_skill: "Two arrows score high when they point the same way, zero at a right angle, and below zero when they point apart."
stage_1_anchoring: "One arrow swings away from another; its shadow shrinks to nothing, then grows backwards."
stage_2_exploration: { controls: [x (across), y (up)], first: x }
stage_3_prediction_loop:
  challenge_prompt: "Which arrow agrees most with the thick one?"
  misconceptions:
    lengthOnly: "The longest arrow is taken"
    angleIgnored: "Direction is ignored"
stage_4_formalization: "score = a · b"   # dot product
```
In every task the longest arrow is not the best one.

### Lesson 4.4 · From scores to shares
```yaml
module_id: "ai-shares-01"
board: "attention"            # mode 1: shares
target_skill: "Scores become shares that add up to one whole, and a small lead in score becomes a large lead in share."
stage_1_anchoring: "Three rows of dots, each one shorter; beside them the first bar runs far ahead."
stage_2_exploration: { controls: [s1 (first score), s2 (second score)], first: s1 }
stage_3_prediction_loop:
  challenge_prompt: "What share does the highest score get?"
  misconceptions:
    proportional: "The whole is split by the points themselves"
    winnerTakesAll: "The highest score is given everything"
    equalShare: "The whole is split evenly"
    offTarget: "The bar misses the mark (the task to set a score)"
stage_4_formalization: "share = softmax(score)"   # softmax
```

### Lesson 4.5 · Words look at each other
```yaml
module_id: "ai-look-01"
board: "attention"            # mode 2: look
target_skill: "A word shares its look out over the words before it, and the ones that matter most turn its meaning."
stage_1_anchoring: "Lines run from one word to those before it, one far thicker, and its arrow tips over."
stage_2_exploration: { controls: [who (word that looks), sentence], first: who }
stage_3_prediction_loop:
  challenge_prompt: "Which word does the framed one look at most?"
  misconceptions:
    neighbour: "The word just before is taken"
    peeks: "A later word is taken"
    fixedMeaning: "The word is taken to need no other"
stage_4_formalization: "new = word + share · clue"   # attention, transformer
```
Looking back only is how models that write work; models that only read may look both ways.

### Lesson 4.6 · Where facts live
```yaml
module_id: "ai-facts-01"
board: "word-arrows"          # mode 3: fact
target_skill: "A fact can be stored as a question with a border: an arrow that crosses it gets the answer added."
stage_1_anchoring: "An arrow crosses into a hatched corner and a second one joins on at its tip."
stage_2_exploration: { controls: [x (first name), y (surname)], first: x }
stage_3_prediction_loop:
  challenge_prompt: "What happens to this name's arrow?"
  misconceptions:
    halfMatch: "One part of the name is thought to be enough"
    replaces: "The fact is thought to take the word's place"
    passesOver: "The border is not noticed"
stage_4_formalization: "out = word + fact"   # neurons that hold facts
```
How models store facts is still being studied, so the lesson says "seem to".

## Chapter 5 · Large language models (planned)
**Used for:** writing, coding and summarising with help. **Limit:** a likely sentence is not a true one.

| # | Lesson | Board | The idea | Named misses |
| :-- | :-- | :-- | :-- | :-- |
| 5.1 | Guess the next word | `next-word` | Every word gets a chance; the text before it moves the chances | `looksUp`, `ignoresContext` |
| 5.2 | Safe or surprising | `next-word` | One dial flattens or sharpens the chances | `changesOrder`, `alwaysTop` |
| 5.3 | One word at a time | `next-word` | Each word goes back in; only so much text fits | `plansAhead`, `remembersAll` |
| 5.4 | Learn by hiding words, then by feedback | `next-word` | The true next word goes up a little; then people's choices steer it | `storesText`, `oneReading`, `sameGoal` |
| 5.5 | Sure and wrong | `next-word` | Sounding sure is not being right; pick the jobs that fit | `sureIsTrue`, `knowsItsLimits` |
