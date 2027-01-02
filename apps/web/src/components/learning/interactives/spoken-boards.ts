import type { ModuleSpec } from "@versado/core";
import { describeBuild } from "./breadboard/describe";
import { formatOhms } from "./breadboard/geometry";
import { biteOf, endHole, gateCodes, gateKind, loopAmps, modeDef, nearestStop, sameStrip, STRIP_COLUMN, stripTarget, type Scene } from "./breadboard/scenes";
import { modeOf as areaModeOf } from "./MatrixArea";
import { areaAt, edgeHeight, leftSum } from "./CalculusArea";
import { looks, lookMode, percent as asPercent, scoresIn, sentenceOf, sharesOf as lookShares, topOf } from "./Attention";
import { piecesOf, sampleOf, shelfOf } from "./TokenCutter";
import { arrowMode, asked, ENOUGH, factOf, nameOf, offers, partsOf, placesOf, sceneOf, scoresOf, stepOf } from "./WordArrows";
import { blameMode, inputsOf, linksOf, travel, votesOf, wireChanges } from "./BlameChain";
import { bridgeSlope, slopeCase, slopeGraph } from "./CalculusSlope";
import { angleDelta, floorArea, modeOf as trigModeOf, wallStrike } from "./CircleTrig";
import { compoundCase } from "./CompoundGrowth";
import { machineCase } from "./DoublingMachine";
import { answerOf, dotsOf, sharesOf, STROKES, strokesOf, UNSURE } from "./DigitLayers";
import { hillMode, slopeAt, valleyOf, walk, WALK } from "./Downhill";
import { heights, raceOf } from "./GrowthRace";
import { crossings, ENDLESS } from "./LinePair";
import { landingLetters, probeImage } from "./MatrixEigenvector";
import { forwardOf } from "./MatrixInverse";
import { orderLanding } from "./MatrixOrder";
import { systemOf, transform } from "./MatrixSystem";
import { apply as applyMatrix, modeOf as matrixModeOf } from "./MatrixTransform";
import { turnCase } from "./MatrixTurn";
import { modeOf as codeModeOf, options, program, slotNames, SWAP } from "./NameBox";
import { light, neuronMode, wiresOf } from "./Neuron";
import { askedDays, bestBorder, borderMode, daySum, past, setOf as daysOf, shouldLight, wrongDays } from "./NeuronBorder";
import { curve, rootsOf } from "./Parabola";
import { isBlank, output, runTo, spans, type Stmt } from "./program";
import { bendChoices, bestTilt, fitRule, missDays, misses, pastDays, ruleMiss, ruleMode, setOf, tiles, type Example } from "./RuleFit";
import type { ControlDef, InteractiveDefinition, Values, Verdict } from "./types";
import { levels, roll } from "./TwinValleys";
import { ERROR, resultLabel, resultOf } from "./ValueKinds";

/**
 * What each board says to a learner who cannot see it, at the prediction gate.
 *
 * The rule: say what a sighted learner can read off the board at that moment, and nothing more. Positions,
 * sizes and slopes that are drawn are spoken; anything the board keeps as "?" until the learner commits
 * is left out here too. The words live in the `learn` namespace under `spoken`.
 */
export interface SpokenContext {
  def: InteractiveDefinition;
  spec: ModuleSpec;
  target: Values;
  values: Values;
  verdict: Verdict | null;
  /** A sentence from `spoken.<key>`. */
  say: (key: string, vars?: Record<string, string | number>) => string;
  /** Any other wording of the `learn` namespace, by its full key. */
  word: (key: string, vars?: Record<string, string | number>) => string;
  /** A number in the learner's language, with a true minus sign so it is read as "minus". */
  num: (n: number) => string;
  /** The same, always with its sign: the direction of a gap. */
  signed: (n: number) => string;
  /** "a, b and c" in the learner's language. */
  list: (parts: string[]) => string;
}

export interface Spoken {
  /** The task's fixed facts. Depends on the target only, never on what the learner has set. */
  problem(c: SpokenContext): string;
  /** What the learner's current values draw, where the control values alone do not say it. */
  now?(c: SpokenContext): string;
  /** After a miss: how far off the answer is, and which way. */
  gap(c: SpokenContext): string;
}

const TAU = 2 * Math.PI;
const EPS = 1e-9;

const fixed = (c: SpokenContext, key: string, fallback = 0) => c.spec.stage2Exploration.fixed?.[key] ?? fallback;
const controlNames = (spec: ModuleSpec) => spec.stage2Exploration.controls.map((x) => x.variableName);
const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" ");
const at = (c: SpokenContext, x: number, y: number) => c.say("at", { x: c.num(x), y: c.num(y) });

/** Where the answer landed, and the signed steps from there to the right place. */
function gapPoint(c: SpokenContext, from: { x: number; y: number }, to: { x: number; y: number }) {
  return c.say("gapPoint", { at: at(c, from.x, from.y), dx: c.signed(to.x - from.x), dy: c.signed(to.y - from.y) });
}

/** The first control that is not where the task asks, with its signed distance. */
function gapSetting(c: SpokenContext) {
  const goal = c.def.solve(c.target, c.spec);
  for (const { variableName: name, label, step } of c.def.predictionControls(c.spec, c.target)) {
    const delta = (c.values[name] ?? 0) - (goal[name] ?? c.values[name] ?? 0);
    if (Math.abs(delta) > step / 2) return c.say("settingGap", { label, value: c.num(c.values[name] ?? 0), delta: c.signed(delta) });
  }
  return "";
}

/** A picked or placed number, and its signed distance from the board's own. */
function gapPicked(c: SpokenContext, picked: number | undefined, truth: number) {
  // The right pick can still miss when the task also asks for another setting: that one is the gap.
  if (picked !== undefined && Math.abs(picked - truth) < EPS) return gapSetting(c) || c.say("gapPicked", { picked: c.num(picked), delta: c.num(0) });
  return c.say("gapPicked", { picked: c.num(picked ?? 0), delta: c.signed((picked ?? 0) - truth) });
}

/** How an option reads: its worded label where it has one, the number otherwise. */
export function optionText(control: ControlDef, value: number, t: (key: string) => string, num: (n: number) => string) {
  const i = control.choices ? control.choices.indexOf(value) : Math.round((value - control.min) / control.step);
  const key = control.choiceLabels?.[value];
  // An option of several lines (a piece of code) is read with a pause between them.
  return control.optionLabels?.[i]?.replace(/\n/g, ", ") ?? (key ? t(key) : num(value));
}

/** Target points (x1, y1), (x2, y2)… that the board rings; the one a pinned line or curve already passes is not a goal. */
function rings(target: Values, pin?: { x: number; y: number }) {
  const out: { x: number; y: number }[] = [];
  for (let i = 1; i <= 4; i++) {
    const x = target[`x${i}`];
    const y = target[`y${i}`];
    if (x !== undefined && y !== undefined && !(pin && x === pin.x && y === pin.y)) out.push({ x, y });
  }
  return out;
}

const ringText = (c: SpokenContext, pts: { x: number; y: number }[]) =>
  pts.length === 1
    ? c.say("ring", { at: at(c, pts[0]!.x, pts[0]!.y) })
    : c.say("rings", { list: c.list(pts.map((p) => at(c, p.x, p.y))) });

