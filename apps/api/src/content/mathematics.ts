import type { LearningChapterInput, LearningModuleInput, LearningTrackInput } from "@versado/validation";
import { squareOfASum } from "./square-of-a-sum";

/**
 * Course (track): Mathematics. Chapter: Algebra through Geometry.
 * Visual and experimental first — every algebraic idea is anchored in a shape or a
 * coordinate plane the learner manipulates before seeing any notation.
 * Each module follows the YAML template in intuitive_interactive_learning.md §3.
 * Linear functions are taught in isolated blocks first (m alone, then c alone),
 * then combined, then practised with fading help (guided → assisted → autonomous).
 * Quadratics follow the same path: a alone, then the vertex (h, k), then the general form,
 * where b is read as the curve's lean at the crossing (the slope from the linear modules).
 */
export const mathTrack: LearningTrackInput = {
  id: "mathematics",
  domain: "mathematics",
  title: "Mathematics",
  subtitle: "Learn mathematics by seeing, moving and predicting.",
  description:
    "Build intuition for algebra with shapes and the coordinate plane: areas become products, squares reveal identities, and equations become lines that meet.",
  icon: "Shapes",
  colorToken: "blue",
  position: 0,
  status: "published",
};

export const algebraChapter: LearningChapterInput = {
  id: "math-algebra",
  trackId: "mathematics",
  position: 0,
  title: "Algebra",
  subtitle: "Algebra through geometry: see it, move it, predict it — then write it.",
  description: "Build algebraic intuition through shapes and the coordinate plane.",
  status: "published",
};

