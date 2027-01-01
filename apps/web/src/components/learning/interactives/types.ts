import type { ComponentType } from "react";
import type { ColorToken, ModuleSpec, ModuleStage } from "@versado/core";
import type { Build } from "@/lib/circuit";
import type { Cue } from "../feedback/cues";

export type Values = Record<string, number>;

/**
 * Tasks answered with something the learner builds on the board instead of with controls (a circuit). The
 * board owns the build: it draws it, edits it and judges it. The page only keeps it, so it is still there
 * after a look back at Explore, and commits it with its one primary button. Opt-in by target: `asked`.
 */
export interface BuildGate {
  /** Whether this task is answered with a build. Everything else goes through `values`, as always. */
  asked(spec: ModuleSpec, target: Values): boolean;
  /** What the task puts on the board before the learner starts. */
  start(spec: ModuleSpec, target: Values): Build;
  evaluate(build: Build, target: Values, spec: ModuleSpec): Verdict;
}

export interface BuildAnswer {
  value: Build;
  /** Every finished change. Absent while the build takes none: it runs, it has passed, or it is only shown. */
  onChange?: (build: Build) => void;
}

/** Diagnostic result of a committed prediction. Never just "right/wrong". */
export interface Verdict {
  correct: boolean;
  /** Signed difference between the learner's answer and the truth, in the board's own unit. */
  delta: number;
  /** With kind "sign": the way the answer had to point, so feedback never names the wrong side. */
  needed?: "up" | "down";
  /**
   * Named misconception the board can diagnose: "sign" (pointing the wrong way),
   * "height" (shape and axis right, vertical offset wrong), "axis" (axis of symmetry wrong),
   * "noRoots" (the curve never reaches the floor), "doubled" (doubled the side instead of squaring it),
   * "swap" (across and up exchanged), "position" (gave the destination's address instead of the move),
   * "partial" (a sum that leaves one move out), "unmoved" (kept a point where it was before a
   * transformation), "transpose" (read a matrix's rows as its arrows), "whole" (squared all of b
   * instead of half), "linear" (took b itself as the corner's area), "half" (b/2 without squaring it),
   * "alwaysOne" (expected a crossing from parallel lines), "endless" (took parallel lines for one line),
   * "sameLine" (missed that two lines coincide), "crosses" (missed that different steepness always crosses).
   */
  kind?:
    | "sign"
    | "height"
    | "axis"
    | "noRoots"
    | "doubled"
    | "swap"
    | "position"
    | "partial"
    | "unmoved"
    | "transpose"
    | "whole"
    | "linear"
    | "half"
    | "alwaysOne"
    | "endless"
    | "sameLine"
    | "crosses"
    | "destination"
    | "sideways"
    | "clockwise"
    | "negate"
    | "same"
    | "subtract"
    | "reversed"
    | "unsigned"
    | "thin"
    | "perpendicular"
    /** Picked separate landings although the arrows already share a line (collapse choice). */
    | "separate"
    /** Found the line an earlier task already used, where a different one was asked for. */
    | "sameTrack"
    | "shortArc"
    | "degrees"
    | "diameter"
    | "fullTurn"
    | "halfTurn"
    | "unequal"
    | "swapped"
    | "sineOnly"
    /** Aimed the beam straight up or down, alongside the wall it had to hit. */
    | "upright"
    | "areaAsLength"
    | "linearRemainder"
    | "amplitude"
    | "frequency"
    | "linearThinking"
    /** Practice race run with a different multiplier than the one asked for. */
    | "wrongBase"
    /** Practice compounding run with a different split count than the one asked for. */
    | "wrongCount"
    /** Practice placement tried before the ruler was fully warped. */
    | "unwarped"
    | "offByOne"
    | "negativeValue"
    | "forward"
    | "additive"
    | "unbounded"
    | "singleJump"
    | "midpoint"
    | "linearSpacing"
    | "secant"
    | "zero"
    | "intercept"
    | "flat"
    | "shelf"
    /** Surfer: what the hill does at a misplaced pin (a turn the other way, or no turn at all). */
    | "valley"
    | "hilltop"
    | "climbing"
    | "falling"
    | "coarse"
    | "total"
    | "curve_flat"
    /** Algebra tiles: the extras add to the right number of strips but multiply to the wrong tiles. */
    | "stripsOnly"
    /** Algebra tiles: the extras multiply to the right number of tiles but add to the wrong strips. */
    | "tilesOnly"
    /** Line region: shaded the side that "less is left, more is right" gives on a rising line. */
    | "leftRight"
    /** Line region: right side, but the line itself was included where it is left out, or the reverse. */
    | "edgeIn"
    | "edgeOut"
    /** Difference of squares: the moved strip was not added to the long side. */
    | "unglued"
    /** Difference of squares: the strip was added lengthwise, without its quarter turn. */
    | "unturned"
    /** Difference of squares: expected a² − b² to leave the square (a − b)². */
    | "squared"
    /** Difference of squares: the short side still has the big square's full height. */
    | "uncut"
    /** Breadboard gate: picked a board whose loop never closes (a gap, or a switch left open). */
    | "open"
    /** Breadboard gate: picked a board whose supply is joined + to − with nothing in between. */
    | "short"
    /** Breadboard gate: picked a board whose LED takes too much current (no resistor). */
    | "burnt"
    // Breadboard lessons (miss codes and outcomes): see the header of apps/api/src/content/electronics.ts.
    /** No return wire: current leaves + with no way back. */
    | "oneWire"
    /** Both wires on one supply terminal. */
    | "sameEnd"
    /** Wire end on the LED leg's lettered row but in another column (rows are not joined). */
    | "row"
    /** Right column, but across the centre gap (the other strip). */
    | "gap"
    /** Both legs of a part in one strip: current takes the strip and skips the part. */
    | "bypass"
    | "parallel"
    | "bare"
    | "outerLegs"
    | "wiperOnly"
    | "wrongPin"
    | "noGround"
    /** Expected a switch after the LED to leave it lit (only the + side matters). */
    | "plusOnly"
    /** Expected the LED to use current up (dims instead of going out). */
    | "usedUp"
    /** Expected a bigger resistor to give more light (or a smaller one less). */
    | "bigger"
    /** Divided all of the supply's voltage by the current: the LED's own bite is forgotten. */
    | "ignoreVf"
    /** Divided the LED's bite by the current, instead of what is left over. */
    | "vfOnly"
    /** Divided by milliamps as if they were amps. */
    | "milli"
    /** Took each LED of a chain to have a loop of its own. */
    | "ownPath"
    /** Expected a pulled LED to leave its current to the other one. */
    | "shareMore"
    /** Took branches for one chain: pull one LED and all go out. */
    | "chainAll"
    // Programming boards (name-box, value-kinds): see apps/api/src/content/programming.ts.
    | "first"
    | "added"
    | "both"
    | "once"
    | "unchanged"
    | "equation"
    | "linked"
    | "swapped"
    | "backwards"
    | "lost"
    | "numeric"
    | "joins"
    | "error"
    /** Name-box line order: a line reads a box that nothing was put in yet. */
    | "unset"
    | "converts"
    | "text"
    // Value-kinds practice: what the two pieces the learner set did, when the task asked for something else.
    | "merged"
    | "joined"
    | "bounced"
    // Artificial Intelligence boards (rule-fit, downhill): see apps/api/src/content/ai.ts.
    /** Repeated the closest example's answer. */
    | "nearest"
    /** As much more out as went in. */
    | "oneMore"
    /** Repeated the last jump, whatever the distance. */
    | "sameJump"
    | "tilt"
    /** Let misses above and below the rule make up for each other. */
    | "cancelled"
    /** Added the gaps without squaring them. */
    | "lengths"
    /** Squared after adding. */
    | "sumSquared"
    | "notLowest"
    /** Picked the rule that has learned every example by heart. */
    | "memorised"
    | "tooStiff"
    | "uphill"
    | "tooBold"
    | "tooShy"
    | "notLevel"
    /** Expected a bigger step to arrive sooner; it climbs out of the valley. */
    | "biggerFaster"
    /** Expected tiny steps to be at the bottom already. */
    | "alwaysSettles"
    /** Took crossing the bottom for climbing out. */
    | "crossing"
    /** Counted the lit inputs, whatever their wires. */
    | "unweighted"
    /** Let a wire that holds back push. */
    | "signLost"
    /** Added the wires of inputs that are off. */
    | "offToo"
    | "offTarget"
    /** Expected any push to light the lamp, however far below its waking point. */
    | "noThreshold"
    /** Expected a full lamp to get brighter still. */
    | "unbounded"
    /** Expected a full lamp to go off when even more arrives. */
    | "overload"
    /** Missed that the push passes the waking point. */
    | "asleep"
    | "otherSide"
    /** Judged a day by one of its two inputs. */
    | "ignoresOne"
    | "notSplit"
    | "oneIsEnough"
    /** Expected heavier wires to bend a straight border. */
    | "louder"
    | "tooMany"
    | "hopeless"
    /** Expected a network to say when it is shown nothing it knows. */
    | "saysUnsure"
    /** Expected a network to need every dot of a digit. */
    | "needsExact"
    | "otherStrokes"
    /** Chapter 3 of the AI course: see `BlameChain.tsx` and `TwinValleys.tsx`. */
    | "adds"
    | "lastOnly"
    | "equalShare"
    | "silentToo"
    | "thickest"
    | "loudest"
    | "lastSeen"
    | "summed"
    | "wrongWay"
    | "alwaysLowest"
    | "alwaysApart"
    | "startIrrelevant"
    | "wrongHill"
    /** Chapter 4 of the AI course: see `TokenCutter.tsx`, `WordArrows.tsx` and `Attention.tsx`. */
    | "wholeWords"
    | "letters"
    | "nearestWord"
    | "samePair"
    | "lengthOnly"
    | "angleIgnored"
    | "halfMatch"
    | "replaces"
    | "passesOver"
    | "proportional"
    | "winnerTakesAll"
    | "neighbour"
    | "peeks"
    | "fixedMeaning";
}