/** One sentence per ring the line or curve misses: where it passes, and how far above or below the ring is. */
const ringGaps = (c: SpokenContext, pts: { x: number; y: number }[], f: (x: number) => number) =>
  join(
    ...pts
      .filter((p) => Math.abs(p.y - f(p.x)) > EPS)
      .map((p) =>
        c.say(p.y > f(p.x) ? "ringHigher" : "ringLower", {
          x: c.num(p.x),
          y: c.num(f(p.x)),
          n: c.num(Math.abs(p.y - f(p.x))),
        })
      )
  );

const line = (c: SpokenContext, m: number, b: number) => c.say("line", { start: c.num(b), m: c.num(m) });

const areaProduct: Spoken = {
  problem: ({ target, say, num }) =>
    target.a === undefined ? say("areaOpen", { area: num(target.area ?? 0) }) : say("area", { a: num(target.a), area: num(target.area ?? 0) }),
  gap: ({ values, target, verdict, say, num }) =>
    say(verdict!.delta > 0 ? "tilesOver" : "tilesUnder", {
      made: num((target.a ?? values.a ?? 1) * (values.b ?? 0)),
      n: num(Math.abs(verdict!.delta)),
    }),
};

const binomialSquare: Spoken = {
  problem: ({ target, say, num }) => {
    const { a = 1, b = 1 } = target;
    return join(say("binomial", { a: num(a), b: num(b) }), target.squares === 1 && say("squaresGiven", { a: num(a * a), b: num(b * b) }));
  },
  gap: (c) => gapPicked(c, c.values.total, c.def.solve(c.target, c.spec).total!),
};

const completeSquare: Spoken = {
  problem: ({ target, say, num }) => join(say("completeSquare", { b: num(target.b ?? 2) }), target.split === 1 && say("splitGiven")),
  gap: (c) => gapPicked(c, c.values.corner, c.def.solve(c.target, c.spec).corner!),
};

const algebraTiles: Spoken = {
  problem: ({ target, say, num }) => {
    const p = target.p ?? 1;
    const q = target.q ?? 1;
    return say("tiles", { strips: num(p + q), tiles: num(p * q) });
  },
  gap: ({ values, target, say, num, signed }) => {
    const p = values.p ?? 1;
    const q = values.q ?? 1;
    const strips = p + q;
    const tiles = p * q;
    return say("tilesGap", {
      strips: num(strips),
      tiles: num(tiles),
      dStrips: signed(strips - (target.p ?? 1) - (target.q ?? 1)),
      dTiles: signed(tiles - (target.p ?? 1) * (target.q ?? 1)),
    });
  },
};

const differenceOfSquares: Spoken = {
  problem: ({ target, say, num }) => say("cutSquare", { a: num(target.a ?? 5), b: num(target.b ?? 1) }),
  gap: ({ values, target, say, num, signed }) => {
    const long = (target.a ?? 5) + (target.b ?? 1);
    const short = (target.a ?? 5) - (target.b ?? 1);
    return say("sidesGap", {
      long: num(values.long ?? 0),
      short: num(values.short ?? 0),
      dLong: signed((values.long ?? 0) - long),
      dShort: signed((values.short ?? 0) - short),
    });
  },
};

const slopeIntercept: Spoken = {
  problem: (c) => {
    const names = controlNames(c.spec);
    const slopeOnly = !names.includes("c");
    const start = fixed(c, "c");
    return join(
      ringText(c, rings(c.target, slopeOnly ? { x: 0, y: start } : undefined)),
      slopeOnly && c.say("pinned", { at: at(c, 0, start) }),
      !names.includes("m") && c.say("slopeFixed", { m: c.num(c.def.solve(c.target, c.spec).m!) })
    );
  },
  now: (c) => c.say("lineNow", { start: c.num(c.values.c ?? 0), m: c.num(c.values.m ?? 0) }),
  gap: (c) => ringGaps(c, rings(c.target), (x) => (c.values.m ?? 0) * x + (c.values.c ?? 0)),
};

const parabolaMode = (spec: ModuleSpec) => {
  const names = controlNames(spec);
  return names.includes("h") || names.includes("k") ? "hk" : names.includes("a") ? "a" : "bc";
};

const parabola: Spoken = {
  problem: (c) => {
    const mode = parabolaMode(c.spec);
    const goal = c.def.solve(c.target, c.spec);
    const rootsView = !controlNames(c.spec).includes("h") && mode === "hk";
    const pin = mode === "a" ? { x: fixed(c, "h"), y: fixed(c, "k") } : undefined;
    return join(
      ringText(c, rings(c.target, pin)),
      pin && c.say("vertexPinned", { at: at(c, pin.x, pin.y) }),
      mode !== "a" && c.say(goal.a! > 0 ? "opensUp" : "opensDown", { a: c.num(Math.abs(goal.a!)) }),
      rootsView && c.say("vertexAcross", { h: c.num(goal.h!) })
    );
  },
  now: (c) => {
    const mode = parabolaMode(c.spec);
    const goal = c.def.solve(c.target, c.spec);
    const v: Values = { ...goal, ...c.values };
    if (mode === "a") return c.say((v.a ?? 0) === 0 ? "flatNow" : v.a! > 0 ? "opensUp" : "opensDown", { a: c.num(Math.abs(v.a ?? 0)) });
    if (mode === "bc") return c.say("leanNow", { c: c.num(v.c ?? 0), b: c.num(v.b ?? 0) });
    const roots = controlNames(c.spec).includes("h") ? undefined : rootsOf(v.a!, v.h!, v.k!);
    return join(
      c.say("vertexNow", { at: at(c, v.h!, v.k!) }),
      roots && (roots.length ? c.say("rootsNow", { list: c.list(roots.map(c.num)) }) : c.say("noRootsNow"))
    );
  },
  gap: (c) => {
    const mode = parabolaMode(c.spec);
    return ringGaps(c, rings(c.target), curve(mode, { ...c.def.solve(c.target, c.spec), ...c.values }));
  },
};

const lineIntersection: Spoken = {
  problem: (c) => join(line(c, c.target.m ?? 1, c.target.b ?? 0), c.say("flatLine", { c: c.num(c.target.c ?? 0) }), c.target.climb === 1 && c.say("climbGiven", { n: c.num((c.target.c ?? 0) - (c.target.b ?? 0)) })),
  gap: (c) =>
    c.say(c.verdict!.delta < 0 ? "crossRight" : "crossLeft", {
      x: c.num(c.values.x ?? 0),
      n: c.num(Math.abs(c.verdict!.delta)),
    }),
};

const linePair: Spoken = {
  problem: ({ target, say, num }) => {
    const { m = 2, b = 1, m2 = 2, b2 = 4 } = target;
    const gapAt = (x: number) => num(Math.abs((m2 - m) * x + b2 - b));
    return join(say("twoLines", { m: num(m), b: num(b), m2: num(m2), b2: num(b2) }), target.gaps === 1 && say("gapsGiven", { left: gapAt(-1), right: gapAt(1) }));
  },
  gap: (c) => {
    const { m = 2, b = 1, m2 = 2, b2 = 4 } = c.target;
    const truth = crossings(m, b, m2, b2);
    if (truth === ENDLESS) return c.say("sameLine");
    if (truth === 0) return c.say("parallel", { gap: c.num(Math.abs(b2 - b)) });
    const x = (b2 - b) / (m - m2);
    return c.say("crossOnce", { at: at(c, x, m * x + b) });
  },
};