export const algebraModules: LearningModuleInput[] = [
  {
    id: "math-area-product-01",
    trackId: "mathematics",
    chapterId: "math-algebra",
    position: 0,
    title: "Multiplying is area",
    interactive: "area-product",
    estimatedMinutes: 3,
    status: "published",
    spec: {
      targetSkill: "A product a·b is the number of unit tiles in an a-by-b rectangle.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A rectangle grows from a single tile; columns and rows fill in until the shape is tiled.",
        caption: "A rectangle grows, tile by tile.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Width", colorToken: "blue" },
          { label: "Height", colorToken: "emerald" },
        ],
      },
      stage2Exploration: {
        prompt: "Stretch the sides. Watch the tiles fill in.",
        controls: [
          {
            controlType: "slider",
            variableName: "a",
            label: "Width",
            min: 1,
            max: 10,
            step: 1,
            initial: 3,
            colorToken: "blue",
            visualSignaling: "New columns flash blue as they appear",
          },
          {
            controlType: "slider",
            variableName: "b",
            label: "Height",
            min: 1,
            max: 8,
            step: 1,
            initial: 2,
            colorToken: "emerald",
            visualSignaling: "New rows flash emerald as they appear",
          },
        ],
        spatialContiguityRules: [
          "Width value sits on the bottom edge",
          "Height value sits on the left edge",
          "Tile count sits inside the rectangle",
        ],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Width is 6. Set the height for 24 tiles.",
        userAction: "Adjust the height with the width locked at 6, then reveal",
        target: { a: 6, area: 24 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "The highlighted rows show the tiles you are missing or have extra.",
          onSuccess: "Exactly 24 tiles: 6 columns, 4 rows.",
        },
      },
      stage4Formalization: {
        formalExpression: "a · b = area",
        caption: "Multiplying counts the tiles of a rectangle.",
        colorMapping: [
          { symbol: "a", matchesVisual: "Width (columns)", colorToken: "blue" },
          { symbol: "b", matchesVisual: "Height (rows)", colorToken: "emerald" },
          { symbol: "area", matchesVisual: "Tiles inside", colorToken: "ink" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Width locked at 3; find the height for 21 tiles.",
        spacedReviewPrompt: "Width is 3. Set the height for 21 tiles.",
        reviewOnSuccess: "Exactly 21 tiles: 3 columns, 7 rows.",
        reviewTarget: { a: 3, area: 21 },
        reviewVariants: [
          { prompt: "Width is 9. Set the height for 45 tiles.", target: { a: 9, area: 45 }, onSuccess: "Exactly 45 tiles: 9 columns, 5 rows." },
          { prompt: "Width is 4. Set the height for 28 tiles.", target: { a: 4, area: 28 }, onSuccess: "Exactly 28 tiles: 4 columns, 7 rows." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch the rows fill: 3 columns, 5 rows, 15 tiles.", fade: "guided", target: { a: 3, area: 15 }, presetControls: [] },
          { prompt: "Width is set at 7. Find the height for 21 tiles.", fade: "assisted", target: { a: 7, area: 21 }, presetControls: ["a"] },
          { prompt: "On your own: set both sides for 30 tiles.", fade: "autonomous", target: { area: 30 }, presetControls: [] },
        ],
      },
    },
  },
  squareOfASum,
  {
    id: "math-factoring-01",
    trackId: "mathematics",
    chapterId: "math-algebra",
    position: 2,
    title: "Factoring is un-multiplying",
    // `algebra-tiles`: the same tiles loose in a pile (the sum) and laid in a rectangle (the product).
    // Positive extras only (1–5); p and q in either order are the same rectangle.
    interactive: "algebra-tiles",
    estimatedMinutes: 5,
    status: "published",
    spec: {
      targetSkill:
        "Factoring finds the two sides of the rectangle a set of tiles already makes: strips add the extras, small tiles multiply them.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "One big square, a few long strips and some small tiles lie scattered on the pegs, then slide together into a single rectangle whose two edges light up.",
        caption: "Loose pieces, one rectangle.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Big square", colorToken: "blue" },
          { label: "Long strip", colorToken: "ink" },
          { label: "Small tile", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Stretch each side. Count the strips and small tiles.",
        controls: [
          {
            controlType: "slider",
            variableName: "p",
            label: "Right extra",
            min: 1,
            max: 5,
            step: 1,
            initial: 2,
            colorToken: "emerald",
            visualSignaling: "A column of strips and small tiles grows on the right edge",
          },
          {
            controlType: "slider",
            variableName: "q",
            label: "Top extra",
            min: 1,
            max: 5,
            step: 1,
            initial: 3,
            colorToken: "violet",
            visualSignaling: "A row of strips and small tiles grows on the top edge",
          },
        ],
        spatialContiguityRules: [
          "Each side's extra is written on the edge it lengthens",
          "The loose pile shows the same tiles, each kind counted right under it",
        ],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Set both sides so every loose tile fits.",
        userAction:
          "Given 1 big square, 5 strips and 6 small tiles, set both side extras so every tile fits, then reveal",
        // The pile holds p + q strips and p·q small tiles; p and q in either order are correct.
        target: { p: 2, q: 3 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Dashed places have no tile to fill them; loose tiles found no place.",
          onSuccess: "Extras 2 and 3: they add to 5 strips and multiply to 6 tiles.",
          byKind: {
            swapped: "The other way round: extras add up to the strips and multiply to the tiles.",
            stripsOnly: "Every strip fits, but your corner holds a different number of small tiles.",
            tilesOnly: "The corner fits, but your sides use a different number of strips.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "x² + 5x + 6 = (x + 2)(x + 3)",
        caption: "Factoring reads off the sides of the rectangle the tiles make.",
        colorMapping: [
          { symbol: "x²", matchesVisual: "Big square", colorToken: "blue" },
          { symbol: "5x", matchesVisual: "Five long strips", colorToken: "ink" },
          { symbol: "6", matchesVisual: "Six small tiles", colorToken: "ink" },
          { symbol: "+ 2", matchesVisual: "Right side extra", colorToken: "emerald" },
          { symbol: "+ 3", matchesVisual: "Top side extra", colorToken: "violet" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Mix with the square of a sum: some tile sets make a square, most make a rectangle.",
        spacedReviewPrompt: "Build one rectangle: 7 strips, 12 small tiles.",
        reviewOnSuccess: "Extras 3 and 4: they add to 7 strips and multiply to 12 tiles.",
        reviewTarget: { p: 3, q: 4 },
        reviewVariants: [
          { prompt: "Build one rectangle: 8 strips, 15 small tiles.", target: { p: 3, q: 5 }, onSuccess: "Extras 3 and 5: they add to 8 strips and multiply to 15 tiles." },
          { prompt: "Build one rectangle: 6 strips, 5 small tiles.", target: { p: 1, q: 5 }, onSuccess: "Extras 1 and 5: they add to 6 strips and multiply to 5 tiles." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          {
            prompt: "Watch: 2 and 4 add to 6 strips, multiply to 8.",
            fade: "guided",
            target: { p: 2, q: 4 },
            presetControls: [],
          },
          { prompt: "One side is set. Find the other.", fade: "assisted", target: { p: 5, q: 2 }, presetControls: ["p"] },
          {
            // Five strips again, as in the lesson, but another corner; 2 and 2 also make four tiles.
            prompt: "On your own: 5 strips, 4 small tiles.",
            fade: "autonomous",
            target: { p: 1, q: 4 },
            presetControls: [],
          },
        ],
      },
    },
  },
  {
    id: "math-linear-slope-01",
    trackId: "mathematics",
    chapterId: "math-algebra",
    position: 3,
    title: "Steepness and direction",
    interactive: "slope-intercept",
    estimatedMinutes: 3,
    status: "published",
    spec: {
      targetSkill: "m sets how steep a line is, and its sign sets whether it rises or falls.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 1, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A line pinned at the origin swings like a lever: steep uphill, flatter, flat, then downhill.",
        caption: "One pin, one lever: uphill, flat, downhill.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Climb per step", colorToken: "emerald" },
          { label: "The line", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Drag m past zero. Watch the line turn downhill.",
        controls: [
          {
            controlType: "slider",
            variableName: "m",
            label: "m",
            min: -3,
            max: 3,
            step: 0.5,
            initial: 1,
            colorToken: "emerald",
            visualSignaling: "The step bar flips below the line when m turns negative",
          },
        ],
        fixed: { c: 0 },
        spatialContiguityRules: [
          "The value of m sits on the step bar",
          "The direction arrow sits at the line's right end",
        ],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Tilt the line through the ringed point.",
        userAction: "Set m so the line passes the target point, then reveal",
        target: { x1: 0, y1: 0, x2: 2, y2: -3 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "The dashed gap shows how far the point is from your line.",
          onSuccess: "Down 3 over 2 steps: m is −1.5.",
          onSignError: "Your line tilts the opposite way. Flip the sign of m.",
          // signUp / signDown name the way the target needs; the lesson falls, its review climbs.
          byKind: {
            signUp: "Your line falls to the right. The ring is above the origin. Try a positive slope.",
            signDown: "Your line climbs to the right. The ring is below the origin. Try a negative slope.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "y = m·x",
        caption: "The size of m is steepness; its sign is direction.",
        colorMapping: [
          { symbol: "m", matchesVisual: "Climb per step (sign = direction)", colorToken: "emerald" },
          { symbol: "x", matchesVisual: "Steps to the right", colorToken: "blue" },
          { symbol: "y", matchesVisual: "Height of the line", colorToken: "ink" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Now the point is uphill: the sign must flip back.",
        spacedReviewPrompt: "Tilt the line through the ringed point.",
        reviewOnSuccess: "Up 3 over 2 steps: m is 1.5.",
        reviewTarget: { x1: 0, y1: 0, x2: 2, y2: 3 },
        reviewVariants: [
          { prompt: "Tilt the line through the ringed point.", target: { x1: 0, y1: 0, x2: 2, y2: -4 }, onSuccess: "Down 4 over 2 steps: m is −2." },
          { prompt: "Tilt the line through the ringed point.", target: { x1: 0, y1: 0, x2: 2, y2: 2 }, onSuccess: "Up 2 over 2 steps: m is 1." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch: 4 up over 2 steps is 2 up per step.", fade: "guided", target: { x1: 0, y1: 0, x2: 2, y2: 4 }, presetControls: [] },
          { prompt: "An extra ring marks one step out. Tilt the line.", fade: "assisted", target: { x1: 1, y1: -1, x2: 3, y2: -3 }, presetControls: ["x1"] },
          { prompt: "On your own: tilt the line through the ring.", fade: "autonomous", target: { x1: 0, y1: 0, x2: 2, y2: 1 }, presetControls: [] },
        ],
      },
    },
  },
  {
    id: "math-linear-intercept-01",
    trackId: "mathematics",
    chapterId: "math-algebra",
    position: 4,
    title: "Where the line starts",
    interactive: "slope-intercept",
    estimatedMinutes: 3,
    status: "published",
    spec: {
      targetSkill: "c slides the whole line up or down without changing its tilt.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 1, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A tilted line glides up and down like a shelf on a rail; its angle never changes.",
        caption: "Same tilt, sliding up and down.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Start height", colorToken: "violet" },
          { label: "The line", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Slide c. The tilt stays; only the start moves.",
        controls: [
          {
            controlType: "slider",
            variableName: "c",
            label: "c",
            min: -2,
            max: 5,
            step: 1,
            initial: 0,
            colorToken: "violet",
            visualSignaling: "The start point on the vertical axis moves with the line",
          },
        ],
        fixed: { m: 1 },
        spatialContiguityRules: ["The value of c sits beside the start point on the vertical axis"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Slide the line onto both ringed points.",
        userAction: "Set c with the tilt fixed, then reveal",
        target: { x1: 2, y1: 5, x2: 3, y2: 6 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "The dashed gaps show how far to slide the line.",
          onSuccess: "Same tilt, lifted to start at 3.",
        },
      },
      stage4Formalization: {
        formalExpression: "y = x + c",
        caption: "c is the height where the line crosses the vertical axis.",
        colorMapping: [
          { symbol: "c", matchesVisual: "Start height (x = 0)", colorToken: "violet" },
          { symbol: "x", matchesVisual: "Steps to the right", colorToken: "blue" },
          { symbol: "y", matchesVisual: "Height of the line", colorToken: "ink" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Now the line has to start below zero.",
        spacedReviewPrompt: "Slide the line onto both ringed points.",
        reviewOnSuccess: "Same tilt, lowered to start at −2.",
        reviewTarget: { x1: 1, y1: -1, x2: 2, y2: 0 },
        reviewVariants: [
          { prompt: "Slide the line onto both ringed points.", target: { x1: 1, y1: 3, x2: 3, y2: 5 }, onSuccess: "Same tilt, raised to start at 2." },
          { prompt: "Slide the line onto both ringed points.", target: { x1: 2, y1: 1, x2: 4, y2: 3 }, onSuccess: "Same tilt, lowered to start at −1." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch the line slide up without changing its tilt.", fade: "guided", target: { x1: 1, y1: 5, x2: 2, y2: 6 }, presetControls: [] },
          { prompt: "One ring marks the start. Slide the line there.", fade: "assisted", target: { x1: 0, y1: 1, x2: 2, y2: 3 }, presetControls: ["x1"] },
          { prompt: "On your own: slide the line. No ring marks the start.", fade: "autonomous", target: { x1: 3, y1: 2, x2: 4, y2: 3 }, presetControls: [] },
        ],
      },
    },
  },
  {
    id: "math-slope-intercept-01",
    trackId: "mathematics",
    chapterId: "math-algebra",
    position: 5,
    title: "Putting m and c together",
    interactive: "slope-intercept",
    estimatedMinutes: 5,
    status: "published",
    spec: {
      targetSkill: "Any straight line is y = m·x + c: m tilts it, c lifts it.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A point walks right across a grid, climbing the same amount at every step and leaving a straight trail.",
        caption: "Same climb at every step makes a straight path.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Climb per step", colorToken: "emerald" },
          { label: "Start height", colorToken: "violet" },
        ],
      },
      stage2Exploration: {
        prompt: "Tilt with m, lift with c. Try a falling line.",
        controls: [
          {
            controlType: "slider",
            variableName: "m",
            label: "m",
            min: -3,
            max: 3,
            step: 0.5,
            initial: 1,
            colorToken: "emerald",
            visualSignaling: "The step bar redraws with each tilt and flips when m is negative",
          },
          {
            controlType: "slider",
            variableName: "c",
            label: "c",
            min: -2,
            max: 5,
            step: 1,
            initial: 0,
            colorToken: "violet",
            visualSignaling: "The start point on the vertical axis moves with the line",
          },
        ],
        spatialContiguityRules: [
          "The value of m sits on the step bar",
          "The value of c sits on the vertical axis crossing",
        ],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Set the line through both ringed points.",
        userAction: "Adjust m and c, then reveal",
        target: { x1: 0, y1: 1, x2: 2, y2: 5 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Dashed gaps show how far each point sits from your line.",
          onSuccess: "Up 4 over 2 steps: m is 2, starting at 1.",
          onSignError: "Your line and the points slope opposite ways. Flip the sign of m.",
        },
      },
      stage4Formalization: {
        formalExpression: "y = m·x + c",
        caption: "m is the climb per step; c is where the line starts.",
        colorMapping: [
          { symbol: "m", matchesVisual: "Climb per step", colorToken: "emerald" },
          { symbol: "c", matchesVisual: "Start height", colorToken: "violet" },
          { symbol: "x", matchesVisual: "Steps to the right", colorToken: "blue" },
          { symbol: "y", matchesVisual: "Height of the line", colorToken: "ink" },
        ],
      },
      practice: {
        items: [
          {
            prompt: "Watch: rise over run gives m; the start gives c.",
            fade: "guided",
            target: { x1: 0, y1: -1, x2: 2, y2: 3 },
            presetControls: [],
          },
          {
            prompt: "c is set for you. Find the m that fits.",
            fade: "assisted",
            target: { x1: 0, y1: 4, x2: 2, y2: 0 },
            presetControls: ["c"],
          },
          {
            prompt: "On your own: set m and c for both points.",
            fade: "autonomous",
            target: { x1: 1, y1: 1, x2: 2, y2: -1 },
            presetControls: [],
          },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Points that fall left to right need a negative m.",
        spacedReviewPrompt: "Set the line through both ringed points.",
        reviewOnSuccess: "Down 4 over 2 steps: m is −2, starting at 4.",
        reviewTarget: { x1: 0, y1: 4, x2: 2, y2: 0 },
        reviewVariants: [
          { prompt: "Set the line through both ringed points.", target: { x1: 0, y1: -2, x2: 2, y2: 4 }, onSuccess: "Up 6 over 2 steps: m is 3, starting at −2." },
          { prompt: "Set the line through both ringed points.", target: { x1: 1, y1: 4, x2: 3, y2: 2 }, onSuccess: "Down 2 over 2 steps: m is −1, starting at 5." },
        ],
        reviewIntervalsDays: [1, 7],
      },
    },
  },
  {
    id: "math-linear-inequality-01",
    trackId: "mathematics",
    chapterId: "math-algebra",
    position: 6,
    title: "Inequalities are regions",
    // `line-region`: one test point compared with a line, then a whole side shaded.
    // Targets: side 1 = above, -1 = below; edge 1 = the line counts (solid), 0 = left out (dashed).
    interactive: "line-region",
    estimatedMinutes: 5,
    status: "published",
    spec: {
      targetSkill:
        "An inequality is a whole side of a line: every point there is higher (or lower) than the line at its own x.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A line is laid across a field of pegs; as it tilts, the pegs above it turn solid and the pegs below stay plain.",
        caption: "A line splits the plane into two sides.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "The line", colorToken: "ink" },
          { label: "Pegs above", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Drag the point above, below and onto the line.",
        controls: [
          {
            controlType: "drag_handle",
            variableName: "px",
            label: "Across",
            min: -4,
            max: 4,
            step: 1,
            initial: -2,
            colorToken: "blue",
            visualSignaling: "A vertical gap from the point to the line follows the point",
          },
          {
            controlType: "drag_handle",
            variableName: "py",
            label: "Height",
            min: -4,
            max: 5,
            step: 1,
            initial: 3,
            colorToken: "emerald",
            visualSignaling: "The gap arrow turns dark and solid above the line, mute and dashed below; a ring marks level",
          },
        ],
        // Building block: a gentle rising line first; the prediction uses a steeper one.
        fixed: { m: 1, c: 1 },
        spatialContiguityRules: [
          "The point's height and the line's height at the same x sit at the two ends of the gap",
          "Every peg tested keeps its result: filled above, hollow below, ringed on the line",
        ],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Shade where points sit lower than the line, never level with it.",
        userAction: "Pick the side to shade and whether the line itself counts, then reveal three test points",
        // The line rises, so "lower" is to the right: reading "less" as "left" picks the wrong side.
        target: { m: 2, c: -1, side: -1, edge: 0 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "The dashed gaps show your points sit on the other side of the line.",
          onSuccess: "Every point below is lower than the line straight above it.",
          byKind: {
            leftRight: "Higher and lower are read straight up and down, not left and right.",
            edgeIn: "Points on the line are level with it: here the line stays out.",
            edgeOut: "Points on the line count too here: keep the line in.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "y < 2x − 1",
        caption: "An inequality is a whole region. Dashed: the line is left out.",
        colorMapping: [
          { symbol: "y", matchesVisual: "The point's height", colorToken: "emerald" },
          { symbol: "2x − 1", matchesVisual: "The line's height at the same x", colorToken: "ink" },
          { symbol: "<", matchesVisual: "The shaded side below the line", colorToken: "ink" },
        ],
      },
      practice: {
        items: [
          {
            prompt: "Watch: y ≥ −x + 2 keeps its line.",
            fade: "guided",
            target: { m: -1, c: 2, side: 1, edge: 1 },
            presetControls: [],
          },
          {
            prompt: "The line counts. Shade y ≤ 2x − 2.",
            fade: "assisted",
            target: { m: 2, c: -2, side: -1, edge: 1 },
            presetControls: ["edge"],
          },
          {
            prompt: "On your own: shade y > −2x + 1.",
            fade: "autonomous",
            target: { m: -2, c: 1, side: 1, edge: 0 },
            presetControls: [],
          },
        ],
      },
      retentionHooks: {
        interleavedVariation: "The other side of another rising line, with the line itself included.",
        spacedReviewPrompt: "Shade where points sit higher than the line or level with it.",
        reviewOnSuccess: "Above the line or on it: every point is at least as high.",
        reviewTarget: { m: 1, c: -1, side: 1, edge: 1 },
        reviewVariants: [
          { prompt: "Shade where points sit lower than the line or level with it.", target: { m: -1, c: 1, side: -1, edge: 1 }, onSuccess: "Below the line or on it: every point is at most as high." },
          { prompt: "Shade where points sit higher than the line, never level with it.", target: { m: 2, c: -2, side: 1, edge: 0 }, onSuccess: "Only above the line: its dashed edge stays out." },
        ],
        reviewIntervalsDays: [1, 7],
      },
    },
  },
  {
    id: "math-quad-shape-01",
    trackId: "mathematics",
    chapterId: "math-algebra",
    position: 7,
    title: "Opening and direction",
    interactive: "parabola",
    estimatedMinutes: 3,
    status: "published",
    spec: {
      targetSkill: "In y = a·x², the size of a sets how narrow the curve is and its sign whether it opens up or down.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 1, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A curve pinned at its lowest point bends narrow, relaxes into a straight line, then bends the other way.",
        caption: "A curve bends open, flattens, then turns upside down.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Bend", colorToken: "emerald" },
          { label: "The curve", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Drag a past zero. Watch the curve flip over.",
        controls: [
          {
            controlType: "slider",
            variableName: "a",
            label: "a",
            min: -3,
            max: 3,
            step: 0.5,
            initial: 1,
            colorToken: "emerald",
            visualSignaling: "The step bar one unit from the vertex grows, shrinks and flips with a",
          },
        ],
        fixed: { h: 0, k: 0 },
        spatialContiguityRules: ["The value of a sits on the step bar one unit from the vertex"],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Bend the curve through the ringed point.",
        userAction: "Set a so the curve passes the target point, then reveal",
        target: { x1: 2, y1: -2 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "The dashed gap shows how far the point is from your curve.",
          onSuccess: "One step out it drops half a step: a is −0.5.",
          onSignError: "Your curve opens the opposite way. Flip the sign of a.",
          // signUp / signDown name the way the target needs; the lesson opens down, its review up.
          byKind: {
            signUp: "Your curve opens down, but the ring lies above its tip. Flip the sign of a.",
            signDown: "Your curve opens up, but the ring lies below its tip. Flip the sign of a.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "y = a·x²",
        caption: "The size of a is how narrow; its sign is up or down.",
        colorMapping: [
          { symbol: "a", matchesVisual: "Bend (sign = opening)", colorToken: "emerald" },
          { symbol: "x", matchesVisual: "Steps from the vertex", colorToken: "blue" },
          { symbol: "y", matchesVisual: "Height of the curve", colorToken: "ink" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Now the point is high and close: a steep, upward bend.",
        spacedReviewPrompt: "Bend the curve through the ringed point.",
        reviewOnSuccess: "One step out it climbs two steps: a is 2.",
        reviewTarget: { x1: 1, y1: 2 },
        reviewVariants: [
          { prompt: "Bend the curve through the ringed point.", target: { x1: 2, y1: 2 }, onSuccess: "Two steps out it climbs only two: a is 0.5." },
          { prompt: "Bend the curve through the ringed point.", target: { x1: 1, y1: -3 }, onSuccess: "One step out it drops three steps: a is −3." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch: one step out, three up. The curve narrows.", fade: "guided", target: { x1: 1, y1: 3 }, presetControls: [] },
          { prompt: "An extra ring marks one step out. Bend the curve.", fade: "assisted", target: { x1: 1, y1: -1, x2: 2, y2: -4 }, presetControls: ["x1"] },
          { prompt: "On your own: bend the curve. The ring sits left.", fade: "autonomous", target: { x1: -2, y1: 2 }, presetControls: [] },
        ],
      },
    },
  },
  {
    id: "math-quad-vertex-01",
    trackId: "mathematics",
    chapterId: "math-algebra",
    position: 8,
    title: "Moving the curve",
    interactive: "parabola",
    estimatedMinutes: 5,
    status: "published",
    spec: {
      targetSkill: "In y = a(x − h)² + k the vertex (h, k) carries the whole curve without changing its shape.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "The same curve glides around the board in a loop, its lowest point leading the way.",
        caption: "The same curve glides around the board.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Sideways", colorToken: "blue" },
          { label: "Height", colorToken: "emerald" },
        ],
      },
      stage2Exploration: {
        prompt: "Slide h and k. The lowest point carries the whole curve.",
        controls: [
          {
            controlType: "slider",
            variableName: "h",
            label: "h",
            min: -1,
            max: 3,
            step: 0.5,
            initial: 0,
            colorToken: "blue",
            visualSignaling: "The dashed axis of symmetry slides with h",
          },
          {
            controlType: "slider",
            variableName: "k",
            label: "k",
            min: -2,
            max: 5,
            step: 0.5,
            initial: 0,
            colorToken: "emerald",
            visualSignaling: "The vertex dot rises and falls with k",
          },
        ],
        fixed: { a: 1 },
        spatialContiguityRules: [
          "The value of h sits on the axis of symmetry",
          "The value of k sits beside the vertex",
        ],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Move the curve onto both ringed points.",
        userAction: "Adjust h and k, then reveal",
        target: { x1: 1, y1: 0, x2: 3, y2: 0 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Dashed gaps show how far each point sits from your curve.",
          onSuccess: "Lowest point at (2, −1): the curve just slid there.",
          byKind: {
            height: "Both points sit the same distance off: the dashed line is right. Move k.",
            axis: "The gaps differ: the dashed middle line is off. Move h.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "y = (x − h)² + k",
        caption: "h moves the vertex sideways; k moves it up or down.",
        colorMapping: [
          { symbol: "h", matchesVisual: "Vertex left–right (axis of symmetry)", colorToken: "blue" },
          { symbol: "k", matchesVisual: "Vertex height", colorToken: "emerald" },
          { symbol: "x", matchesVisual: "Position along the floor", colorToken: "slate" },
          { symbol: "y", matchesVisual: "Height of the curve", colorToken: "ink" },
        ],
      },
      practice: {
        items: [
          {
            prompt: "Watch: equal heights meet halfway; the vertex sits there.",
            fade: "guided",
            target: { x1: 0, y1: 3, x2: 4, y2: 3, a: 1 },
            presetControls: [],
          },
          {
            prompt: "h is set for you. Find the height k.",
            fade: "assisted",
            // The curve starts at k = 0, so the answer has to be another height.
            target: { x1: 0, y1: 4, x2: 2, y2: 4, a: 1 },
            presetControls: ["h"],
          },
          {
            prompt: "On your own: this curve opens down. Place its vertex.",
            fade: "autonomous",
            target: { x1: 0, y1: 1, x2: 2, y2: 1, a: -1 },
            presetControls: [],
          },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Equal-height points again, but the vertex sits above the floor.",
        spacedReviewPrompt: "Move the curve onto both ringed points.",
        reviewOnSuccess: "Vertex at (1, 1): the curve just slid there.",
        reviewTarget: { x1: 0, y1: 2, x2: 2, y2: 2, a: 1 },
        reviewVariants: [
          { prompt: "Move the curve onto both ringed points.", target: { x1: 1, y1: 3, x2: 3, y2: 3, a: 1 }, onSuccess: "Vertex at (2, 2): the curve just slid there." },
          { prompt: "Move the curve onto both ringed points.", target: { x1: -2, y1: 1, x2: 0, y2: 1, a: 1 }, onSuccess: "Vertex at (−1, 0): the curve just slid there." },
        ],
        reviewIntervalsDays: [1, 7],
      },
    },
  },
  {
    id: "math-quad-general-01",
    trackId: "mathematics",
    chapterId: "math-algebra",
    position: 9,
    title: "The general form",
    interactive: "parabola",
    estimatedMinutes: 4,
    status: "published",
    spec: {
      targetSkill: "In y = ax² + bx + c, c is where the curve crosses the vertical axis and b is how it leans there.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A curve keeps one point on the vertical axis while the straight edge touching it there swings, dragging the curve along.",
        caption: "One crossing stays put while the curve leans.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Lean", colorToken: "emerald" },
          { label: "Crossing", colorToken: "violet" },
        ],
      },
      stage2Exploration: {
        prompt: "c sets the crossing; b tilts the curve right there.",
        controls: [
          {
            controlType: "slider",
            variableName: "b",
            label: "b",
            min: -4,
            max: 4,
            step: 1,
            initial: 0,
            colorToken: "emerald",
            visualSignaling: "The short touching line at the crossing tilts with b",
          },
          {
            controlType: "slider",
            variableName: "c",
            label: "c",
            min: -2,
            max: 5,
            step: 1,
            initial: 1,
            colorToken: "violet",
            visualSignaling: "The crossing dot on the vertical axis moves with c",
          },
        ],
        fixed: { a: 1 },
        spatialContiguityRules: [
          "The value of b sits on the touching line",
          "The value of c sits beside the crossing dot",
        ],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Fit the curve through both ringed points.",
        userAction: "Adjust b and c, then reveal",
        target: { x1: 0, y1: 3, x2: 1, y2: 0 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Dashed gaps show how far each point sits from your curve.",
          onSuccess: "c = 3 sets the crossing; b = −4 leans it downhill there.",
          onSignError: "Your curve leans the wrong way at the crossing. Flip the sign of b.",
        },
      },
      stage4Formalization: {
        formalExpression: "y = x² + b·x + c",
        caption: "c is where it crosses; b is how it leans there.",
        colorMapping: [
          { symbol: "b", matchesVisual: "Lean at the crossing", colorToken: "emerald" },
          { symbol: "c", matchesVisual: "Crossing height", colorToken: "violet" },
          { symbol: "x", matchesVisual: "Position along the floor", colorToken: "blue" },
          { symbol: "y", matchesVisual: "Height of the curve", colorToken: "ink" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Now the curve must lean uphill and cross below zero.",
        spacedReviewPrompt: "Fit the curve through both ringed points.",
        reviewOnSuccess: "c = −1 sets the crossing; b = 2 leans it uphill there.",
        reviewTarget: { x1: 0, y1: -1, x2: 1, y2: 2 },
        reviewVariants: [
          { prompt: "Fit the curve through both ringed points.", target: { x1: 0, y1: 2, x2: 1, y2: 1 }, onSuccess: "c = 2 sets the crossing; b = −2 leans it downhill there." },
          { prompt: "Fit the curve through both ringed points.", target: { x1: 0, y1: -2, x2: 1, y2: 0 }, onSuccess: "c = −2 sets the crossing; b = 1 leans it uphill there." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch: c lifts the crossing while b leans the curve.", fade: "guided", target: { x1: 0, y1: 4, x2: 1, y2: 2 }, presetControls: [] },
          { prompt: "c is set for you. Find the lean b.", fade: "assisted", target: { x1: 0, y1: 1, x2: 1, y2: 4 }, presetControls: ["c"] },
          { prompt: "On your own: fit the curve. Neither ring marks the crossing.", fade: "autonomous", target: { x1: 1, y1: 2, x2: 2, y2: 6 }, presetControls: [] },
        ],
      },
    },
  },
  {
    id: "math-quad-complete-square-01",
    trackId: "mathematics",
    chapterId: "math-algebra",
    position: 10,
    title: "Completing the square",
    // Board: x² plus bx split into two strips of b/2, one empty corner (CompleteSquare.tsx).
    interactive: "complete-square",
    estimatedMinutes: 4,
    status: "published",
    spec: {
      targetSkill:
        "To turn x² + bx into a square, split the strips in half and add the missing corner: a square of side b/2.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A square and a long strip sit side by side; the strip splits in two, the halves wrap around two edges of the square, and one small corner is left empty.",
        caption: "Split the strip, wrap it, find the gap.",
        durationSeconds: 9,
        pretrainingElements: [
          { label: "Square", colorToken: "blue" },
          { label: "Strip halves", colorToken: "ink" },
          { label: "Missing corner", colorToken: "emerald" },
        ],
      },
      stage2Exploration: {
        prompt: "Widen the strip. Watch the missing corner grow.",
        controls: [
          {
            controlType: "slider",
            variableName: "b",
            label: "Strip width b",
            min: 2,
            max: 10,
            step: 2,
            initial: 4,
            colorToken: "emerald",
            visualSignaling: "Both strip halves and the empty corner resize together",
          },
        ],
        spatialContiguityRules: [
          "Each strip half shows its width b/2 on its own edge",
          "The empty corner shows its side on two of its edges",
        ],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "Which tile completes the square?",
        userAction: "Pick the corner tile's area from four boxes (the truth, b, b² and b/2), then drop it in",
        // Correct corner: (b/2)² = 9. Wrong boxes come from the named misconceptions below.
        target: { b: 6 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "The dashed outline shows the corner your tile should fill.",
          onSuccess: "Half of 6 is 3; a 3 by 3 tile closes the square.",
          byKind: {
            whole: "That tile is the whole strip wide; the gap is half of it on each side.",
            linear: "That is the strip's width, not an area. The gap is a square: square its side.",
            half: "Half the strip is the corner's side. The corner needs that side squared.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "x² + 6x + 9 = (x + 3)²",
        caption: "Halve b and square it: that corner makes the shape a square.",
        colorMapping: [
          { symbol: "x²", matchesVisual: "Square", colorToken: "blue" },
          { symbol: "6x", matchesVisual: "Two strip halves of 3x", colorToken: "ink" },
          { symbol: "9", matchesVisual: "Missing corner, 3 by 3", colorToken: "emerald" },
          { symbol: "(x + 3)²", matchesVisual: "The completed square", colorToken: "ink" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Mix with the square of a sum and the vertex form: the completed square names the vertex.",
        spacedReviewPrompt: "b is 10. Which tile completes the square?",
        reviewOnSuccess: "Half of 10 is 5; a 5 by 5 tile, area 25, closes it.",
        reviewTarget: { b: 10 },
        reviewVariants: [
          { prompt: "b is 8. Which tile completes the square?", target: { b: 8 }, onSuccess: "Half of 8 is 4; a 4 by 4 tile, area 16, closes it." },
          { prompt: "b is 2. Which tile completes the square?", target: { b: 2 }, onSuccess: "Half of 2 is 1; a 1 by 1 tile, area 1, closes it." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch: halve the strip, wrap it, fill the corner.", fade: "guided", target: { b: 8 }, presetControls: [] },
          { prompt: "The strip is halved. Which tile fills the corner?", fade: "assisted", target: { b: 2, split: 1 }, presetControls: ["split"] },
          { prompt: "On your own: which tile completes this square?", fade: "autonomous", target: { b: 10 }, presetControls: [] },
        ],
      },
    },
  },
  {
    id: "math-quad-roots-01",
    trackId: "mathematics",
    chapterId: "math-algebra",
    position: 11,
    title: "Where the curve meets the floor",
    interactive: "parabola",
    estimatedMinutes: 4,
    status: "published",
    spec: {
      targetSkill: "Roots exist only when the vertex sits on the far side of the floor from where the curve opens: x = h ± √(−k/a).",
      cognitiveLoadBudget: { maxSimultaneousVariables: 1, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "An upward curve sinks through the floor and rises again: two crossings appear, merge into one touch, then vanish.",
        caption: "Sink the curve: two crossings, one touch, none.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Vertex height", colorToken: "emerald" },
          { label: "Crossings", colorToken: "ink" },
        ],
      },
      stage2Exploration: {
        prompt: "Lower k through the floor. Watch the crossings split apart.",
        controls: [
          {
            controlType: "slider",
            variableName: "k",
            label: "k",
            min: -4,
            max: 3,
            step: 0.25,
            initial: 2,
            colorToken: "emerald",
            visualSignaling: "Crossing rings appear on the floor and slide apart as k drops",
          },
        ],
        fixed: { a: 1, h: 2 },
        spatialContiguityRules: [
          "Each crossing's position sits under its ring on the floor",
          "The value of k sits beside the vertex",
        ],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Set k so the curve crosses at both rings.",
        userAction: "Lower or raise the vertex until the crossings land on the rings, then reveal",
        target: { x1: 1, y1: 0, x2: 3, y2: 0 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "Dashed gaps show how far the curve is from each ring.",
          onSuccess: "One step each side of the axis: k is −1.",
          byKind: {
            noRoots: "Your curve never reaches the floor. Move the vertex across it.",
            height: "Both crossings miss by the same amount. Move the vertex up or down.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "x = h ± √(−k / a)",
        caption: "The crossings sit equally either side of h, if −k/a ≥ 0.",
        colorMapping: [
          { symbol: "h", matchesVisual: "Axis of symmetry", colorToken: "blue" },
          { symbol: "k", matchesVisual: "Vertex height", colorToken: "emerald" },
          { symbol: "a", matchesVisual: "Opening (fixed at 1 here)", colorToken: "slate" },
          { symbol: "x", matchesVisual: "Crossings on the floor", colorToken: "ink" },
        ],
      },
      practice: {
        items: [
          {
            prompt: "Watch: the vertex drops until the curve hits both rings.",
            fade: "guided",
            target: { x1: 0, y1: 0, x2: 4, y2: 0, a: 1 },
            presetControls: [],
          },
          {
            prompt: "This curve opens down. Place the vertex to cross at both rings.",
            fade: "autonomous",
            target: { x1: 1, y1: 0, x2: 3, y2: 0, a: -1 },
            presetControls: [],
          },
          {
            prompt: "A narrower curve: set k for the close crossings.",
            fade: "autonomous",
            target: { x1: 1.5, y1: 0, x2: 2.5, y2: 0, a: 2 },
            presetControls: [],
          },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Crossings further apart need a deeper vertex.",
        spacedReviewPrompt: "Set k so the curve crosses at both rings.",
        reviewOnSuccess: "One and a half steps each side of the axis: k is −2.25.",
        reviewTarget: { x1: 0.5, y1: 0, x2: 3.5, y2: 0 },
        reviewVariants: [
          { prompt: "Set k so the curve crosses at both rings.", target: { x1: 1.5, y1: 0, x2: 2.5, y2: 0 }, onSuccess: "Half a step each side of the axis: k is −0.25." },
          { prompt: "Set k so the curve crosses at both rings.", target: { x1: 0, y1: 0, x2: 4, y2: 0 }, onSuccess: "Two steps each side of the axis: k is −4." },
        ],
        reviewIntervalsDays: [1, 7],
      },
    },
  },
  {
    id: "math-equation-intersection-01",
    trackId: "mathematics",
    chapterId: "math-algebra",
    position: 12,
    title: "Equations are crossings",
    interactive: "line-intersection",
    estimatedMinutes: 4,
    status: "published",
    spec: {
      targetSkill: "Solving an equation means finding where two lines meet.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A climbing line and a flat line approach each other; a marker drops from their crossing point to the floor.",
        caption: "Where two paths cross, they share one spot.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Climbing line", colorToken: "blue" },
          { label: "Flat line", colorToken: "emerald" },
        ],
      },
      stage2Exploration: {
        prompt: "Raise the flat line. Follow the crossing point.",
        controls: [
          {
            controlType: "slider",
            variableName: "c",
            label: "Flat line height",
            min: 1,
            max: 11,
            step: 1,
            initial: 5,
            colorToken: "emerald",
            visualSignaling: "The crossing point and its shadow on the floor move together",
          },
        ],
        spatialContiguityRules: [
          "Crossing coordinates sit next to the crossing point",
          "Flat line height sits at its left end",
        ],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Drop a marker where the lines will cross.",
        userAction: "Drag the floor marker to the predicted crossing, then reveal",
        target: { m: 2, b: 1, c: 7 },
        tolerance: 0.25,
        adaptiveFeedback: {
          onCommonMisconception: "The shaded gap shows how far your marker is from the crossing.",
          onSuccess: "Both lines reach height 7 at the same spot.",
        },
      },
      stage4Formalization: {
        formalExpression: "2x + 1 = 7  →  x = 3",
        caption: "Solving an equation is finding where two lines meet.",
        colorMapping: [
          { symbol: "2x + 1", matchesVisual: "Climbing line", colorToken: "blue" },
          { symbol: "7", matchesVisual: "Flat line", colorToken: "emerald" },
          { symbol: "x = 3", matchesVisual: "Crossing point", colorToken: "ink" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "A steeper climbing line meets a higher flat line.",
        spacedReviewPrompt: "Drop a marker where the lines will cross.",
        reviewOnSuccess: "Both lines reach height 10 at x = 4.",
        reviewTarget: { m: 3, b: -2, c: 10 },
        reviewVariants: [
          { prompt: "Drop a marker where the lines will cross.", target: { m: 1, b: 2, c: 7 }, onSuccess: "Both lines reach height 7 at x = 5." },
          { prompt: "Drop a marker where the lines will cross.", target: { m: 2, b: -2, c: 4 }, onSuccess: "Both lines reach height 4 at x = 3." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch: from 3, climbing 2 per step reaches 11.", fade: "guided", target: { m: 2, b: 3, c: 11 }, presetControls: [] },
          { prompt: "The whole climb is measured. Mark where the lines cross.", fade: "assisted", target: { m: 2, b: -1, c: 9, climb: 1 }, presetControls: ["climb"] },
          { prompt: "On your own: this line falls. Mark the crossing.", fade: "autonomous", target: { m: -2, b: 11, c: 3 }, presetControls: [] },
        ],
      },
    },
  },
  {
    id: "math-system-parallel-01",
    trackId: "mathematics",
    chapterId: "math-algebra",
    position: 13,
    title: "When lines never meet",
    // `line-pair`: the second line has its own steepness and start height.
    interactive: "line-pair",
    estimatedMinutes: 4,
    status: "published",
    spec: {
      targetSkill:
        "Two lines meet once, never (same steepness, different start) or everywhere (the same line): one, no or endless solutions.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "Two rails run side by side across the board without ever touching; then one tilts slightly and they cross at a single peg.",
        caption: "Same direction never meets. A tilt makes them cross.",
        durationSeconds: 8,
        pretrainingElements: [
          { label: "Fixed line", colorToken: "blue" },
          { label: "Moving line", colorToken: "emerald" },
        ],
      },
      stage2Exploration: {
        prompt: "Tilt and lift the moving line. Count the crossings.",
        controls: [
          {
            controlType: "slider",
            variableName: "m2",
            label: "Steepness",
            min: -3,
            max: 3,
            step: 1,
            initial: 1,
            colorToken: "emerald",
            visualSignaling: "The moving line turns; its crossing slides away or disappears",
          },
          {
            controlType: "drag_handle",
            variableName: "b2",
            label: "Start height",
            min: -2,
            max: 6,
            step: 1,
            initial: 4,
            colorToken: "emerald",
            visualSignaling: "The moving line lifts; with equal steepness the constant gap is labelled",
          },
        ],
        // The fixed line is y = 2x + 1, the same climbing line as in "Equations are crossings".
        fixed: { m: 2, b: 1 },
        spatialContiguityRules: [
          "The crossing count sits beside the crossing, or on the gap when there is none",
          "When the lines coincide, the whole shared line pulses",
        ],
      },
      stage3Prediction: {
        icapTarget: "interactive",
        challengePrompt: "How many times will these two lines cross?",
        userAction: "From where each line starts and heads, pick 0, 1 or endless, then reveal the lines",
        // Same steepness, different start: no crossing.
        target: { m: 2, b: 1, m2: 2, b2: 4 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "The gap between the lines is labelled at three spots: it never shrinks.",
          onSuccess: "Equal steepness, different starts: the gap stays 3, so they never meet.",
          byKind: {
            alwaysOne: "Lines with equal steepness keep the same gap forever; not every pair crosses.",
            endless: "Same steepness but different starts: two parallel lines, not one line.",
            sameLine: "Same steepness and same start: the lines lie on top of each other.",
            crosses: "Different steepness: the lines close in and cross exactly once.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "2x + 1 = 2x + 4  →  1 = 4: no solution",
        caption: "Same slope, different start: no solution. Same line: every x works.",
        colorMapping: [
          { symbol: "2x + 1", matchesVisual: "Fixed line", colorToken: "blue" },
          { symbol: "2x + 4", matchesVisual: "Moving line", colorToken: "emerald" },
          { symbol: "1 = 4", matchesVisual: "The constant gap between them", colorToken: "ink" },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Mix with equations-are-crossings: sometimes one crossing, sometimes none or endless.",
        spacedReviewPrompt: "How many times will these two lines cross?",
        reviewOnSuccess: "Same steepness and same start: one line, every point shared.",
        reviewTarget: { m: -1, b: 2, m2: -1, b2: 2 },
        reviewVariants: [
          { prompt: "How many times will these two lines cross?", target: { m: 2, b: -1, m2: 1, b2: 3 }, onSuccess: "Different steepness: the gap closes once, at x = 4." },
          { prompt: "How many times will these two lines cross?", target: { m: -2, b: 5, m2: -2, b2: 1 }, onSuccess: "Same steepness, different starts: the gap stays 4 and they never meet." },
        ],
        reviewIntervalsDays: [1, 7],
      },
      practice: {
        items: [
          { prompt: "Watch: equal steepness keeps the gap, so they never meet.", fade: "guided", target: { m: 1, b: -2, m2: 1, b2: 3 }, presetControls: [] },
          { prompt: "The gap is measured twice. How many crossings?", fade: "assisted", target: { m: 2, b: -3, m2: 1, b2: 1, gaps: 1 }, presetControls: ["gaps"] },
          { prompt: "On your own: how many times will these cross?", fade: "autonomous", target: { m: 2, b: 3, m2: 2, b2: 3 }, presetControls: [] },
        ],
      },
    },
  },
  {
    id: "math-difference-of-squares-01",
    trackId: "mathematics",
    chapterId: "math-algebra",
    position: 14,
    title: "Cutting a square out",
    // `difference-of-squares`: the strip under the cut turns a quarter and docks on the right.
    // Targets a (big side) and b (cut side); the learner answers with `long` and `short`.
    interactive: "difference-of-squares",
    estimatedMinutes: 5,
    status: "published",
    spec: {
      targetSkill: "a² − b² rearranges into an (a + b) by (a − b) rectangle.",
      cognitiveLoadBudget: { maxSimultaneousVariables: 2, onScreenWordLimit: 25 },
      stage1Anchoring: {
        visualMetaphor:
          "A small square is cut from a big square's corner; the leftover L-shape slides into one rectangle.",
        caption: "Cut a corner out, then rebuild a rectangle.",
        durationSeconds: 9,
        pretrainingElements: [
          { label: "Big side a", colorToken: "blue" },
          { label: "Cut side b", colorToken: "emerald" },
        ],
      },
      stage2Exploration: {
        prompt: "Resize the cut. Watch the rectangle reshape.",
        controls: [
          {
            controlType: "slider",
            variableName: "a",
            label: "Big side a",
            min: 5,
            max: 9,
            step: 1,
            initial: 6,
            colorToken: "blue",
            visualSignaling: "The big square grows and the rebuilt rectangle pulses on both sides",
          },
          {
            controlType: "slider",
            variableName: "b",
            label: "Cut b",
            min: 1,
            // Always smaller than a, so there is a rectangle left to rebuild.
            max: 4,
            step: 1,
            initial: 2,
            colorToken: "emerald",
            visualSignaling: "The cut square grows; the rebuilt rectangle pulses, longer and flatter",
          },
        ],
        spatialContiguityRules: [
          "Side lengths sit on the rectangle edges they measure",
          "Dashed outlines keep the cut square and the strip's old place on the board",
        ],
      },
      stage3Prediction: {
        icapTarget: "constructive",
        challengePrompt: "Predict the rectangle's sides before it rebuilds.",
        userAction: "Set the long and short side of the rebuilt rectangle, then reveal the strip moving into place",
        target: { a: 7, b: 3 },
        tolerance: 0,
        adaptiveFeedback: {
          onCommonMisconception: "The dashed areas show where your rectangle and the rebuilt one differ.",
          onSuccess: "Same tiles, new shape: 7 + 3 long, 7 − 3 tall.",
          byKind: {
            unglued: "The strip lands beside the rest, so the long side grows past the big square.",
            unturned: "The strip turns as it moves: it adds the cut's width, not its length.",
            squared: "Cutting a square out does not leave a square: the strip still needs its place.",
            uncut: "The cut shortened this side: it no longer reaches the big square's height.",
          },
        },
      },
      stage4Formalization: {
        formalExpression: "a² − b² = (a + b)(a − b)",
        caption: "Removing a square leaves a rectangle in disguise.",
        colorMapping: [
          { symbol: "a²", matchesVisual: "Big square", colorToken: "blue" },
          { symbol: "b²", matchesVisual: "Cut corner", colorToken: "emerald" },
          { symbol: "(a + b)(a − b)", matchesVisual: "Rebuilt rectangle", colorToken: "ink" },
        ],
      },
      practice: {
        items: [
          { prompt: "Watch: 6² − 2² turns into 8 by 4.", fade: "guided", target: { a: 6, b: 2 }, presetControls: [] },
          {
            prompt: "9² − 2²: the short side is set. Find the long one.",
            fade: "assisted",
            // `short` is the answer 9 − 2, listed so the preset has something to lock.
            target: { a: 9, b: 2, short: 7 },
            presetControls: ["short"],
          },
          { prompt: "On your own: the sides for 9² − 4².", fade: "autonomous", target: { a: 9, b: 4 }, presetControls: [] },
        ],
      },
      retentionHooks: {
        interleavedVariation: "Mix with the square of a sum: which identity fits?",
        spacedReviewPrompt: "Predict the rectangle's sides for a = 8, b = 3.",
        reviewOnSuccess: "Same area, new shape: 11 by 5.",
        reviewTarget: { a: 8, b: 3 },
        reviewVariants: [
          { prompt: "Predict the rectangle's sides for a = 7, b = 2.", target: { a: 7, b: 2 }, onSuccess: "Same area, new shape: 9 by 5." },
          { prompt: "Predict the rectangle's sides for a = 8, b = 2.", target: { a: 8, b: 2 }, onSuccess: "Same area, new shape: 10 by 6." },
        ],
        reviewIntervalsDays: [1, 7],
      },
    },
  },
];