export interface BoardProps {
  spec: ModuleSpec;
  stage: ModuleStage;
  values: Values;
  /** Target parameters for the prediction (lesson target or spaced-review target). */
  target: Values;
  /** Present after a committed prediction, until the learner changes their answer. */
  verdict: Verdict | null;
  /** 0 → 1 progress of the Stage-1 anchoring animation (1 when reduced motion). */
  anchorT: number;
  /** Increments whenever a control moves, so the board can pulse what changed. */
  changed: { name: string; tick: number } | null;
  /** 0 → 1 progress of a guided demonstration (practice), or null/undefined otherwise. */
  guide?: number | null;
  /** A spaced-review check: no other stage shares this board's place, so it may leave out room it has no use for. */
  alone?: boolean;
  /** What the learner has built for this task, on every stage of it (see `BuildGate`); absent for all other tasks. */
  build?: BuildAnswer;
  /**
   * Every control the learner may move right now (absent otherwise). The board draws rails for the
   * ones bound in `axes` and in-plane handles (vertices, lines, curves) for any of them; see `rail.tsx`.
   */
  input?: BoardInput;
}

/** A board axis a control can be bound to: x runs horizontally, y vertically. */
export type Axis = "x" | "y";

export interface BoardInput {
  controls: ControlDef[];
  onChange: (name: string, value: number) => void;
  /** The learner moved something that no control holds (an arrow carried whole): it counts as exploring. */
  onExplore?: () => void;
  /** Empties a blank again (see `ControlDef.piece`). */
  onClear?: (name: string) => void;
  /** Controls preset by the system (assisted completion): shown at their value, not movable. */
  locked?: string[];
  /** The ones the task set before the learner started; `locked` also covers every control during a run. */
  given?: string[];
}