const lineRegion: Spoken = {
  problem: (c) => line(c, c.target.m ?? 1, c.target.c ?? 0),
  gap: ({ values, target, say }) =>
    say(values.side !== (target.side ?? 1) ? "sideWrong" : (target.edge ?? 0) ? "edgeMissing" : "edgeExtra"),
};

const planePoint: Spoken = {
  problem: ({ say }) => say("centre"),
  gap: (c) =>
    gapPoint(c, { x: c.values.x ?? 0, y: c.values.y ?? 0 }, { x: c.target.x ?? 0, y: c.target.y ?? 0 }),
};

const vectorMove: Spoken = {
  problem: (c) =>
    c.say("dotToFlag", {
      dot: at(c, c.target.ax ?? 0, c.target.ay ?? 0),
      flag: at(c, c.target.bx ?? 0, c.target.by ?? 0),
    }),
  now: (c) =>
    c.say("moveEnds", {
      at: at(c, (c.target.ax ?? 0) + (c.values.dx ?? 0), (c.target.ay ?? 0) + (c.values.dy ?? 0)),
    }),
  gap: (c) =>
    gapPoint(
      c,
      { x: (c.target.ax ?? 0) + (c.values.dx ?? 0), y: (c.target.ay ?? 0) + (c.values.dy ?? 0) },
      { x: c.target.bx ?? 0, y: c.target.by ?? 0 }
    ),
};

const vectorPath: Spoken = {
  problem: (c) =>
    c.say("twoMoves", {
      u: at(c, c.target.ux ?? 0, c.target.uy ?? 0),
      v: at(c, c.target.vx ?? 0, c.target.vy ?? 0),
    }),
  gap: (c) => {
    const goal = c.def.solve(c.target, c.spec);
    return c.say("tripGap", {
      dx: c.signed(goal.sx! - (c.values.sx ?? 0)),
      dy: c.signed(goal.sy! - (c.values.sy ?? 0)),
    });
  },
};

/** The flag's far corner before any stretch: the F is 1.5 wide and 2 tall, foot at the centre. */
const FLAG_CORNER = { x: 1.5, y: 2 };

const matrixTransform: Spoken = {
  problem: (c) => {
    const t = c.target;
    if (matrixModeOf(c.spec) === "columns") {
      return c.say("landedArrows", {
        across: at(c, t.a ?? 1, t.c ?? 0),
        up: at(c, t.b ?? 0, t.d ?? 1),
        dot: at(c, t.px ?? 0, t.py ?? 0),
      });
    }
    return c.say("flagOutline", {
      w: c.num(FLAG_CORNER.x),
      h: c.num(FLAG_CORNER.y),
      corner: at(c, FLAG_CORNER.x * (t.a ?? 1), FLAG_CORNER.y * (t.d ?? 1)),
    });
  },
  now: (c) =>
    matrixModeOf(c.spec) === "columns"
      ? ""
      : c.say("cornerNow", { corner: at(c, FLAG_CORNER.x * (c.values.a ?? 1), FLAG_CORNER.y * (c.values.d ?? 1)) }),
  gap: (c) => {
    const t = c.target;
    if (matrixModeOf(c.spec) === "columns") {
      const m = { a: t.a ?? 1, b: t.b ?? 0, c: t.c ?? 0, d: t.d ?? 1 };
      const land = applyMatrix(m, { x: t.px ?? 0, y: t.py ?? 0 });
      return gapPoint(c, { x: c.values.mx ?? 0, y: c.values.my ?? 0 }, land);
    }
    return c.say("cornerGap", {
      dx: c.signed(FLAG_CORNER.x * ((t.a ?? 1) - (c.values.a ?? 1))),
      dy: c.signed(FLAG_CORNER.y * ((t.d ?? 1) - (c.values.d ?? 1))),
    });
  },
};

const turnText = (c: SpokenContext, turn: number) =>
  c.say(turn < 0 ? "turnRight" : "turnLeft", { deg: c.num(Math.abs(turn) * 90) });

const marked = (c: SpokenContext) => ({ x: c.values.x ?? 0, y: c.values.y ?? 0 });

const matrixTurn: Spoken = {
  problem: (c) => {
    const { turn, p } = turnCase(c.target, c.spec);
    return join(c.say("dotAt", { at: at(c, p.x, p.y) }), turnText(c, turn));
  },
  gap: (c) => {
    const goal = c.def.solve(c.target, c.spec);
    return gapPoint(c, marked(c), { x: goal.x!, y: goal.y! });
  },
};

const matrixOrder: Spoken = {
  problem: (c) => {
    const pick = (key: string, fallback: number) => c.target[key] ?? fixed(c, key, fallback);
    const stretch = c.say("stretch", { a: c.num(pick("a", 2)), d: c.num(pick("d", 1)) });
    const turn = turnText(c, pick("turn", 1));
    const steps = (c.def.solve(c.target, c.spec).order ?? 0) < 0.5 ? [stretch, turn] : [turn, stretch];
    return join(
      c.say("dotAt", { at: at(c, pick("px", 2), pick("py", 1)) }),
      c.say("firstStep", { step: steps[0]! }),
      c.say("secondStep", { step: steps[1]! })
    );
  },
  gap: (c) => gapPoint(c, marked(c), orderLanding(c.target, c.spec)),
};

const matrixArea: Spoken = {
  problem: (c) => {
    if (areaModeOf(c.spec, c.target) === "diagonal") return c.say("tileArea", { area: c.num(c.target.area ?? 0) });
    const first = c.target.firstAngle ?? fixed(c, "firstAngle", c.target.angle ?? 45);
    if (c.target.answer === undefined) return c.say("firstArrow", { deg: c.num(first) });
    const second = c.target.angle ?? first;
    const up = Math.cos(((second - first) * Math.PI) / 180) < 0 ? -1 : 1;
    return c.say("arrowsAndDots", {
      first: c.num(first),
      second: c.num(second),
      p: at(c, 1, 0),
      q: at(c, 0, (up * fixed(c, "firstLength", 2)) / fixed(c, "secondLength", 2)),
    });
  },
  gap: (c) => {
    if (areaModeOf(c.spec, c.target) === "diagonal") {
      return c.say("areaGap", { made: c.num((c.values.a ?? 1) * (c.values.d ?? 1)), delta: c.signed(c.verdict!.delta) });
    }
    if (c.target.answer !== undefined) return c.say("dotsMeet");
    return c.say("angleGap", { delta: c.signed(c.verdict!.delta) });
  },
};

const matrixInverse: Spoken = {
  problem: (c) => {
    const f = forwardOf(c.target, c.spec);
    return c.say("stretchedTile", { a: c.num(f.a), d: c.num(f.d) });
  },
  gap: (c) => {
    const f = forwardOf(c.target, c.spec);
    const a = f.a * (c.values.a ?? 1);
    const d = f.d * (c.values.d ?? 1);
    return c.say("undoGap", { a: c.num(a), d: c.num(d), da: c.signed(a - 1), dd: c.signed(d - 1) });
  },
};

const mapText = (c: SpokenContext, m: { a: number; b: number; c: number; d: number }) =>
  c.say("map", { across: at(c, m.a, m.c), up: at(c, m.b, m.d) });

