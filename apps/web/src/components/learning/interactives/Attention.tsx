import type { ModuleSpec } from "@versado/core";
import { useTranslation } from "react-i18next";
import { bandColor, clamp, fmt, GROUND, INK, MISS, MUTE, SEAM } from "../bands";
import { Arrow, sceneLabel, span, Svg, Tag } from "./board-kit";
import type { BoardProps, ControlDef, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * How much words listen to each other (Artificial Intelligence, chapter 4). `stage2Exploration.fixed.mode`:
 *  1 shares: scores become shares of one whole, and each point multiplies a share by the same factor;
 *  2 look:   a word shares its look out over itself and the words before it, and its meaning leans.
 * Words and scores that go in are blue, shares ink, the meaning that changes violet. The sentences are English
 * examples, like the lessons, and their scores are set by hand: real models learn them, and often in messier ways.
 */
const W = 340;
const blue = bandColor("blue");
const emerald = bandColor("emerald");
const violet = bandColor("violet");

export const lookMode = (spec?: ModuleSpec) => spec?.stage2Exploration.fixed?.mode ?? 1;

/** Scores to shares that add up to one. */
export function sharesOf(scores: number[]): number[] {
  const parts = scores.map((v) => Math.exp(v));
  const all = parts.reduce((a, b) => a + b, 0);
  return parts.map((v) => v / all);
}
export const percent = (share: number) => Math.round(share * 100);
export const scoresIn = (p: Values) => [p.s1 ?? 3, p.s2 ?? 2, p.s3 ?? 1];
export const topOf = (scores: number[]) => scores.indexOf(Math.max(...scores));
export function shareMisses(p: Values) {
  const scores = scoresIn(p);
  return { proportional: percent(Math.max(...scores) / scores.reduce((a, b) => a + b, 0)), winnerTakesAll: 100, equalShare: 33 };
}

// ── 1 Shares ───────────────────────────────────────────────────────────────────────────────────────

const HS = 226;
const BAR = { x: 146, w: 134 };

function ShareBoard({ spec, stage, values, target, verdict, anchorT, guide }: BoardProps) {
  const { t } = useTranslation("learn");
  const anchoring = stage === 1;
  const guided = guide != null;
  const building = stage === 3 && target.build === 1;
  const p: Values = { ...(stage >= 3 ? target : spec.stage2Exploration.fixed), ...(stage === 2 ? values : building ? { s1: values.s1 ?? 1 } : {}) };
  const scores = scoresIn(p);
  const shares = sharesOf(scores);
  const top = topOf(scores);
  const told = stage === 2 || stage === 4 || !!verdict;
  const grown = anchoring ? span(anchorT, 0.3, 0.9) : guided ? span(guide, 0.2, 0.8) : told ? 1 : 0;
  const wrong = !!verdict && !verdict.correct;
  const ask = building ? 0 : top;
  const y = (i: number) => 62 + i * 58;
  return (
    <Svg width={W} height={HS} anchoring={anchoring} label={sceneLabel(spec, stage)}>
      {!anchoring && (
        <>
          <Tag x={14} y={24} anchor="start" color={stage === 4 ? blue : MUTE} size={stage === 4 ? 15 : 13} weight={600}>{stage === 4 ? "score" : t("attention.score")}</Tag>
          <Tag x={BAR.x} y={24} anchor="start" color={stage === 4 ? INK : MUTE} size={stage === 4 ? 15 : 13} weight={600}>{stage === 4 ? "share" : t("attention.share")}</Tag>
        </>
      )}
      {scores.map((score, i) => {
        const full = told || guided || anchoring || (values.rest !== undefined && i !== ask);
        const share = shares[i]! * (full ? (told || guided || anchoring ? grown : 1) : 0);
        return (
          <g key={i} data-look="row">
            {Array.from({ length: 5 }, (_, k) => (
              <circle key={k} cx={22 + k * 17} cy={y(i)} r={k < score ? 7 : 2.5} fill={k < score ? blue : SEAM} />
            ))}
            {!anchoring && <Tag x={116} y={y(i) + 6} color={blue} size={17}>{fmt(score)}</Tag>}
            <rect x={BAR.x} y={y(i) - 13} width={BAR.w} height={26} rx={4} fill={GROUND} stroke={SEAM} strokeWidth={2} />
            {share > 0.004 && <rect x={BAR.x} y={y(i) - 13} width={BAR.w * share} height={26} rx={3} fill={INK} />}
            {!anchoring && <Tag x={W - 8} y={y(i) + 6} anchor="end" color={INK} size={16}>{share > 0 && (told || !guided || grown === 1) ? `${percent(shares[i]!)}%` : "?"}</Tag>}
            {building && i === 0 && (
              <g data-look="want">
                <line x1={BAR.x + (BAR.w * target.want!) / 100} x2={BAR.x + (BAR.w * target.want!) / 100} y1={y(0) - 19} y2={y(0) + 19} stroke={emerald} strokeWidth={4} strokeDasharray="2 5" strokeLinecap="round" />
                <Tag x={BAR.x + (BAR.w * target.want!) / 100} y={y(0) + 34} color={emerald} size={14}>{`${target.want}%`}</Tag>
              </g>
            )}
            {wrong && !building && i === ask && values.top !== undefined && (
              <rect data-look="miss" x={BAR.x} y={y(i) - 18} width={(BAR.w * values.top) / 100} height={36} rx={5} fill="none" stroke={MISS} strokeWidth={2.5} strokeDasharray="6 4" className="gb-march" />
            )}
          </g>
        );
      })}
    </Svg>
  );
}

// ── 2 Look ─────────────────────────────────────────────────────────────────────────────────────────

export interface Sentence {
  words: string[];
  /** The word with two meanings, and the earlier one that settles it. */
  asks: number;
  helper: number;
  /** Which way its meaning leans here. */
  lean: 1 | -1;
}
export const SENTENCES: Sentence[] = [
  { words: ["My", "computer", "needs", "a", "mouse", "today"], asks: 4, helper: 1, lean: 1 },
  { words: ["The", "cheese", "tempted", "a", "mouse", "today"], asks: 4, helper: 1, lean: -1 },
  { words: ["The", "river", "flooded", "the", "bank", "twice"], asks: 4, helper: 1, lean: -1 },
  { words: ["Our", "old", "tree", "lost", "some", "bark"], asks: 5, helper: 2, lean: 1 },
  { words: ["Harbour", "workers", "oiled", "the", "crane", "again"], asks: 4, helper: 0, lean: 1 },
  { words: ["Near", "the", "ice", "a", "seal", "slept"], asks: 4, helper: 2, lean: -1 },
  { words: ["In", "that", "cave", "one", "bat", "woke"], asks: 4, helper: 2, lean: -1 },
  { words: ["Spiders", "repaired", "every", "web", "last", "night"], asks: 3, helper: 0, lean: -1 },
  { words: ["Before", "the", "concert", "his", "bass", "broke"], asks: 4, helper: 2, lean: 1 },
];
export const sentenceOf = (p: Values) => SENTENCES[p.text ?? 0] ?? SENTENCES[0]!;
/** What a word takes from itself and every word before it. A later word gets nothing. */
export function looks(s: Sentence, who: number): number[] {
  return sharesOf(s.words.slice(0, who + 1).map((_, i) => (i === who ? 1 : who === s.asks && i === s.helper ? 3 : 0)));
}
/** The four words on offer, by their place: the helper, the one just before, a later one, and the word itself. */
export function offered(s: Sentence): number[] {
  const later = s.words.length > s.asks + 1 ? [s.asks + 1] : s.words.map((_, i) => i).filter((i) => i < s.asks - 1 && i !== s.helper).slice(-1);
  return [...new Set([s.helper, s.asks - 1, s.asks, ...later])].sort((a, b) => a - b);
}

const HL = 262;
const chip = (word: string) => word.length * 9.4 + 18;
const LEFT = 14;

function LookBoard({ spec, stage, values, target, verdict, anchorT, guide }: BoardProps) {
  const { t } = useTranslation("learn");
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  const p: Values = { ...(stage >= 3 ? target : spec.stage2Exploration.fixed), ...(stage === 2 ? { text: (values.sentence ?? 1) - 1 } : {}) };
  const s = sentenceOf(p);
  const who = stage === 2 ? clamp((values.who ?? 1) - 1, 0, s.words.length - 1) : s.asks;
  const shares = looks(s, who);
  const told = stage === 2 || formal || !!verdict;
  const grown = anchoring ? span(anchorT, 0.1, 0.6) : guided ? span(guide, 0.1, 0.6) : told ? 1 : 0;
  const turned = anchoring ? span(anchorT, 0.6, 0.95) : guided ? span(guide, 0.6, 0.9) : told ? 1 : 0;
  const wrong = !!verdict && !verdict.correct;
  const y = (i: number) => 24 + i * 42;
  const edge = (i: number) => LEFT + chip(s.words[i]!);
  const ahead = stage === 2 || guided || told || values.later !== undefined;
  const leans = who === s.asks;
  const angle = (leans ? s.lean * shares[s.helper]! * 62 * turned : 0) * (Math.PI / 180);
  const dial = { x: 296, y: clamp(y(who), 34, HL - 34) };
  return (
    <Svg width={W} height={HL} anchoring={anchoring} label={sceneLabel(spec, stage)}>
      {s.words.map((word, i) => {
        const later = i > who && ahead;
        return (
          <g key={i} data-look={later ? "later" : "word"}>
            <rect x={LEFT} y={y(i) - 15} width={chip(word)} height={30} rx={8} fill={GROUND} stroke={i === who ? blue : SEAM} strokeWidth={i === who ? 3.5 : 2} strokeDasharray={later ? "4 4" : undefined} />
            {anchoring ? (
              <line x1={LEFT + 11} x2={edge(i) - 11} y1={y(i)} y2={y(i)} stroke={blue} strokeWidth={7} strokeLinecap="round" opacity={i > who ? 0.35 : 1} />
            ) : (
              <text x={LEFT + chip(word) / 2} y={y(i) + 5.5} textAnchor="middle" fontSize={16} fontWeight={i === who ? 800 : 600} fill={later ? MUTE : blue}>{formal && i === who ? "word" : formal && i === s.helper ? "clue" : word}</text>
            )}
          </g>
        );
      })}
      {/* One arc per earlier word, as thick as its share; its own share stands beside the word */}
      {shares.map((share, i) => {
        if (i === who || grown <= 0) return null;
        const [x1, y1, x2, y2] = [edge(who) + 4, y(who), edge(i) + 5, y(i)];
        const bend = 150 + (who - i) * 13;
        return <path key={i} data-look="arc" opacity={grown} d={`M${x1} ${y1} C${bend} ${y1}, ${bend} ${y2}, ${x2} ${y2}`} fill="none" stroke={INK} strokeWidth={1 + 13 * share} strokeLinecap="round" />;
      })}
      {!anchoring && grown > 0 && shares.map((share, i) => {
        if (i === who || (formal && i !== s.helper)) return null;
        const main = share > 0.3;
        return <Tag key={i} x={edge(i) + 10} y={y(i) - (main ? 13 : 5)} anchor="start" color={INK} size={main ? 17 : 12} weight={main ? 800 : 600}>{formal ? "share" : `${percent(share)}%`}</Tag>;
      })}
      {!anchoring && !formal && stage === 2 && <Tag x={edge(who) + 8} y={y(who) + (who === 0 ? 5 : 20)} anchor="start" color={MUTE} size={12} weight={600}>{`${percent(shares[who]!)}%`}</Tag>}
      {/* The asking word's arrow: dashed as it came in, and as it leans now */}
      {(anchoring || leans) && (
        <g data-look="meaning">
          <circle cx={dial.x} cy={dial.y} r={32} fill={GROUND} stroke={SEAM} strokeWidth={2} />
          <Arrow x1={dial.x} y1={dial.y + 20} x2={dial.x} y2={dial.y - 22} color={blue} width={3} dashed />
          {turned > 0 && <Arrow x1={dial.x} y1={dial.y + 20} x2={dial.x + Math.sin(angle) * 37} y2={dial.y + 20 - Math.cos(angle) * 37} color={violet} width={5} />}
          {!anchoring && <Tag x={dial.x} y={dial.y - 40} color={formal ? violet : MUTE} size={12} weight={600}>{formal ? "new" : t("attention.meaning")}</Tag>}
        </g>
      )}
      {wrong && values.look !== undefined && (
        <rect data-look="miss" x={LEFT - 6} y={y(values.look - 1) - 20} width={chip(s.words[values.look - 1]!) + 12} height={40} rx={11} fill="none" stroke={MISS} strokeWidth={2.5} strokeDasharray="6 4" className="gb-march" />
      )}
    </Svg>
  );
}

// ── Definition ─────────────────────────────────────────────────────────────────────────────────────

function solve(target: Values, spec?: ModuleSpec): Values {
  if (lookMode(spec) === 2) return { look: sentenceOf(target).helper + 1, later: 1 };
  if (target.build === 1) {
    const off = (s1: number) => Math.abs(percent(sharesOf(scoresIn({ ...target, s1 }))[0]!) - target.want!);
    return { s1: [0, 1, 2, 3, 4, 5].reduce((a, b) => (off(b) < off(a) ? b : a)) };
  }
  return { top: percent(Math.max(...sharesOf(scoresIn(target)))), rest: 1 };
}

export const attention: InteractiveDefinition = {
  Board: (props) => (lookMode(props.spec) === 2 ? <LookBoard {...props} /> : <ShareBoard {...props} />),
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target, spec);
    const controls = spec.stage2Exploration.controls;
    if (stage === 3) return target.build === 1 ? { s1: controls.find((c) => c.variableName === "s1")!.initial } : {};
    return Object.fromEntries(controls.map((c) => [c.variableName, c.initial]));
  },
  predictionControls(spec, target): ControlDef[] {
    if (lookMode(spec) === 2) {
      const s = sentenceOf(target);
      const choices = offered(s).map((i) => i + 1);
      return [{ variableName: "look", label: "It looks most at", min: choices[0]!, max: choices.at(-1)!, step: 1, colorToken: "slate", choices, optionLabels: choices.map((i) => s.words[i - 1]!) }];
    }
    if (target.build === 1) {
      const c = spec.stage2Exploration.controls.find((x) => x.variableName === "s1")!;
      return [{ variableName: "s1", label: c.label, min: c.min, max: c.max, step: c.step, colorToken: c.colorToken }];
    }
    const choices = [...new Set([solve(target, spec).top!, ...Object.values(shareMisses(target))])].sort((a, b) => a - b);
    return [{ variableName: "top", label: "Its share", min: choices[0]!, max: choices.at(-1)!, step: 1, colorToken: "slate", choices, optionLabels: choices.map((c) => `${c}%`), columns: 4 }];
  },
  solve,
  evaluate(values, target, _tolerance, spec): Verdict {
    const goal = solve(target, spec);
    if (lookMode(spec) === 2) {
      const delta = (values.look ?? NaN) - goal.look!;
      if (delta === 0) return { correct: true, delta: 0 };
      const at = (values.look ?? NaN) - 1;
      const { asks } = sentenceOf(target);
      return at > asks ? { correct: false, delta, kind: "peeks" } : at === asks ? { correct: false, delta, kind: "fixedMeaning" } : at === asks - 1 ? { correct: false, delta, kind: "neighbour" } : { correct: false, delta };
    }
    if (target.build === 1) {
      const delta = (values.s1 ?? NaN) - goal.s1!;
      return delta === 0 ? { correct: true, delta: 0 } : { correct: false, delta, kind: "offTarget" };
    }
    const delta = (values.top ?? NaN) - goal.top!;
    if (delta === 0) return { correct: true, delta: 0 };
    const kind = (Object.entries(shareMisses(target)) as [NonNullable<Verdict["kind"]>, number][]).find(([, v]) => v === values.top)?.[0];
    return kind ? { correct: false, delta, kind } : { correct: false, delta };
  },
  formatDelta: () => "",
};
