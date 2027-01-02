import type { ColorToken } from "@versado/core";

/**
 * Lesson thumbnails as data: one still diagram per lesson, keyed by the lesson's id (never by its title or place).
 * `LessonThumbnail` draws them; this file imports no board, so a list of lessons stays light.
 *
 * Adding one:
 * 1. Find the first meaningful state of the lesson's board and the one thing that changes there.
 * 2. Draw only that, on a grid of 6 x 6 steps (0,0 is the top left corner). Whole numbers keep it on the grid.
 * 3. Colours follow the board: the first quantity blue, the second emerald, a third violet. What helps to build
 *    the figure (axes, seams, where something was) is a `guide`. No text, numbers or progress.
 * 4. Peg the points the learner looks at, nine at most, and compare it with its neighbours in the chapter.
 * `thumbnails.test.tsx` checks the rules and that no published Algebra lesson is left without a drawing.
 */

/** A place on the drawing area, in grid steps from its top left corner. */
export type GridPoint = readonly [x: number, y: number];

export const GRID_STEPS = 6;
export const MAX_PEGS = 9;

export interface ThumbnailBand {
  points: readonly GridPoint[];
  color: ColorToken;
  /** A quantity that is a distance or a piece taken away, not an edge that is there. */
  dashed?: boolean;
}

export interface ThumbnailGuide {
  points: readonly GridPoint[];
  dashed?: boolean;
}

/** A parabola from one point to another; `bend` is where its tangents there meet, which may lie off the drawing. */
export interface ThumbnailCurve {
  from: GridPoint;
  bend: GridPoint;
  to: GridPoint;
  /** Without a colour it is a guide: where the curve was. */
  color?: ColorToken;
}

export interface ThumbnailSpec {
  fills?: readonly { points: readonly GridPoint[]; color: ColorToken }[];
  guides?: readonly ThumbnailGuide[];
  bands?: readonly ThumbnailBand[];
  curves?: readonly ThumbnailCurve[];
  pegs?: readonly GridPoint[];
}

const rect = (x1: number, y1: number, x2: number, y2: number): GridPoint[] => [
  [x1, y1],
  [x2, y1],
  [x2, y2],
  [x1, y2],
];
const closed = (points: GridPoint[]): GridPoint[] => [...points, points[0]!];