const matrixSystem: Spoken = {
  problem: (c) => {
    const m = systemOf(c.target, c.spec);
    return join(c.say("pin", { at: at(c, m.bx, m.by) }), mapText(c, m));
  },
  gap: (c) => {
    const m = systemOf(c.target, c.spec);
    const land = transform(m, marked(c));
    return c.say("pinGap", { at: at(c, land.x, land.y), dx: c.signed(land.x - m.bx), dy: c.signed(land.y - m.by) });
  },
};

const matrixEigenvector: Spoken = {
  problem: (c) => {
    const { target, spec, say, num } = c;
    const image = (deg: number) => probeImage(deg, target, spec).output;
    const i = image(0);
    const j = image(90);
    const map = mapText(c, { a: i.x, c: i.y, b: j.x, d: j.y });
    if (target.answer === undefined) {
      return join(map, target.excludeAngle !== undefined && say("usedTrack", { deg: num(target.excludeAngle) }));
    }
    const letters = landingLetters(target, spec);
    // The two lettered dots sit where the board draws them, for its probe 1.4 long.
    const { output } = probeImage(target.probeAngle ?? 45, target, spec);
    const spots = [
      { x: 1.4 * output.x, y: 1.4 * output.y },
      { x: -1.4 * output.y, y: 1.4 * output.x },
    ];
    const spot = (letter: "a" | "b") => spots[letters[0] === letter ? 0 : 1]!;
    const round = (p: { x: number; y: number }) => at(c, Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10);
    return join(
      map,
      say("twoLandings", { deg: num(target.probeAngle ?? 45), a: round(spot("a")), b: round(spot("b")) })
    );
  },
  gap: ({ target, spec, values, verdict, say, num }) => {
    if (verdict!.kind === "sameTrack") return say("sameTrack", { deg: num(target.excludeAngle ?? 0) });
    const error = target.answer !== undefined ? 90 : probeImage(values.probeAngle ?? 0, target, spec).error;
    return say("offTrack", { deg: num(Math.round(error)) });
  },
};

const around = (c: SpokenContext, theta: number) =>
  c.say("around", { percent: c.num(Math.round((theta / TAU) * 1000) / 10) });

const circleTrig: Spoken = {
  problem: (c) => {
    const { target, spec, say, num } = c;
    const mode = trigModeOf(spec);
    const answering = target.answer !== undefined;
    const still = answering && target.theta !== undefined && around(c, target.theta);
    if (mode === 0) {
      const review = !answering && target.theta === spec.retentionHooks.reviewTarget.theta;
      return join(
        say("circle", { r: num(review ? fixed(c, "reviewRadius", 2) : fixed(c, "radius", 1)) }),
        review && say("rolled", { s: num(fixed(c, "reviewRadius", 2) * (target.theta ?? 0)) }),
        still
      );
    }
    if (mode === 1) return join(say("circle", { r: num(1) }), say("shadows"), still);
    if (mode === 2) {
      return join(
        say("wall", { x: num(fixed(c, "wallX", 1)) }),
        !answering && say("wallMark", { y: num(Math.tan(target.theta ?? 0)) }),
        still
      );
    }
    const area = target.theta === undefined ? floorArea(spec, target) : Math.cos(target.theta) ** 2;
    return join(say("squares", { area: num(area) }), still);
  },
  now: (c) => (c.target.answer === undefined ? around(c, c.values.theta ?? 0) : ""),
  gap: (c) => {
    const { target, values, spec, say, num, signed } = c;
    if (target.answer !== undefined) return gapPicked(c, values.answer, target.answer);
    const theta = values.theta ?? 0;
    const goal = target.theta ?? 0;
    const mode = trigModeOf(spec);
    if (mode === 1) {
      return say("shadowGap", {
        dx: signed(Math.cos(theta) - Math.cos(goal)),
        dy: signed(Math.sin(theta) - Math.sin(goal)),
      });
    }
    if (mode === 2) {
      const strike = wallStrike(theta);
      return strike === null || strike === undefined || !Number.isFinite(strike)
        ? say("noStrike")
        : say("strikeGap", { y: num(strike), delta: signed(strike - Math.tan(goal)) });
    }
    return say("turnGap", { delta: signed(mode === 0 ? theta - goal : angleDelta(theta, goal)) });
  },
};

const circleWave: Spoken = {
  problem: (c) => {
    const goal = c.def.solve(c.target, c.spec);
    return c.say("ghostWave", {
      height: c.num(goal.amplitude ?? 0),
      n: c.num(((goal.frequency ?? 0) * fixed(c, "timeSpan", TAU)) / TAU),
    });
  },
  gap: (c) => {
    const goal = c.def.solve(c.target, c.spec);
    return c.say("waveGap", {
      dh: c.signed((c.values.amplitude ?? 0) - (goal.amplitude ?? 0)),
      dn: c.signed((((c.values.frequency ?? 0) - (goal.frequency ?? 0)) * fixed(c, "timeSpan", TAU)) / TAU),
    });
  },
};

const growthRace: Spoken = {
  problem: ({ target, say, num }) => {
    const race = raceOf(target);
    return join(
      say("raceBlue", { start: num(race.linearStart), gain: num(race.gain) }),
      // In practice amber's factor is the learner's to set, so it is not stated as a fact.
      target.growth_base_b === undefined
        ? say("raceAmber", { start: num(race.start), base: num(race.base) })
        : say("raceAmberOpen", { start: num(race.start) })
    );
  },
  gap: (c) => {
    const { target, values, verdict, say, num, signed } = c;
    const race = raceOf(target);
    const base = values.growth_base_b ?? race.base;
    if (verdict!.kind === "wrongBase") return say("baseGap", { base: num(base), delta: signed(base - race.base) });
    const step = values.answer ?? 0;
    const h = heights({ ...race, base }, step);
    return say("raceGap", {
      step: num(step),
      blue: num(h.blue),
      amber: num(h.amber),
      delta: signed(step - c.def.solve(target, c.spec).answer!),
    });
  },
};

const exponentRibbon: Spoken = {
  problem: ({ target, say, num }) =>
    target.answer === undefined
      ? say("ribbonGoal", { length: num(2 ** (target.exponent_x ?? 0)) })
      : say("ribbonStep", { x: num(target.exponent_x ?? 0) }),
  gap: (c) => {
    const truth = 2 ** (c.target.exponent_x ?? 0);
    if (c.target.answer !== undefined) return gapPicked(c, c.values.answer, truth);
    const made = 2 ** (c.values.exponent_x ?? 0);
    return c.say("ribbonGap", { made: c.num(made), delta: c.signed(made - truth) });
  },
};

const compoundGrowth: Spoken = {
  problem: (c) => c.say("startBar", { start: c.num(compoundCase(c.target, c.spec).start) }),
  gap: (c) => {
    const task = compoundCase(c.target, c.spec);
    if (c.verdict!.kind === "wrongCount") {
      return c.say("countGap", { delta: c.signed((c.values.split_count_n ?? 1) - task.n) });
    }
    return gapPicked(c, c.values.height_y, c.def.solve(c.target, c.spec).height_y!);
  },
};

const doublingMachine: Spoken = {
  problem: (c) => {
    const m = machineCase(c.target, c.spec);
    return join(
      c.say("machine", { start: c.num(m.start), base: c.num(m.base) }),
      m.countChoice && c.say("barAt", { height: c.num(m.height) })
    );
  },
  gap: (c) => {
    const m = machineCase(c.target, c.spec);
    return m.countChoice ? gapPicked(c, c.values.answer, m.steps) : gapPicked(c, c.values.target_value_y, m.height);
  },
};