export interface ControlDef {
  variableName: string;
  label: string;
  min: number;
  max: number;
  step: number;
  colorToken: ColorToken;
  /**
   * A discrete answer picked from options (multiple choice) instead of a continuous slider. Use it when
   * the learner predicts a result rather than tuning a quantity; build the wrong options from named
   * misconceptions so the board can still diagnose them.
   */
  choices?: number[];
  /** Text for choices that are not plain numbers, as `learn` i18n keys by choice value (e.g. "endless"). */
  choiceLabels?: Readonly<Record<number, string>>;
  /** Literal option text (a toggle's two states), aligned with `choices`; on a slider, with its steps. */
  optionLabels?: readonly string[];
  /** Options per row in the choice grid (default 2, or 3 for three); one row of short numbers saves height on phones. */
  columns?: number;
  /**
   * This answer is a blank on the board, filled with a piece from a tray under it (see `tokens.tsx`):
   * a value in a line, or a whole line in a program. All such controls of a task share one set of pieces
   * (the same `choices`), and the board marks each open blank with `data-slot`.
   */
  piece?: "value" | "line";
}

export interface InteractiveDefinition {
  Board: ComponentType<BoardProps>;
  /**
   * Variables that live on a board axis. The board draws them as rails along that axis (horizontal
   * for x, vertical for y); every other control stays a band slider under the board.
   */
  axes?: Readonly<Record<string, Axis>>;
  /** Values the board starts from at a given stage. */
  initialValues(spec: ModuleSpec, stage: ModuleStage, target: Values): Values;
  /** Controls unlocked at the Stage-3 prediction gate (max 2; the lines of one program to order count as one, max 4). */
  predictionControls(spec: ModuleSpec, target: Values): ControlDef[];
  /** Values that represent the correct answer for a target (spec carries fixed parameters / mode). */
  solve(target: Values, spec?: ModuleSpec): Values;
  evaluate(values: Values, target: Values, tolerance: number, spec?: ModuleSpec): Verdict;
  /** For boards with tasks the learner answers by building. */
  build?: BuildGate;
  /** Short diagnostic delta drawn on the board, e.g. "+6 tiles". */
  formatDelta(verdict: Verdict): string;
  /**
   * For a board that lays out some of its controls itself, under its drawing in an `OwnControls`:
   * which ones. The lesson counts their height when it sizes the board.
   */
  ownsBelow?(name: string, spec: ModuleSpec): boolean;
  /**
   * Feedback-layer opt-in (see `components/learning/feedback`): the sound a control change makes on
   * this board, from the value before and after (null: silent). Boards without it make no control
   * sounds; verdict and completion cues play for every board.
   */
  cue?(name: string, next: number, prev: Values, spec: ModuleSpec, stage: ModuleStage): Cue | null;
  /**
   * How long the board's reveal (e.g. a program running line by line) takes after a committed
   * prediction, in ms. The run cue plays at commit and the verdict cue and particles at the end.
   */
  revealMs?(target: Values, spec: ModuleSpec): number;
}