export const THUMBNAILS: Readonly<Record<string, ThumbnailSpec>> = {
  // A width and a height, and the area they make.
  "math-area-product-01": {
    fills: [{ points: rect(0, 1, 6, 5), color: "blue" }],
    bands: [
      { points: [[0, 5], [0, 1], [6, 1]], color: "blue" },
      { points: [[6, 1], [6, 5], [0, 5]], color: "emerald" },
    ],
    pegs: rect(0, 1, 6, 5),
  },
  // One side cut in two cuts the square in four.
  "math-binomial-square-01": {
    fills: [
      { points: rect(0, 0, 4, 4), color: "blue" },
      { points: rect(4, 4, 6, 6), color: "emerald" },
    ],
    guides: [{ points: [[0, 6], [6, 6], [6, 0]] }, { points: [[4, 0], [4, 6]] }, { points: [[0, 4], [6, 4]] }],
    bands: [
      { points: [[0, 4], [0, 0], [4, 0]], color: "blue" },
      { points: [[4, 0], [6, 0]], color: "emerald" },
      { points: [[0, 4], [0, 6]], color: "emerald" },
    ],
    pegs: [[0, 0], [4, 0], [6, 0], [0, 4], [4, 4], [6, 4], [0, 6], [4, 6], [6, 6]],
  },
  // Two pieces with one height share a side.
  "math-factoring-01": {
    fills: [
      { points: rect(0, 1, 4, 5), color: "blue" },
      { points: rect(4, 1, 6, 5), color: "emerald" },
    ],
    guides: [{ points: [[0, 5], [6, 5], [6, 1]] }, { points: [[4, 1], [4, 5]] }],
    bands: [
      { points: [[0, 5], [0, 1], [4, 1]], color: "blue" },
      { points: [[4, 1], [6, 1]], color: "emerald" },
    ],
    pegs: [[0, 1], [4, 1], [6, 1], [0, 5], [4, 5], [6, 5]],
  },
  // How far up for how far across.
  "math-linear-slope-01": {
    guides: [{ points: [[0, 0], [0, 6], [6, 6]] }],
    bands: [
      { points: [[0, 5], [6, 5], [6, 1]], color: "emerald", dashed: true },
      { points: [[0, 5], [6, 1]], color: "blue" },
    ],
    pegs: [[0, 5], [6, 1], [6, 5]],
  },
  // The same tilt from another height on the axis.
  "math-linear-intercept-01": {
    guides: [{ points: [[0, 0], [0, 6], [6, 6]] }, { points: [[0, 6], [6, 3]], dashed: true }],
    bands: [
      { points: [[0, 6], [0, 3]], color: "emerald" },
      { points: [[0, 3], [6, 0]], color: "blue" },
    ],
    pegs: [[0, 3], [0, 6]],
  },
  // A start on the axis, then the same climb at every step.
  "math-slope-intercept-01": {
    guides: [{ points: [[0, 0], [0, 6], [6, 6]] }, { points: [[0, 4], [2, 4], [2, 3], [4, 3], [4, 2], [6, 2], [6, 1]] }],
    bands: [
      { points: [[0, 6], [0, 4]], color: "emerald" },
      { points: [[0, 4], [6, 1]], color: "blue" },
    ],
    pegs: [[0, 4], [2, 3], [4, 2], [6, 1]],
  },
  // One side of a line that is itself left out.
  "math-linear-inequality-01": {
    fills: [{ points: [[0, 5], [6, 1], [6, 6], [0, 6]], color: "emerald" }],
    bands: [{ points: [[0, 5], [6, 1]], color: "blue", dashed: true }],
    pegs: [[4, 4]],
  },
  // Open, or turned upside down.
  "math-quad-shape-01": {
    curves: [
      { from: [0, 6], bend: [3, 0], to: [6, 6] },
      { from: [0, 0], bend: [3, 6], to: [6, 0], color: "blue" },
    ],
    pegs: [[3, 3]],
  },
  // The whole curve goes where its lowest point goes.
  "math-quad-vertex-01": {
    guides: [{ points: [[2, 6], [4, 6]], dashed: true }],
    curves: [
      { from: [0, 2], bend: [2, 10], to: [4, 2] },
      { from: [2, 0], bend: [4, 8], to: [6, 0], color: "blue" },
    ],
    bands: [{ points: [[4, 6], [4, 4]], color: "emerald", dashed: true }],
    pegs: [[2, 6], [4, 4]],
  },
  // How the curve leans where it crosses the axis.
  "math-quad-general-01": {
    guides: [{ points: [[2, 0], [2, 6]] }],
    curves: [{ from: [0, 1], bend: [3, 7], to: [6, 4], color: "blue" }],
    bands: [{ points: [[0, 2], [4, 6]], color: "emerald" }],
    pegs: [[2, 4]],
  },
  // A square with its corner missing.
  "math-quad-complete-square-01": {
    fills: [
      { points: rect(0, 0, 4, 4), color: "blue" },
      { points: rect(4, 0, 6, 4), color: "emerald" },
      { points: rect(0, 4, 4, 6), color: "emerald" },
    ],
    guides: [{ points: closed(rect(4, 4, 6, 6)), dashed: true }],
    bands: [
      { points: closed(rect(0, 0, 4, 4)), color: "blue" },
      { points: [[4, 0], [6, 0], [6, 4], [4, 4]], color: "emerald" },
      { points: [[0, 4], [0, 6], [4, 6], [4, 4]], color: "emerald" },
    ],
    pegs: rect(4, 4, 6, 6),
  },
  // Two places where the curve meets the floor.
  "math-quad-roots-01": {
    guides: [{ points: [[0, 4], [6, 4]] }],
    curves: [{ from: [1, 1], bend: [3, 9], to: [5, 1], color: "blue" }],
    bands: [{ points: [[2, 4], [4, 4]], color: "emerald" }],
    pegs: [[2, 4], [4, 4]],
  },
  // Two paths, one shared spot.
  "math-equation-intersection-01": {
    guides: [{ points: [[0, 6], [6, 6]] }, { points: [[3, 3], [3, 6]], dashed: true }],
    bands: [
      { points: [[0, 3], [6, 3]], color: "emerald" },
      { points: [[0, 6], [6, 0]], color: "blue" },
    ],
    pegs: [[3, 3]],
  },
  // The same direction: they never meet.
  "math-system-parallel-01": {
    bands: [
      { points: [[0, 4], [6, 0]], color: "blue" },
      { points: [[0, 6], [6, 2]], color: "emerald" },
    ],
    pegs: [[0, 4], [6, 0], [0, 6], [6, 2]],
  },
  // A corner cut out of a square.
  "math-difference-of-squares-01": {
    fills: [{ points: [[0, 0], [4, 0], [4, 2], [6, 2], [6, 6], [0, 6]], color: "blue" }],
    bands: [
      { points: [[4, 0], [6, 0], [6, 2]], color: "emerald", dashed: true },
      { points: closed([[0, 0], [4, 0], [4, 2], [6, 2], [6, 6], [0, 6]]), color: "blue" },
    ],
    pegs: [[4, 0], [4, 2], [6, 2]],
  },
  // Past days in a row, the rule through them, and where it meets a new day.
  "ai-rule-01": {
    guides: [{ points: [[0, 0], [0, 6], [6, 6]] }],
    bands: [
      { points: [[0, 6], [4, 2]], color: "violet" },
      { points: [[5, 6], [5, 1]], color: "blue" },
    ],
    pegs: [[1, 5], [2, 4], [4, 2]],
  },
  // A miss above the rule and one below it, each with its square.
  "ai-misses-01": {
    fills: [
      { points: rect(1, 1, 3, 3), color: "emerald" },
      { points: rect(4, 3, 5, 4), color: "emerald" },
    ],
    guides: [{ points: [[0, 0], [0, 6], [6, 6]] }],
    bands: [
      { points: [[0, 3], [6, 3]], color: "violet" },
      { points: [[1, 1], [1, 3]], color: "emerald", dashed: true },
      { points: [[4, 4], [4, 3]], color: "emerald", dashed: true },
    ],
    pegs: [[1, 1], [4, 4]],
  },
  // A place on the slope, and the step it asks for.
  "ai-downhill-01": {
    curves: [{ from: [0, 0], bend: [3, 10], to: [6, 0] }],
    bands: [{ points: [[1, 6], [3, 6]], color: "blue" }],
    pegs: [[1, 3], [3, 5]],
  },
  // Steps that jump across the valley and land higher each time.
  "ai-step-size-01": {
    curves: [{ from: [0, 0], bend: [3, 12], to: [6, 0] }],
    bands: [{ points: [[2, 5], [5, 3], [0, 0]], color: "blue" }],
    pegs: [[2, 5], [5, 3], [0, 0]],
  },
  // A rule that touches every dot, beside the calm one that follows them.
  "ai-memorise-01": {
    guides: [{ points: [[0, 5], [6, 1]], dashed: true }],
    bands: [{ points: [[0, 5], [1, 3], [2, 5], [3, 2], [4, 3], [5, 0], [6, 2]], color: "violet" }],
    pegs: [[0, 5], [1, 3], [2, 5], [3, 2], [4, 3], [5, 0], [6, 2]],
  },
  // Three inputs, one of them loud, on their way to one lamp.
  "ai-inputs-01": {
    fills: [{ points: rect(4, 2, 6, 4), color: "violet" }],
    bands: [
      { points: [[0, 0], [4, 3]], color: "blue" },
      { points: [[0, 3], [4, 3]], color: "blue" },
      { points: [[0, 6], [4, 3]], color: "blue", dashed: true },
    ],
    pegs: [[0, 0], [0, 3], [0, 6]],
  },
  // Nothing for a long way, then awake, then no brighter.
  "ai-threshold-01": {
    guides: [{ points: [[3, 6], [3, 0]], dashed: true }],
    bands: [{ points: [[0, 6], [2, 6], [4, 1], [6, 1]], color: "violet" }],
    pegs: [[3, 6]],
  },
  // One straight border with the lit days on one side.
  "ai-border-01": {
    fills: [{ points: [[1, 0], [6, 0], [6, 5]], color: "emerald" }],
    bands: [{ points: [[1, 0], [6, 5]], color: "violet" }],
    pegs: [[4, 1], [5, 2], [1, 3], [3, 5]],
  },
  // Two borders with the lit days between them.
  "ai-layers-01": {
    fills: [{ points: [[0, 0], [2, 0], [6, 4], [6, 6], [4, 6], [0, 2]], color: "emerald" }],
    bands: [
      { points: [[2, 0], [6, 4]], color: "violet" },
      { points: [[0, 2], [4, 6]], color: "violet" },
    ],
    pegs: [[1, 1], [3, 3], [5, 5], [5, 1], [1, 5]],
  },
  // The strokes that make a digit.
  "ai-digits-01": {
    guides: [{ points: [[1, 0], [1, 6], [5, 6]] }],
    bands: [
      { points: [[1, 0], [5, 0], [5, 3], [1, 3]], color: "blue" },
      { points: [[5, 3], [5, 6], [1, 6]], color: "violet" },
    ],
    pegs: [[1, 0], [5, 0], [1, 3], [5, 3], [1, 6], [5, 6]],
  },
  // A small turn that every link makes larger.
  "ai-blame-01": {
    guides: [{ points: [[0, 6], [6, 6]] }],
    bands: [
      { points: [[1, 6], [1, 5]], color: "violet" },
      { points: [[3, 6], [3, 4]], color: "emerald" },
      { points: [[5, 6], [5, 0]], color: "emerald" },
    ],
    pegs: [[1, 5], [3, 4], [5, 0]],
  },
  // The loud input's wire moves far, the quiet one's a little, the silent one's not at all.
  "ai-share-01": {
    fills: [{ points: rect(0, 0, 2, 2), color: "blue" }],
    bands: [
      { points: [[2, 1], [6, 3]], color: "violet" },
      { points: [[1, 3], [6, 3]], color: "violet" },
      { points: [[1, 6], [6, 3]], color: "violet", dashed: true },
    ],
    pegs: [[1, 3], [1, 6], [6, 3]],
  },
  // Votes to both sides, and the small step they agree on.
  "ai-votes-01": {
    guides: [{ points: [[3, 0], [3, 6]] }],
    bands: [
      { points: [[3, 1], [6, 1]], color: "emerald" },
      { points: [[3, 2], [5, 2]], color: "emerald" },
      { points: [[3, 3], [1, 3]], color: "emerald" },
      { points: [[3, 5], [4, 5]], color: "violet" },
    ],
    pegs: [[6, 1], [5, 2], [1, 3], [4, 5]],
  },
  // Two valleys, one deeper, with a ball in each.
  "ai-valleys-01": {
    bands: [{ points: [[0, 0], [1, 4], [2, 4], [3, 2], [4, 6], [5, 6], [6, 0]], color: "violet" }],
    pegs: [[1, 4], [5, 6]],
  },
  // One strip, cut into pieces of uneven length.
  "ai-tokens-01": {
    fills: [
      { points: rect(0, 2, 2, 2), color: "blue" },
      { points: rect(3, 2, 1, 2), color: "blue" },
      { points: rect(5, 2, 1, 2), color: "blue" },
    ],
  },
  // The same step from two words.
  "ai-words-01": {
    bands: [
      { points: [[0, 3], [3, 0]], color: "violet" },
      { points: [[3, 6], [6, 3]], color: "violet" },
    ],
    pegs: [[0, 3], [3, 0], [3, 6], [6, 3]],
  },
  // An arrow, and how far it goes another one's way.
  "ai-agree-01": {
    guides: [{ points: [[4, 1], [4, 5]] }],
    bands: [
      { points: [[0, 5], [6, 5]], color: "blue" },
      { points: [[0, 5], [4, 1]], color: "violet" },
    ],
    pegs: [[6, 5], [4, 1]],
  },
  // Three shares, the first far ahead.
  "ai-shares-01": {
    fills: [
      { points: rect(0, 0, 6, 1), color: "blue" },
      { points: rect(0, 2, 2, 1), color: "blue" },
      { points: rect(0, 4, 1, 1), color: "blue" },
    ],
  },
  // A word that looks back at an earlier one.
  "ai-look-01": {
    fills: [
      { points: rect(0, 0, 3, 2), color: "blue" },
      { points: rect(0, 4, 3, 2), color: "blue" },
    ],
    bands: [{ points: [[3, 5], [6, 5], [6, 1], [3, 1]], color: "violet" }],
  },
  // An arrow past a border, and the fact that joins on.
  "ai-facts-01": {
    guides: [{ points: [[1, 0], [6, 5]] }],
    bands: [
      { points: [[1, 6], [5, 1]], color: "blue" },
      { points: [[5, 1], [2, 2]], color: "violet" },
    ],
    pegs: [[5, 1], [2, 2]],
  },
};

export const hasThumbnail = (moduleId: string) => Object.hasOwn(THUMBNAILS, moduleId);