const logRuler: Spoken = {
  problem: (c) =>
    join(
      c.target.ruler_warp_factor !== undefined && c.say("warpFirst"),
      c.say("ruler", { list: c.list([2, 3, 5].map((v) => c.num(Math.round(Math.log10(v) * 1000) / 1000))) })
    ),
  gap: (c) =>
    c.verdict!.kind === "unwarped"
      ? c.say("warpGap", { delta: c.signed((c.values.ruler_warp_factor ?? 0) - 1) })
      : c.say("spotGap", { delta: c.signed(c.verdict!.delta) }),
};

const calculusSlope: Spoken = {
  problem: (c) => {
    const { mode, anchor, straight } = slopeCase(c.target, c.spec);
    if (mode === 3) return c.say("slopeTrail", { left: c.num(-1), middle: c.num(0), right: c.num(1) });
    if (mode === 2) return straight ? line(c, 3, 1) : c.say("bowl");
    return join(c.say("bowl"), c.say("restingPin", { at: at(c, anchor, anchor * anchor) }));
  },
  now: (c) => {
    const { mode, anchor } = slopeCase(c.target, c.spec);
    if (mode === 3) {
      const x = c.values.surfer_x ?? 0;
      return c.say("trailNow", { x: c.num(x), y: c.num(3 * x * x - 3) });
    }
    if (mode === 2) return "";
    const gap = c.values.step_gap_h ?? 3;
    const x = anchor + gap;
    return c.say("bridgeNow", { at: at(c, x, x * x), m: c.num(bridgeSlope(anchor, gap)) });
  },
  gap: (c) => {
    const { mode } = slopeCase(c.target, c.spec);
    const goal = c.def.solve(c.target, c.spec);
    if (mode === 1) return gapPicked(c, c.values.answer, goal.answer!);
    if (mode === 2) {
      if (c.values.answer === goal.answer) return gapSetting(c);
      const trail = slopeGraph(c.values.answer ?? 0, -1);
      return c.say("trailGap", { y: c.num(trail), delta: c.signed(trail - slopeGraph(goal.answer!, -1)) });
    }
    const dx = (c.values.surfer_x ?? 0) - goal.surfer_x!;
    return Math.abs(dx) > 0.05 + EPS
      ? c.say("spotGap", { delta: c.signed(dx) })
      : c.say(goal.answer! > 0 ? "headsUp" : "headsDown");
  },
};

const calculusArea: Spoken = {
  problem: (c) =>
    "sweep_x" in c.target
      ? c.say("arch", { list: c.list([0, 1, 2, 3, 4].map((x) => at(c, x, edgeHeight(x)))) })
      : join(line(c, 2, 0), c.say("wallStart", { x: c.num(fixed(c, "left_bound_a")) })),
  gap: (c) => {
    if ("sweep_x" in c.target) {
      const x = c.target.sweep_x ?? 2;
      const dx = (c.values.sweep_x ?? 0) - x;
      return Math.abs(dx) > 0.05 + EPS
        ? c.say("spotGap", { delta: c.signed(dx) })
        : join(
            gapPicked(c, c.values.answer, edgeHeight(x)),
            c.verdict!.kind === "total" && c.say("wasTotal", { area: c.num(areaAt(x)) })
          );
    }
    const a = fixed(c, "left_bound_a");
    const b = c.values.right_bound_b ?? 0;
    const goal = (c.target.right_bound_b ?? 2) ** 2 - a * a;
    if (c.verdict!.kind === "coarse") {
      const sum = leftSum(a, b, c.values.slice_count_n ?? 4);
      return c.say("stripsGap", { made: c.num(sum), delta: c.signed(sum - goal) });
    }
    return c.say("areaGap", { made: c.num(b * b - a * a), delta: c.signed(b * b - a * a - goal) });
  },
};

/** The program line by line; `gaps` are the lines whose number the learner has not filled in yet. */
const programText = (c: SpokenContext, prog: Stmt[], gaps: number[] = []) =>
  join(
    ...prog.map((s, i) =>
      isBlank(s) ? c.say("codeBlank", { n: i + 1 }) : c.say("codeLine", { n: i + 1, code: spans(s).map((p) => (p.kind === "lit" && gaps.includes(i) ? c.say("codeGap") : p.text)).join("").replace(/-/g, "−") })
    )
  );

const nameBox: Spoken = {
  problem: (c) => {
    const mode = codeModeOf(c.spec);
    if (c.target.write !== 1) return programText(c, program(mode, c.target));
    if (mode === SWAP) return c.say("goalSwap", { a: c.num(c.target.a ?? 0), b: c.num(c.target.b ?? 0) });
    return c.say("goalPrint", { goal: c.num(c.target.goal ?? 0) });
  },
  now: (c) => {
    if (c.target.write !== 1) return "";
    const mode = codeModeOf(c.spec);
    const gaps = Object.entries(slotNames(mode, true)).filter(([, name]) => c.values[name] === undefined);
    return programText(c, program(mode, { ...c.target, ...c.values }), gaps.map(([i]) => Number(i)));
  },
  gap: (c) => {
    const mode = codeModeOf(c.spec);
    const label = (value: number | undefined) => options(mode, c.target).find((o) => o.value === value)?.label ?? "";
    if (c.target.write !== 1) {
      return c.say("printedGap", { picked: label(c.values.printed), printed: output(program(mode, c.target)).join(" ") });
    }
    const prog = program(mode, { ...c.target, ...c.values });
    const { error } = runTo(prog, prog.length);
    const printed = output(prog).join(" ");
    const goal = mode === SWAP ? `${c.target.b ?? 0} ${c.target.a ?? 0}` : String(c.target.goal ?? 0);
    return error === undefined ? c.say("writtenGap", { printed, goal }) : `${c.word("code.aria.error", { n: error + 1 })}.`;
  },
};

const valueKinds: Spoken = {
  problem: (c) => {
    const { a = 0, b = 0, aText = 0, bText = 0, write, goal = 1 } = c.target;
    if (write !== 1) {
      return c.say("printPlus", {
        left: c.say(aText ? "valueText" : "valueNumber", { v: a }),
        right: c.say(bText ? "valueText" : "valueNumber", { v: b }),
      });
    }
    return join(
      c.say("valuesOnly", { a, b }),
      goal === ERROR ? c.say("goalError") : c.say("goalPrint", { goal: resultLabel(goal as 0 | 1, a, b) })
    );
  },
  gap: (c) => {
    const { a = 0, b = 0, aText = 0, bText = 0, write, goal = 1 } = c.target;
    const name = (r: 0 | 1 | 2) => resultLabel(r, a, b);
    if (write === 1) {
      return c.say("writtenGap", {
        printed: name(resultOf(c.values.aText ?? 0, c.values.bText ?? 0)),
        goal: name(goal as 0 | 1 | 2),
      });
    }
    return c.say("printedGap", {
      picked: c.values.result === undefined ? "" : name(c.values.result as 0 | 1 | 2),
      printed: name(resultOf(aText, bText)),
    });
  },
};

/**
 * The breadboard has one question per lesson mode (`fixed.mode`) and several kinds of task (`gateKind`).
 * The small boards of a pick-a-board gate describe their own parts, and the bench says whether its LED is
 * lit: neither is repeated here.
 */
