import type { ModuleSpec } from "@versado/core";
import { useId } from "react";
import { bandColor, clamp, fmt, GROUND, INK, MISS, MUTE, SEAM, signed } from "../bands";
import { Arrow, lerp, PlaneGrid, sceneLabel, span, Svg, Tag, usePlane } from "./board-kit";
import { PlaneHandle, RAIL_CROSS, RAIL_GUTTER, Rails, useBoardInput } from "./rail";
import type { BoardProps, ControlDef, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * Words as places and arrows (Artificial Intelligence, chapter 4). `stage2Exploration.fixed.mode`:
 *  1 step:  one step carries the same change of meaning from word to word;
 *  2 agree: an arrow asks, others are scored by how far they go its way;
 *  3 fact:  a word whose arrow crosses a border gets a fact added to it.
 * Words that go in are blue, what the machine learnt (steps, candidates, borders, facts) violet, results ink.
 * The words are English examples, like the lessons. Real models use thousands of directions, not two.
 */
const W = 340;
const blue = bandColor("blue");
const violet = bandColor("violet");

export const arrowMode = (spec?: ModuleSpec) => spec?.stage2Exploration.fixed?.mode ?? 1;
type Pt = readonly [number, number];

// ── 1 Step ─────────────────────────────────────────────────────────────────────────────────────────

export interface Scene {
  /** The step that is shown, from one word to another. */
  pair: readonly [string, string];
  ask: string;
  answer: string;
  /** Where the step taken backwards ends, and the word that simply lies closest. */
  back: string;
  near: string;
  layout: number;
}
export const SCENES: Scene[] = [
  { pair: ["pond", "lake"], ask: "town", answer: "city", back: "village", near: "street", layout: 0 },
  { pair: ["village", "town"], ask: "lake", answer: "sea", back: "pond", near: "boat", layout: 1 },
  { pair: ["day", "week"], ask: "minute", answer: "hour", back: "second", near: "clock", layout: 2 },
  { pair: ["cool", "warm"], ask: "water", answer: "steam", back: "ice", near: "cup", layout: 3 },
  { pair: ["puppy", "dog"], ask: "child", answer: "adult", back: "baby", near: "school", layout: 0 },
  { pair: ["child", "adult"], ask: "chick", answer: "hen", back: "egg", near: "nest", layout: 3 },
  { pair: ["minute", "hour"], ask: "week", answer: "month", back: "day", near: "diary", layout: 1 },
];
/** Three chains to explore: back, middle and on. */
export const CHAINS = [["village", "town", "city"], ["pond", "lake", "sea"], ["minute", "hour", "day"]] as const;

const LAYOUTS: { step: Pt; pair: Pt; ask: Pt; near: Pt }[] = [
  { step: [3, 2.2], pair: [1, 5.6], ask: [4.4, 2.9], near: [6.1, 2] },
  { step: [-3, 2.2], pair: [9, 5.6], ask: [5.6, 2.9], near: [3.9, 2] },
  { step: [1.2, 2.9], pair: [1.6, 4.7], ask: [6, 3.8], near: [7.9, 3.3] },
  { step: [-1.2, 2.9], pair: [8.4, 4.7], ask: [4, 3.8], near: [2.1, 3.3] },
];
const plus = (a: Pt, b: Pt, k = 1): Pt => [a[0] + b[0] * k, a[1] + b[1] * k];
const minus = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
/** Real words never sit exactly one step on, only close to it. */
const off = (step: Pt): Pt => [step[0] > 0 ? 0.25 : -0.25, -0.15];
export interface Place {
  word: string;
  at: Pt;
}
export function placesOf(scene: Scene): Record<"from" | "to" | "ask" | "answer" | "back" | "near", Place> {
  const l = LAYOUTS[scene.layout]!;
  return {
    from: { word: scene.pair[0], at: l.pair },
    to: { word: scene.pair[1], at: plus(l.pair, l.step) },
    ask: { word: scene.ask, at: l.ask },
    answer: { word: scene.answer, at: plus(plus(l.ask, l.step), off(l.step)) },
    back: { word: scene.back, at: plus(plus(l.ask, l.step, -1), off(l.step)) },
    near: { word: scene.near, at: l.near },
  };
}
export const stepOf = (scene: Scene) => LAYOUTS[scene.layout]!.step;
export const sceneOf = (p: Values) => SCENES[p.scene ?? 0] ?? SCENES[0]!;
const STEP_ON: Pt = [3, 1.8];
const MIDDLES: Pt[] = [[4.3, 6.9], [4.7, 4.5], [5, 2.1]];
export const PICKS = ["answer", "back", "near", "to"] as const;

const HS = 312;
function StepBoard({ spec, stage, values, target, verdict, anchorT, guide }: BoardProps) {
  const s = usePlane({ width: W, height: HS, pad: 22, xMin: 0, xMax: 10, yMin: 0, yMax: 9.2 });
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  const wrong = !!verdict && !verdict.correct;
  const dot = ({ word, at }: Place, color = blue, ring = false, above = false) => (
    <g key={word} data-word={word}>
      {ring && <circle cx={s.x(at[0])} cy={s.y(at[1])} r={13} fill="none" stroke={blue} strokeWidth={3} />}
      <circle cx={s.x(at[0])} cy={s.y(at[1])} r={6} fill={color} stroke={GROUND} strokeWidth={1.5} />
      {!anchoring && <Tag x={s.x(at[0])} y={s.y(at[1]) + (above ? -14 : ring ? 29 : 23)} color={color} size={15}>{word}</Tag>}
    </g>
  );
  const hop = (from: Pt, step: Pt, k: number, color = violet, dashed = false) => {
    const to = plus(from, step, k);
    return Math.abs(k) > 0.05 && <Arrow x1={s.x(from[0])} y1={s.y(from[1])} x2={s.x(to[0])} y2={s.y(to[1])} color={color} width={dashed ? 3 : 5} dashed={dashed} className={dashed ? "gb-march" : undefined} />;
  };

  if (anchoring || stage === 2) {
    const chain = (values.from ?? 1) - 1;
    const k = anchoring ? 1 : (values.turn ?? 0);
    return (
      <Svg width={W} height={HS} anchoring={anchoring} label={sceneLabel(spec, stage)}>
        {CHAINS.map((words, i) => {
          const mid = MIDDLES[i]!;
          const grown = anchoring ? span(anchorT, 0.08 + i * 0.28, 0.3 + i * 0.28) : i === chain ? k : 0;
          return (
            <g key={i}>
              {words.map((word, j) => dot({ word, at: j === 1 ? mid : plus(plus(mid, STEP_ON, j - 1), off(STEP_ON)) }, blue, !anchoring && j === 1 && i === chain))}
              {hop(mid, STEP_ON, grown)}
            </g>
          );
        })}
      </Svg>
    );
  }

  const scene = sceneOf(target);
  const at = placesOf(scene);
  const step = stepOf(scene);
  const grown = guided ? span(guide, 0.35, 0.8) : formal || verdict ? 1 : 0;
  const picked = wrong ? PICKS[(values.word ?? 1) - 1] : undefined;
  // Off to the side, so that the two arrows and the step form a clear triangle.
  const origin: Pt = [9.4, 0.5];
  return (
    <Svg width={W} height={HS} label={sceneLabel(spec, stage)}>
      {formal && (
        <>
          {hop(origin, minus(at.ask.at, origin), 0.94, blue)}
          {hop(origin, minus(at.answer.at, origin), 0.94, INK)}
        </>
      )}
      {!formal && hop(at.from.at, step, (guided ? span(guide, 0, 0.3) : 1) * 0.92)}
      {!formal && !guided && !verdict && values.start !== undefined && hop(at.ask.at, step, 0.5)}
      {hop(at.ask.at, step, grown)}
      {(formal ? (["ask", "answer"] as const) : (["from", "to", "ask", "answer", "back", "near"] as const)).map((k) => dot(at[k], k === "answer" && (formal || grown === 1) ? INK : blue, k === "ask" && !formal, k === "to" || k === "answer"))}
      {formal && <Tag x={s.x(at.ask.at[0] + step[0] / 2) + (step[0] > 0 ? -10 : 10)} y={s.y(at.ask.at[1] + step[1] / 2) - 6} anchor={step[0] > 0 ? "end" : "start"} color={violet}>step</Tag>}
      {picked && <circle data-word="miss" cx={s.x(at[picked].at[0])} cy={s.y(at[picked].at[1])} r={11} fill="none" stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />}
    </Svg>
  );
}

// ── 2 Agree ────────────────────────────────────────────────────────────────────────────────────────

export const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
export const asked = (p: Values): Pt => [p.qx ?? 3, p.qy ?? 0];
export const offers = (p: Values): Pt[] => [[p.ax ?? 0, p.ay ?? 3], [p.bx ?? 2, p.by ?? 1], [p.cx ?? -2, p.cy ?? -1]];
export const scoresOf = (p: Values) => offers(p).map((o) => dot(asked(p), o));
export const ALIKE = 4;
const HA = 268;

function AgreeBoard({ spec, stage, values, target, verdict, anchorT, guide, input }: BoardProps) {
  const s = usePlane({ width: W, height: HA, pad: 20, xMin: -5, xMax: 5, yMin: -3.8, yMax: 3.8 });
  const board = useBoardInput(input, values);
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  const p: Values = stage >= 3 ? target : { ...spec.stage2Exploration.fixed };
  const q = asked(p);
  const wrong = !!verdict && !verdict.correct;
  const scores = scoresOf(p);
  const best = scores.indexOf(Math.max(...scores));
  const ray = (v: Pt, color: string, width = 5) => Math.hypot(...v) > 0.05 && <Arrow x1={s.x(0)} y1={s.y(0)} x2={s.x(v[0])} y2={s.y(v[1])} color={color} width={width} />;
  /** How far `v` goes the asking arrow's way, as a bar along it. */
  const along = (v: Pt) => {
    const k = dot(v, q) / dot(q, q);
    const foot: Pt = [q[0] * k, q[1] * k];
    return (
      <g data-agree="along">
        <line x1={s.x(v[0])} y1={s.y(v[1])} x2={s.x(foot[0])} y2={s.y(foot[1])} stroke={MUTE} strokeWidth={2} strokeDasharray="3 4" />
        {Math.abs(k) > 0.02 && <line x1={s.x(0)} y1={s.y(0)} x2={s.x(foot[0])} y2={s.y(foot[1])} stroke={INK} strokeWidth={11} opacity={0.28} strokeLinecap="round" />}
      </g>
    );
  };
  /** Just past an arrow's tip, away from the middle. */
  const past = (v: Pt, by: number) => {
    const n = Math.hypot(v[0], v[1]) || 1;
    return { x: s.x(v[0]) + (v[0] / n) * by, y: s.y(v[1]) - (v[1] / n) * by + 5 };
  };

  if (anchoring || stage === 2) {
    // The second arrow swings round from with the first to against it.
    const a = span(anchorT, 0.05, 0.95) * Math.PI;
    const v: Pt = anchoring ? [3 * Math.cos(a), 3 * Math.sin(a)] : [values.x ?? 2, values.y ?? 2];
    const score = dot(v, q);
    return (
      <Svg width={W} height={HA} anchoring={anchoring} gutter={{ left: RAIL_GUTTER, bottom: RAIL_GUTTER }} label={sceneLabel(spec, stage)}>
        {!anchoring && <PlaneGrid s={s} />}
        {along(v)}
        {ray(q, blue, 7)}
        {ray(v, violet)}
        {!anchoring && <Tag {...past(v[0] || v[1] ? v : [0, 1], 22)} color={INK} size={18}>{score === 0 ? "0" : signed(score)}</Tag>}
        <Rails input={input} values={values} bind={{ x: { axis: "x", at: s.x, cross: HA + RAIL_CROSS, reach: s.y(v[1]) }, y: { axis: "y", at: s.y, cross: -RAIL_CROSS, reach: s.x(v[0]) } }} />
        {board.can("x") && board.can("y") && (
          <PlaneHandle x={s.x(v[0])} y={s.y(v[1])} color={violet} onDrag={(pt) => { board.set("x", s.fromX(pt.x)); board.set("y", s.fromY(pt.y)); }} />
        )}
      </Svg>
    );
  }

  const shown = guided ? Math.floor(span(guide, 0.1, 0.8) * 3.01) : verdict || formal ? 3 : values.one !== undefined ? 1 : 0;
  return (
    <Svg width={W} height={HA} gutter={{ left: RAIL_GUTTER, bottom: RAIL_GUTTER }} label={sceneLabel(spec, stage)}>
      <PlaneGrid s={s} />
      {(formal || (verdict && !wrong)) && along(offers(p)[best]!)}
      {ray(q, blue, 7)}
      {formal && <Tag {...past(q, 15)} color={blue} size={17}>a</Tag>}
      {offers(p).map((v, i) => {
        if (formal && i !== best) return null;
        const tip = past(v, 16);
        return (
          <g key={i} data-agree="offer">
            {ray(v, violet)}
            <Tag x={tip.x} y={tip.y} color={violet} size={16}>{formal ? "b" : "ABC"[i]}</Tag>
            {i < shown && !formal && <Tag x={tip.x + (v[0] < 0 ? -9 : 9)} y={tip.y} anchor={v[0] < 0 ? "end" : "start"} color={INK} size={15}>{scores[i] === 0 ? "0" : signed(scores[i]!)}</Tag>}
            {wrong && (values.pick === i + 1 || values.pick === ALIKE) && <circle data-agree="miss" cx={s.x(v[0] * 0.62)} cy={s.y(v[1] * 0.62)} r={11} fill="none" stroke={MISS} strokeWidth={3} strokeDasharray="5 4" className="gb-march" />}
          </g>
        );
      })}
      <circle cx={s.x(0)} cy={s.y(0)} r={4} fill={INK} />
    </Svg>
  );
}

// ── 3 Fact ─────────────────────────────────────────────────────────────────────────────────────────

/** Each fact hangs on a full name: a first name and a surname that other people carry too. */
export const FACTS = [
  { first: "Marie", last: "Curie", fact: "Warsaw", names: ["Marie Curie", "Marie Antoinette", "Pierre Curie"] },
  { first: "Neil", last: "Armstrong", fact: "the Moon", names: ["Neil Armstrong", "Neil Young", "Louis Armstrong"] },
  { first: "Charles", last: "Darwin", fact: "evolution", names: ["Charles Darwin", "Charles Dickens", "Annie Darwin"] },
] as const;
const PARTS: Pt[] = [[3, 3], [3, 0.5], [0.5, 3]];
/** Both parts together have to reach this far. */
export const ENOUGH = 5;
export const STAYS = 1;
export const ADDED = 2;
export const SWAPPED = 3;
export const factOf = (p: Values) => FACTS[p.fact ?? 0] ?? FACTS[0];
export const nameOf = (p: Values) => factOf(p).names[(p.who ?? 1) - 1]!;
export const partsOf = (p: Values): Pt => PARTS[(p.who ?? 1) - 1]!;
export const matches = ([x, y]: Pt) => x + y > ENOUGH;
const HF = 290;

function FactBoard({ spec, stage, values, target, verdict, anchorT, guide, input }: BoardProps) {
  const clip = `${useId().replace(/:/g, "")}-fact`;
  const board = useBoardInput(input, values);
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  // The formula names all three arrows, so it is shown on the full name.
  const p: Values = formal ? { ...target, who: 1 } : stage >= 3 ? target : { ...spec.stage2Exploration.fixed };
  const unit = 38;
  const [ox, oy] = [128, 216];
  const sx = (x: number) => ox + x * unit;
  const sy = (y: number) => oy - y * unit;
  const ADD = { x: -84, y: 44 };
  const v: Pt = anchoring ? [lerp(0.4, 3, span(anchorT, 0.05, 0.55)), lerp(0.4, 3, span(anchorT, 0.05, 0.55))] : stage === 2 ? [values.x ?? 0, values.y ?? 0] : partsOf(p);
  const hit = matches(v);
  const grown = !hit ? 0 : anchoring ? span(anchorT, 0.62, 0.92) : guided ? span(guide, 0.4, 0.85) : stage === 2 || formal || verdict ? 1 : 0;
  const { first, last, fact } = factOf(p);
  const wrong = !!verdict && !verdict.correct;
  const tip = { x: sx(v[0]), y: sy(v[1]) };
  const end = { x: tip.x + ADD.x * grown, y: tip.y + ADD.y * grown };
  const miss = wrong ? values.end : undefined;
  return (
    <Svg width={W} height={HF} anchoring={anchoring} gutter={{ left: RAIL_GUTTER, bottom: RAIL_GUTTER }} label={sceneLabel(spec, stage)}>
      <defs>
        <clipPath id={clip}><polygon points={`${sx(1)},${sy(4)} ${sx(4.6)},${sy(4)} ${sx(4.6)},${sy(0.4)}`} /></clipPath>
      </defs>
      {/* Two directions for the parts of a name, a third for the fact */}
      <line x1={ox} x2={sx(4.6)} y1={oy} y2={oy} stroke={SEAM} strokeWidth={2} />
      <line x1={ox} x2={ox} y1={oy} y2={sy(4.4)} stroke={SEAM} strokeWidth={2} />
      <line x1={ox} x2={ox + ADD.x * 1.25} y1={oy} y2={oy + ADD.y * 1.25} stroke={SEAM} strokeWidth={2} />
      {/* Past the border, the fact is added */}
      <g clipPath={`url(#${clip})`} aria-hidden>
        {Array.from({ length: 16 }, (_, i) => <line key={i} x1={sx(1) + i * 20 - 140} x2={sx(1) + i * 20} y1={sy(4)} y2={sy(4) + 140} stroke={violet} strokeWidth={1} opacity={0.35} />)}
      </g>
      <line data-fact="border" x1={sx(1)} y1={sy(4)} x2={sx(4.6)} y2={sy(0.4)} stroke={violet} strokeWidth={4} strokeLinecap="round" />
      {!anchoring && (
        <>
          <Tag x={sx(4.6)} y={oy + 19} anchor="end" color={MUTE} size={13}>{first}</Tag>
          <Tag x={ox - 8} y={sy(4.4) + 10} anchor="end" color={MUTE} size={13}>{last}</Tag>
          <Tag x={ox + ADD.x * 1.25 - 2} y={oy + ADD.y * 1.25 + 17} color={violet} size={14}>{formal ? "fact" : fact}</Tag>
        </>
      )}
      <line x1={tip.x} x2={tip.x} y1={tip.y} y2={oy} stroke={MUTE} strokeWidth={1.5} strokeDasharray="2 5" />
      <line x1={tip.x} x2={ox} y1={tip.y} y2={tip.y} stroke={MUTE} strokeWidth={1.5} strokeDasharray="2 5" />
      {grown > 0.05 && <Arrow x1={ox} y1={oy} x2={end.x} y2={end.y} color={INK} width={5} />}
      {Math.hypot(...v) > 0.05 && <Arrow x1={ox} y1={oy} x2={tip.x} y2={tip.y} color={blue} width={6} />}
      {grown > 0.05 && <Arrow x1={tip.x} y1={tip.y} x2={end.x} y2={end.y} color={violet} width={5} />}
      {!anchoring && stage !== 2 && <Tag {...(v[0] < 1 ? { x: ox - 9, y: tip.y + 6, anchor: "end" } : v[1] < 1 ? { x: tip.x, y: tip.y - 12, anchor: "end" } : { x: clamp(tip.x, 60, W - 64), y: tip.y - 20 })} color={blue} size={15}>{formal ? "word" : nameOf(p)}</Tag>}
      {formal && grown > 0 && <Tag x={end.x - 12} y={end.y + 4} anchor="end" color={INK} size={15}>out</Tag>}
      {stage === 3 && !verdict && !guided && values.sum !== undefined && <Tag x={sx(4.6)} y={sy(4) - 10} anchor="end" color={INK} size={14}>{`${fmt(v[0])} + ${fmt(v[1])} = ${fmt(v[0] + v[1])}`}</Tag>}
      {miss === ADDED && <Arrow x1={tip.x} y1={tip.y} x2={tip.x + ADD.x} y2={tip.y + ADD.y} color={MISS} width={3} dashed className="gb-march" />}
      {miss === STAYS && <circle data-fact="miss" cx={tip.x} cy={tip.y} r={13} fill="none" stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />}
      {miss === SWAPPED && <Arrow x1={ox} y1={oy} x2={ox + ADD.x} y2={oy + ADD.y} color={MISS} width={3} dashed className="gb-march" />}
      <circle cx={ox} cy={oy} r={4} fill={INK} />
      <Rails input={input} values={values} bind={{ x: { axis: "x", at: sx, cross: HF + RAIL_CROSS, reach: tip.y }, y: { axis: "y", at: sy, cross: -RAIL_CROSS, reach: tip.x } }} />
      {board.can("x") && board.can("y") && (
        <PlaneHandle x={tip.x} y={tip.y} color={blue} onDrag={(pt) => { board.set("x", (pt.x - ox) / unit); board.set("y", (oy - pt.y) / unit); }} />
      )}
    </Svg>
  );
}

// ── Definition ─────────────────────────────────────────────────────────────────────────────────────

function solve(target: Values, spec?: ModuleSpec): Values {
  const mode = arrowMode(spec);
  if (mode === 1) return { word: 1, start: 1 };
  if (mode === 2) {
    const scores = scoresOf(target);
    return { pick: scores.indexOf(Math.max(...scores)) + 1, one: 1 };
  }
  return { end: matches(partsOf(target)) ? ADDED : STAYS, sum: 1 };
}

const pick = (variableName: string, label: string, choices: number[], rest: Partial<ControlDef>): ControlDef => ({
  variableName, label, min: Math.min(...choices), max: Math.max(...choices), step: 1, colorToken: "slate", choices, ...rest,
});

export const wordArrows: InteractiveDefinition = {
  Board: (props) => {
    const mode = arrowMode(props.spec);
    return mode === 3 ? <FactBoard {...props} /> : mode === 2 ? <AgreeBoard {...props} /> : <StepBoard {...props} />;
  },
  axes: { x: "x", y: "y" },
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target, spec);
    return stage === 3 ? {} : Object.fromEntries(spec.stage2Exploration.controls.map((c) => [c.variableName, c.initial]));
  },
  predictionControls(spec, target) {
    const mode = arrowMode(spec);
    if (mode === 1) {
      // In the order of the alphabet, so that the place of an option says nothing.
      const at = placesOf(sceneOf(target));
      const order = PICKS.map((k, i) => ({ code: i + 1, word: at[k].word })).sort((a, b) => a.word.localeCompare(b.word));
      return [pick("word", "You land near", order.map((o) => o.code), { optionLabels: order.map((o) => o.word) })];
    }
    const named = (keys: string[]) => Object.fromEntries(keys.map((k, i) => [i + 1, `lesson.choice.word-arrows.${k}`]));
    if (mode === 2) return [pick("pick", "Agrees most", [1, 2, 3, ALIKE], { choiceLabels: named(["a", "b", "c", "alike"]) })];
    return [pick("end", "The arrow", [STAYS, ADDED, SWAPPED], { choiceLabels: named(["stays", "added", "swapped"]), columns: 1 })];
  },
  solve,
  evaluate(values, target, _tolerance, spec): Verdict {
    const mode = arrowMode(spec);
    const name = mode === 1 ? "word" : mode === 2 ? "pick" : "end";
    const goal = solve(target, spec);
    const picked = values[name];
    const delta = (picked ?? NaN) - goal[name]!;
    if (delta === 0) return { correct: true, delta: 0 };
    if (picked === undefined) return { correct: false, delta };
    if (mode === 1) return { correct: false, delta, kind: picked === 2 ? "wrongWay" : picked === 3 ? "nearestWord" : "samePair" };
    if (mode === 2) {
      if (picked === ALIKE) return { correct: false, delta, kind: "angleIgnored" };
      const lengths = offers(target).map((o) => Math.hypot(...o));
      return { correct: false, delta, kind: lengths[picked - 1] === Math.max(...lengths) ? "lengthOnly" : "angleIgnored" };
    }
    return { correct: false, delta, kind: picked === SWAPPED ? "replaces" : picked === ADDED ? "halfMatch" : "passesOver" };
  },
  formatDelta: () => "",
};
