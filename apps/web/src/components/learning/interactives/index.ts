import type { InteractiveDefinition } from "./types";
import { areaProduct } from "./AreaProduct";
import { binomialSquare } from "./BinomialSquare";
import { algebraTiles } from "./AlgebraTiles";
import { differenceOfSquares } from "./DifferenceOfSquares";
import { completeSquare } from "./CompleteSquare";
import { slopeIntercept } from "./SlopeIntercept";
import { lineIntersection } from "./LineIntersection";
import { linePair } from "./LinePair";
import { lineRegion } from "./LineRegion";
import { parabola } from "./Parabola";
import { planePoint } from "./PlanePoint";
import { vectorMove } from "./VectorMove";
import { vectorPath } from "./VectorPath";
import { matrixTransform } from "./MatrixTransform";
import { matrixSystem } from "./MatrixSystem";
import { matrixEigenvector } from "./MatrixEigenvector";
import { matrixTurn } from "./MatrixTurn";
import { matrixInverse } from "./MatrixInverse";
import { matrixOrder } from "./MatrixOrder";
import { matrixArea } from "./MatrixArea";
import { circleTrig } from "./CircleTrig";
import { circleWave } from "./CircleWave";
import { growthRace } from "./GrowthRace";
import { exponentRibbon } from "./ExponentRibbon";
import { compoundGrowth } from "./CompoundGrowth";
import { doublingMachine } from "./DoublingMachine";
import { logRuler } from "./LogRuler";
import { calculusSlope } from "./CalculusSlope";
import { calculusArea } from "./CalculusArea";
import { nameBox } from "./NameBox";
import { valueKinds } from "./ValueKinds";
import { ruleFit } from "./RuleFit";
import { downhill } from "./Downhill";
import { attention } from "./Attention";
import { tokenCutter } from "./TokenCutter";
import { wordArrows } from "./WordArrows";
import { blameChain } from "./BlameChain";
import { twinValleys } from "./TwinValleys";
import { neuron } from "./Neuron";
import { neuronBorder } from "./NeuronBorder";
import { digitLayers } from "./DigitLayers";
import { breadboard } from "./breadboard";
import { solidBoard } from "./solid";
import { withAllSpeech } from "./spoken";

/** Client components keyed by `module.interactive` (the content's interactive slug). */
export const INTERACTIVES: Record<string, InteractiveDefinition> = withAllSpeech({
  "area-product": areaProduct,
  "binomial-square": binomialSquare,
  "algebra-tiles": algebraTiles,
  "difference-of-squares": differenceOfSquares,
  "complete-square": completeSquare,
  "slope-intercept": slopeIntercept,
  "line-intersection": lineIntersection,
  "line-pair": linePair,
  "line-region": lineRegion,
  parabola,
  "plane-point": planePoint,
  "vector-move": vectorMove,
  "vector-path": vectorPath,
  "matrix-transform": matrixTransform,
  "matrix-system": matrixSystem,
  "matrix-eigenvector": matrixEigenvector,
  "matrix-turn": matrixTurn,
  "matrix-inverse": matrixInverse,
  "matrix-order": matrixOrder,
  "matrix-area": matrixArea,
  "circle-trig": circleTrig,
  "circle-wave": circleWave,
  "growth-race": growthRace,
  "exponent-ribbon": exponentRibbon,
  "compound-growth": compoundGrowth,
  "doubling-machine": doublingMachine,
  "log-ruler": logRuler,
  "calculus-slope": calculusSlope,
  "calculus-area": calculusArea,
  "name-box": nameBox,
  "value-kinds": valueKinds,
  "rule-fit": ruleFit,
  downhill,
  neuron,
  "neuron-border": neuronBorder,
  "digit-layers": digitLayers,
  "blame-chain": blameChain,
  "twin-valleys": twinValleys,
  "token-cutter": tokenCutter,
  "word-arrows": wordArrows,
  attention,
  breadboard,
  "solid-board": solidBoard,
});

export function getInteractive(key: string): InteractiveDefinition | null {
  return INTERACTIVES[key] ?? null;
}

export type { InteractiveDefinition, BoardProps, BoardInput, Axis, Verdict, Values, ControlDef } from "./types";