/** A swap's two currents, or the one the learner's resistor lets through, as the board writes them. */
const milliamps = (amps: number) => `${Math.round(amps * 1000)} mA`;
const swapOf = (c: SpokenContext) => {
  const [before, after] = modeDef(5)!.compare!({ fixed: c.spec.stage2Exploration.fixed ?? {}, target: c.target });
  return { from: milliamps(loopAmps(before)), to: milliamps(loopAmps(after)) };
};
const lets = (c: SpokenContext, ohms: number, color?: number) => {
  const fixedValues = c.spec.stage2Exploration.fixed ?? {};
  const scene = modeDef(4)!.working({ fixed: { ...fixedValues, ohms, ...(color === undefined ? {} : { color }) }, target: {} });
  return c.say("breadboard.lets", { ohms: formatOhms(ohms), amps: milliamps(loopAmps(scene)) });
};

const breadboard: Spoken = {
  problem: (c) => {
    const { target } = c;
    const mode = fixed(c, "mode");
    const kind = gateKind(mode, target);
    const say = (key: string, vars?: Record<string, string | number>) => c.say(`breadboard.${key}`, vars);
    if (kind === "free") {
      const { build, layout } = modeDef(mode)!.free!({ fixed: c.spec.stage2Exploration.fixed ?? {}, target });
      return join(say("rows"), layout.rails && say("rails"), target.turned === 1 && say("turned"), say("parts", { parts: describeBuild(build, c.word) }));
    }
    if (mode === 2) {
      if (kind !== "strip") return say("rows");
      const { build } = modeDef(mode)!.bench({}, { fixed: c.spec.stage2Exploration.fixed ?? {}, target });
      const parts = describeBuild({ parts: build.parts.filter((p) => p.id !== "w+") }, c.word);
      return join(say("rows"), say("parts", { parts }), say("freeWire"));
    }
    if (mode === 3) {
      if (kind === "build") return say("loopParts");
      // The change the learner predicts starts from the other state.
      return join(say(target.side === 1 ? "ledFirst" : "switchFirst"), say(target.closed === 1 ? "startsOpen" : "startsClosed"));
    }
    if (mode === 4) return join(say("rails"), say(kind === "build" ? "resistorFree" : "columns"));
    if (mode === 5) {
      if (kind === "build") return join(say("rails"), say("resistorChoice"));
      return join(say("rails"), say("swap", { from: formatOhms(target.fromOhms ?? 220), to: formatOhms(target.toOhms ?? 1000) }), target.amps === 1 && say("flowsNow", swapOf(c)));
    }
    if (mode === 6) {
      const volts = fixed(c, "volts", 5);
      const bite = biteOf(target.color);
      const known = kind === "build" || target.bar === 1;
      return join(
        say("rails"),
        say("bite", { bite: `${c.num(bite)} V`, volts: `${c.num(volts)} V` }),
        known && say("leftOver", { left: `${c.num(volts - bite)} V` }),
        say("goalIs", { goal: `${c.num(target.milliamps ?? 20)} mA` })
      );
    }
    if (mode === 7) return join(say("rails"), say(kind === "build" ? "twoLeds" : target.layout === 1 ? "branched" : "chained"));
    if (mode === 8) return join(say("rails"), say(kind === "board" ? "columns" : target.legs === undefined ? "knobIn" : "knobFree"));
    const turned = target.turned === 1;
    return join(
      turned && say("turned"),
      kind !== "build" ? say("columns") : mode === 0 ? say("leads") : say(turned ? "plusRight" : "plusLeft"),
      kind === "build" && target.legs === 1 && say("legs")
    );
  },
  gap: (c) => {
    const { target, values, verdict } = c;
    const mode = fixed(c, "mode");
    const kind = gateKind(mode, target);
    const say = (key: string, vars?: Record<string, string | number>) => c.say(`breadboard.${key}`, vars);
    // The bench names the fault in the learner's own wiring, with its holes.
    if (kind === "free") return "";
    // Where the resistor went wrong, on a picked board or in the learner's own build.
    const place = mode === 4 && say(verdict?.kind === "parallel" ? "besideLed" : verdict?.kind === "bypass" ? "sameColumn" : "noResistor");
    if (place && kind === "build") return place;
    if (mode === 5) return kind === "build" ? lets(c, nearestStop(values.ohms ?? 220)) : say("swapped", { ohms: formatOhms(target.toOhms ?? 1000), ...swapOf(c) });
    if (mode === 6) {
      const ohms = kind === "build" ? nearestStop(values.ohms ?? 330) : (values.answer ?? 0);
      return join(lets(c, ohms, kind === "build" ? values.color : target.color), say("goalIs", { goal: `${c.num(target.milliamps ?? 20)} mA` }));
    }
    // How the knob's legs were wired, on a picked board or in the learner's own build.
    const wiring = mode === 8 && say(verdict?.kind === "bypass" ? "sameLegs" : (verdict?.kind ?? "notWired"));
    if (wiring && kind === "build") return target.legs === undefined ? say("knobOhms", { ohms: formatOhms(Math.round((values.turn ?? 0) * fixed(c, "potOhms", 1000))) }) : wiring;
    if (mode === 7) {
      const def = modeDef(mode)!;
      const ctx = { fixed: c.spec.stage2Exploration.fixed ?? {}, target };
      const shine = (s: Scene, id: string) => milliamps(loopAmps(s, id));
      if (kind !== "build") return say("pulled", { from: shine(def.outcome!(ctx, false), "led2"), to: shine(def.outcome!(ctx, true), "led2") });
      const bench = def.bench(values, ctx);
      return say("litCount", { n: ["led1", "led2"].filter((id) => loopAmps(bench, id) > 0).length });
    }
    if (kind === "board") {
      const i = gateCodes(mode, target).indexOf(values.answer ?? -1);
      // The wrong-column board always puts the wire two columns to the left of the long leg.
      return say("onBoard", { letter: "ABCD"[i] ?? "", what: place || wiring || say(verdict?.kind ?? "open", { n: c.num(2) }) });
    }
    if (kind === "outcome") return say(target.closed === 1 ? "runs" : "stops");
    if (kind === "strip") {
      const hole = endHole(values.column ?? 1, values.row ?? 0, fixed(c, "columns", 10));
      const off = (values.column ?? 1) - STRIP_COLUMN;
      const across = !sameStrip(`${hole[0]}${STRIP_COLUMN}`, stripTarget(target));
      return join(off !== 0 && say("endColumns", { hole, delta: c.signed(off) }), across && say("endAcross", { hole }));
    }
    if (mode === 0) return join(values.outWire === 0 && say("plusLoose"), values.backWire !== 1 && say("minusLoose"));
    if (mode === 1) return say("reversed");
    const open = values.closed === 0;
    return join(
      open !== (target.lit === 0) && say(open ? "stillOpen" : "stillClosed"),
      target.side !== undefined && values.side !== target.side && say(values.side === 1 ? "isAfter" : "isBefore")
    );
  },
};

const places = (c: SpokenContext, days: Example[]) => c.list(days.map((d) => at(c, d.x, d.y)));
const tenth = (n: number) => Math.round(n * 10) / 10;

/** A rule fitted to examples: the dots are drawn, the rule itself only once it is set or can be turned. */
const ruleFit: Spoken = {
  problem: (c) => {
    const mode = ruleMode(c.spec);
    if (mode === 3) return c.say("examplesAt", { list: places(c, setOf(c.target).seen) });
    if (mode === 2) {
      if (c.target.build === 1) return join(c.say("examplesAt", { list: places(c, missDays(c.target)) }), c.say("ruleStart"));
      return c.say("ruleGaps", { list: c.list(misses(missDays(c.target), c.target.w ?? 1).map(c.signed)) });
    }
    return join(
      c.say("examplesAt", { list: places(c, pastDays(c.target)) }),
      c.target.build === 1 ? c.say("ruleStart") : c.say("newDay", { x: c.num(c.target.ask ?? 0) })
    );
  },
  now: (c) =>
    ruleMode(c.spec) === 3
      ? (c.values.fresh ?? 0) >= 0.5 ? c.say("freshAt", { list: places(c, setOf(c.target).fresh) }) : ""
      : c.values.w === undefined || (ruleMode(c.spec) === 2 && c.target.build !== 1) ? "" : c.say("slopeFixed", { m: c.num(c.values.w) }),
  gap: (c) => {
    const mode = ruleMode(c.spec);
    if (mode === 3) {
      const { seen, fresh } = setOf(c.target);
      const miss = (bends: number) => tenth(ruleMiss(fitRule(seen, bends), fresh));
      return c.say("bendGap", { yours: c.num(miss(c.values.rule ?? 0)), best: c.num(Math.min(...bendChoices(c.target).map(miss))) });
    }
    if (c.target.build === 1) {
      if (mode === 1) return gapSetting(c);
      const days = missDays(c.target);
      return c.say("tiltGap", { made: c.num(tenth(tiles(days, c.values.w ?? 0))), best: c.num(tenth(tiles(days, bestTilt(days)))) });
    }
    const goal = c.def.solve(c.target, c.spec);
    return mode === 2 ? gapPicked(c, c.values.total, goal.total!) : gapPicked(c, c.values.guess, goal.guess!);
  },
};

/** The valley of misses: in the fog only the ground under the ball can be told. */
const downhill: Spoken = {
  problem: (c) => {
    const v = valleyOf(c.target);
    const from = c.target.at ?? 1;
    if (hillMode(c.spec) === 1) return c.target.build === 1 ? c.say("fogFind") : c.say("fog", { m: c.signed(slopeAt(v, from)) });
    const start = { x: c.num(from), low: c.num(v.low) };
    return c.target.build === 1 ? c.say("walkFind", start) : c.say("walkFirst", { ...start, next: c.num(tenth(walk(v, from, c.target.rate ?? 1, 1)[1]!)) });
  },
  now: (c) =>
    hillMode(c.spec) === 1 && c.target.build === 1
      ? c.say("ballNow", { x: c.num(c.values.w ?? 0), m: c.signed(slopeAt(valleyOf(c.target), c.values.w ?? 0)) })
      : "",
  gap: (c) => {
    const v = valleyOf(c.target);
    const from = c.target.at ?? 1;
    if (hillMode(c.spec) === 1) {
      return c.target.build === 1 ? c.say("spotGap", { delta: c.signed((c.values.w ?? 0) - v.low) }) : c.say("groundAsks", { step: c.signed(-slopeAt(v, from)) });
    }
    const rate = c.target.build === 1 ? (c.values.rate ?? 0) : (c.target.rate ?? 1);
    return c.say("walkGap", { n: c.num(tenth(Math.abs(walk(v, from, rate, WALK).at(-1)! - v.low))) });
  },
};

const percent = (c: SpokenContext, share: number) => c.num(Math.round(share * 100));

const neuron: Spoken = {
  problem: (c) => {
    const p = c.target;
    if (neuronMode(c.spec) === 2) {
      if (p.build === 1) return c.say("lampFind", { lo: c.num(p.lo ?? 0), hi: c.num(p.hi ?? 0) });
      return c.say("lampGets", { t: c.num(p.t ?? 0), x: c.num(p.x ?? 0), add: c.num(p.add ?? 0) });
    }
    const wires = wiresOf(p);
    const list = (from: number) => c.list(wires.slice(from).map(({ w, on }) => c.say(on ? "wireOn" : "wireOff", { w: c.signed(w) })));
    if (p.build === 1) return c.say("wiresFind", { list: list(1), want: c.num(p.want ?? 0) });
    const drawn = wires.filter((w) => w.on).slice(0, -1).reduce((sum, { w }) => sum + w, 0);
    return join(c.say("wires", { list: list(0) }), p.part === 1 && c.say("stepsTo", { n: c.num(drawn) }));
  },
  gap: (c) => {
    const p = c.target;
    if (neuronMode(c.spec) === 2) {
      if (p.build === 1) {
        const [lo, hi, t] = [p.lo ?? 0, p.hi ?? 0, c.values.t ?? 0];
        return c.say("lampLights", { lo: c.num(lo), a: percent(c, light(lo, t)), hi: c.num(hi), b: percent(c, light(hi, t)) });
      }
      const [x, t] = [p.x ?? 0, p.t ?? 0];
      return c.say("lampGap", { from: percent(c, light(x, t)), to: percent(c, light(x + (p.add ?? 0), t)) });
    }
    return p.build === 1 ? gapSetting(c) : gapPicked(c, c.values.total, c.def.solve(p, c.spec).total!);
  },
};

const neuronBorder: Spoken = {
  problem: (c) => {
    const p = c.target;
    if (p.ax !== undefined) {
      const days = askedDays(p).map(([x, y], i) => c.say("dayAt", { name: "ABC"[i]!, at: at(c, x, y) }));
      return c.say("dayWires", { w1: c.signed(p.w1 ?? 1), w2: c.signed(p.w2 ?? 1), t: c.num(p.t ?? 0), list: c.list(days) });
    }
    const set = daysOf(p);
    const days = (lit: boolean) => c.list(set.days.filter((d) => shouldLight(set, d) === lit).map(([x, y]) => at(c, x, y)));
    return c.say("daysLit", { lit: days(true), dark: days(false) });
  },
  gap: (c) => {
    const p = c.target;
    if (p.ax !== undefined) {
      const day = c.values.day ?? 1;
      return c.say("dayGap", { name: "ABC"[day - 1]!, sum: c.num(daySum(p, askedDays(p)[day - 1]!)), t: c.num(p.t ?? 0) });
    }
    if (p.build === 1) return c.say("daysWrong", { n: c.num(c.verdict?.delta ?? 0) });
    const set = daysOf(p);
    const best = bestBorder(set);
    const left = wrongDays(set, (d) => past(best, d) > 0).length;
    return borderMode(c.spec) === 2 && left > 0 ? c.say("singleWrong", { n: c.num(left) }) : c.say("oneWorks");
  },
};

/** Which strokes light is what a sighted learner compares; the digit they fit is the answer, so it stays unsaid. */
const digitLayers: Spoken = {
  problem: (c) => c.say("strokesLit", { list: c.list(strokesOf(dotsOf(c.target)).flatMap((v, i) => (v > 0.5 ? [c.word(`digits.strokes.${STROKES[i]}`)] : []))) }),
  gap: (c) => {
    const shares = sharesOf(strokesOf(dotsOf(c.target)));
    const best = percent(c, shares[answerOf(c.target)]!);
    const picked = c.values.digit ?? UNSURE;
    return picked === UNSURE ? c.say("digitBest", { best }) : c.say("digitGap", { yours: percent(c, shares[picked]!), best });
  },
};

const blameChain: Spoken = {
  problem: (c) => {
    const p = c.target;
    const mode = blameMode(c.spec);
    if (mode === 1) {
      const links = linksOf(p);
      const list = c.list(links.map(c.num));
      if (p.build === 1) return c.say("chainFind", { list, want: c.signed(p.want ?? 0) });
      return join(c.say("chainTurn", { n: c.num(p.n ?? 1), list }), p.part === 1 && c.say("chainPart", { n: c.num(travel(p.n ?? 1, links).at(-2)!) }));
    }
    if (mode === 2) {
      const inputs = inputsOf(p);
      return join(
        c.say("shareAsk", { gap: c.signed(p.gap ?? 1), inputs: c.list(inputs.map((i) => c.num(i.x))), wires: c.list(inputs.map((i) => c.num(i.w))) }),
        p.first === 1 && c.say("shareFirst", { n: c.signed(wireChanges(p)[0]!) })
      );
    }
    const list = c.list(votesOf(p).map(c.signed));
    if (p.build === 1) return c.say("votesFind", { list, want: c.signed(p.want ?? 0) });
    return join(c.say("votes", { list }), p.sum === 1 && c.say("votesSum", { n: c.num(votesOf(p).reduce((a, b) => a + b, 0)) }));
  },
  gap: (c) => {
    if (c.target.build === 1) return gapSetting(c);
    const mode = blameMode(c.spec);
    if (mode === 2) return c.say("shareGap", { list: c.list(wireChanges(c.target).map((n) => (n === 0 ? c.num(0) : c.signed(n)))) });
    const goal = c.def.solve(c.target, c.spec);
    return mode === 1 ? gapPicked(c, c.values.moved, goal.moved!) : gapPicked(c, c.values.step, goal.step!);
  },
};

const twinValleys: Spoken = {
  problem: (c) => {
    const p = c.target;
    const tilt = p.tilt ?? 0.4;
    const { left, right, hill } = levels(tilt);
    const land = c.say("twoValleys", { deep: c.num(tenth(tilt > 0 ? left : right)), shallow: c.num(tenth(tilt > 0 ? right : left)), hill: c.num(tenth(hill)) });
    if (p.build === 1) return join(land, c.say("ballFind"));
    const start = p.at ?? 1.5;
    return join(land, c.say("ballsStart", { a: c.num(start), b: c.num(p.to ?? 6.5) }), p.one === 1 && c.say("ballOne", { n: c.num(tenth(roll(tilt, start).at(-1)!)) }));
  },
  gap: (c) => {
    const rest = (from: number) => c.num(tenth(roll(c.target.tilt ?? 0.4, from).at(-1)!));
    if (c.target.build === 1) return c.say("ballEnd", { a: rest(c.values.at ?? 1.5) });
    return c.say("ballsEnd", { a: rest(c.target.at ?? 1.5), b: rest(c.target.to ?? 6.5) });
  },
};

const tokenCutter: Spoken = {
  problem: (c) => join(c.say("tokenText", { text: sampleOf(c.target).text, list: c.list(shelfOf(c.target)) }), c.target.part === 1 && c.say("tokenFirst", { list: c.list(piecesOf(c.target)[0]!) })),
  gap: (c) => c.say("tokenCuts", { list: c.list(piecesOf(c.target).flat()) }),
};

const wordArrows: Spoken = {
  problem: (c) => {
    const p = c.target;
    const mode = arrowMode(c.spec);
    if (mode === 1) {
      const { from, to, ask, answer, back, near } = placesOf(sceneOf(p));
      const step = stepOf(sceneOf(p));
      const around = [near, answer, back].sort((a, b) => a.word.localeCompare(b.word)).map(({ word, at: [x, y] }) => c.say("wordAt", { word, at: at(c, tenth(x), tenth(y)) }));
      return c.say("stepWords", { a: from.word, b: to.word, dx: c.signed(step[0]), dy: c.signed(step[1]), c: ask.word, at: at(c, ...ask.at), list: c.list(around) });
    }
    if (mode === 2) {
      const [a, b, d] = offers(p).map((o) => at(c, ...o));
      return join(c.say("arrowsAsk", { at: at(c, ...asked(p)), a: a!, b: b!, c: d! }), p.one === 1 && c.say("arrowFirst", { n: c.num(scoresOf(p)[0]!) }));
    }
    const { first, last, fact } = factOf(p);
    const [x, y] = partsOf(p);
    return join(c.say("factName", { name: nameOf(p), x: c.num(x), y: c.num(y), first, last, fact, t: c.num(ENOUGH) }), p.sum === 1 && c.say("factSum", { n: c.num(x + y) }));
  },
  gap: (c) => {
    const mode = arrowMode(c.spec);
    if (mode === 1) return c.say("stepEnds", { word: sceneOf(c.target).answer });
    if (mode === 2) return c.say("arrowScores", { list: c.list(scoresOf(c.target).map(c.num)) });
    return c.say("factBorder", { n: c.signed(partsOf(c.target).reduce((a, b) => a + b, 0) - ENOUGH) });
  },
};

const attention: Spoken = {
  problem: (c) => {
    const p = c.target;
    if (lookMode(c.spec) === 2) {
      const s = sentenceOf(p);
      return join(c.say("lookText", { text: s.words.join(" "), word: s.words[s.asks]! }), p.later === 1 && c.say("lookLater"));
    }
    const scores = scoresIn(p);
    if (p.build === 1) return c.say("shareFind", { list: c.list(scores.slice(1).map(c.num)), want: c.num(p.want ?? 0) });
    const others = lookShares(scores).filter((_, i) => i !== topOf(scores)).map((v) => c.num(asPercent(v)));
    return join(c.say("shareScores", { list: c.list(scores.map(c.num)) }), p.rest === 1 && c.say("shareRest", { list: c.list(others) }));
  },
  gap: (c) => {
    if (lookMode(c.spec) === 2) {
      const s = sentenceOf(c.target);
      return c.say("lookGets", { word: s.words[s.helper]!, n: c.num(asPercent(looks(s, s.asks)[s.helper]!)) });
    }
    const scores = scoresIn(c.target.build === 1 ? { ...c.target, s1: c.values.s1 ?? 1 } : c.target);
    return c.say("sharesAre", { list: c.list(lookShares(scores).map((v) => c.num(asPercent(v)))) });
  },
};

/** Keyed like `INTERACTIVES`. A published lesson whose board is missing here fails `spoken.test.tsx`. */
export const SPOKEN: Record<string, Spoken> = {
  "area-product": areaProduct,
  "binomial-square": binomialSquare,
  "complete-square": completeSquare,
  "algebra-tiles": algebraTiles,
  "difference-of-squares": differenceOfSquares,
  "slope-intercept": slopeIntercept,
  parabola,
  "line-intersection": lineIntersection,
  "line-pair": linePair,
  "line-region": lineRegion,
  "plane-point": planePoint,
  "vector-move": vectorMove,
  "vector-path": vectorPath,
  "matrix-transform": matrixTransform,
  "matrix-turn": matrixTurn,
  "matrix-order": matrixOrder,
  "matrix-area": matrixArea,
  "matrix-inverse": matrixInverse,
  "matrix-system": matrixSystem,
  "matrix-eigenvector": matrixEigenvector,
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
  breadboard,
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
};
