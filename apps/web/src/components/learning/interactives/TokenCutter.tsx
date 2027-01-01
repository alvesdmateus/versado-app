import { useTranslation } from "react-i18next";
import { bandColor, clamp, GROUND, INK, MISS, MUTE, SEAM } from "../bands";
import { sceneLabel, span, Svg, Tag } from "./board-kit";
import type { BoardProps, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * How text is cut before a machine reads it (Artificial Intelligence, chapter 4). On the shelf lie the pieces
 * the machine knows; from the left, the longest one that fits is cut off, and a single letter always fits.
 * The text goes in, so it is blue; the shelf was learnt, so it is violet; a finished piece is framed in ink.
 * The words are English examples, like the lessons: every language is cut into other pieces.
 */
const W = 340;
const H = 232;
const blue = bandColor("blue");
const violet = bandColor("violet");

export interface Sample {
  text: string;
  /** In the order they were learnt. */
  shelf: string[];
}
/** The first three are for exploring: six pieces each. */
export const SAMPLES: Sample[] = [
  { text: "unhelpful friends", shelf: ["un", "help", "friend", "ful", "friends", "unhelpful"] },
  { text: "teapots and teacups", shelf: ["tea", "and", "pot", "cup", "teapot", "teacup"] },
  { text: "sunflowers grow", shelf: ["sun", "er", "flow", "grow", "flower", "sunflower"] },
  { text: "cats sleep", shelf: ["cat", "sleep"] },
  { text: "replayed", shelf: ["play", "re", "ed"] },
  { text: "unhappy birds", shelf: ["bird", "un", "happy"] },
  { text: "yak naps", shelf: ["nap"] },
  { text: "rainy days", shelf: ["day", "rain"] },
  { text: "repainting", shelf: ["ing", "paint", "re"] },
  { text: "old yeti", shelf: ["old"] },
];
export const sampleOf = (p: Values) => SAMPLES[p.text ?? 0] ?? SAMPLES[0]!;
export const wordsOf = (text: string) => text.split(" ");
export const shelfOf = (p: Values) => sampleOf(p).shelf.slice(0, p.known ?? 99);

/** From the left, always the longest known piece that fits; a single letter always does. */
export function cut(word: string, shelf: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < word.length; ) {
    const best = shelf.filter((piece) => word.startsWith(piece, i)).reduce((a, b) => (b.length > a.length ? b : a), word[i]!);
    out.push(best);
    i += best.length;
  }
  return out;
}
export const piecesOf = (p: Values) => wordsOf(sampleOf(p).text).map((word) => cut(word, shelfOf(p)));
export const countsOf = (p: Values) => {
  const words = wordsOf(sampleOf(p).text);
  return { pieces: piecesOf(p).flat().length, wholeWords: words.length, letters: words.join("").length };
};

const SPACE = 0.7;
const GAP = 5;

function Board({ spec, stage, values, target, verdict, anchorT, guide }: BoardProps) {
  const { t } = useTranslation("learn");
  const anchoring = stage === 1;
  const guided = guide != null;
  const p: Values = { ...(stage >= 3 ? target : spec.stage2Exploration.fixed), ...(stage === 2 ? { known: values.known, text: (values.sample ?? 1) - 1 } : {}) } as Values;
  const { text } = sampleOf(p);
  const words = piecesOf(p);
  const { pieces } = countsOf(p);
  const wrong = !!verdict && !verdict.correct;
  const open = stage === 2 || stage === 4 || !!verdict;
  const done = anchoring ? span(anchorT, 0.1, 0.85) * pieces : guided ? span(guide, 0, 0.8) * pieces : open ? pieces : values.part !== undefined ? words[0]!.length : 0;
  const unit = Math.min(26, (W - 24 - GAP * 7) / (text.length - (words.length - 1) * (1 - SPACE)));
  const width = (text.length - (words.length - 1) * (1 - SPACE)) * unit;
  let x = (W - width) / 2;
  let n = 0;
  const shelf = ["a–z", ...shelfOf(p)];
  // The shelf's chips, wrapped into rows.
  let [cx, cy] = [16, 166];
  const chips = shelf.map((piece) => {
    const w = piece.length * 9 + 16;
    if (cx + w > W - 12) [cx, cy] = [16, cy + 32];
    const at = { piece, x: cx, y: cy, w };
    cx += w + 7;
    return at;
  });

  return (
    <Svg width={W} height={H} anchoring={anchoring} label={sceneLabel(spec, stage)}>
      {words.map((list, i) => {
        const from = x;
        const cells = list.map((piece) => {
          const order = n++;
          const at = { piece, x, w: piece.length * unit, apart: clamp(done - order, 0, 1) };
          x += at.w;
          return at;
        });
        x += SPACE * unit;
        const whole = cells.every((c) => c.apart === 0);
        return (
          <g key={i} data-token="word">
            {whole && <rect x={from + 1} y={54} width={cells.reduce((a, c) => a + c.w, 0) - 2} height={42} rx={7} fill={GROUND} stroke={SEAM} strokeWidth={2} />}
            {cells.map((c, k) => (
              <g key={k} data-token="piece">
                {!whole && <rect x={c.x + 1 + c.apart} y={54} width={c.w - 2 - 2 * c.apart} height={42} rx={6} fill={GROUND} stroke={c.apart > 0 ? INK : SEAM} strokeWidth={2} />}
                {[...c.piece].map((letter, j) => {
                  const lx = c.x + (j + 0.5) * unit;
                  return anchoring ? (
                    <circle key={j} cx={lx} cy={75} r={unit * 0.24} fill={blue} />
                  ) : (
                    <text key={j} x={lx} y={81} textAnchor="middle" fontSize={Math.min(19, unit * 0.88)} fontWeight={700} fontFamily="var(--font-mono)" fill={blue}>{letter}</text>
                  );
                })}
              </g>
            ))}
            {/* After a miss: the pieces that answer stands for */}
            {wrong && verdict.kind === "wholeWords" && <line data-token="miss" x1={from + 3} x2={x - SPACE * unit - 3} y1={108} y2={108} stroke={MISS} strokeWidth={3} strokeDasharray="6 4" className="gb-march" />}
            {wrong && verdict.kind === "letters" &&
              Array.from({ length: list.join("").length }, (_, j) => <line data-token="miss" key={j} x1={from + j * unit + 2.5} x2={from + (j + 1) * unit - 2.5} y1={108} y2={108} stroke={MISS} strokeWidth={3} strokeDasharray="4 2" />)}
          </g>
        );
      })}
      {!anchoring && (
        <>
          <Tag x={W / 2} y={34} color={INK} size={16}>{stage === 4 ? "tokens" : t("token.count", { n: done >= pieces ? pieces : "?" })}</Tag>
          <Tag x={16} y={148} anchor="start" color={MUTE} size={12} weight={600}>{t("token.known")}</Tag>
          {chips.map((c, i) => (
            <g key={c.piece} data-token="known">
              <rect x={c.x} y={c.y - 9} width={c.w} height={25} rx={7} fill={GROUND} stroke={violet} strokeWidth={2} strokeDasharray={i === 0 ? "3 3" : undefined} />
              <text x={c.x + c.w / 2} y={c.y + 8.5} textAnchor="middle" fontSize={14} fontWeight={700} fontFamily="var(--font-mono)" fill={violet}>{c.piece}</text>
            </g>
          ))}
        </>
      )}
    </Svg>
  );
}

const solve = (target: Values): Values => ({ count: countsOf(target).pieces, part: 1 });

export const tokenCutter: InteractiveDefinition = {
  Board,
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target);
    return stage === 3 ? {} : Object.fromEntries(spec.stage2Exploration.controls.map((c) => [c.variableName, c.initial]));
  },
  predictionControls(_spec, target) {
    const { pieces, wholeWords, letters } = countsOf(target);
    const choices = [...new Set([pieces, wholeWords, letters, pieces + 1])].sort((a, b) => a - b);
    return [{ variableName: "count", label: "Pieces", min: choices[0]!, max: choices.at(-1)!, step: 1, colorToken: "slate", choices, columns: 4 }];
  },
  solve,
  evaluate(values, target): Verdict {
    const { pieces, wholeWords, letters } = countsOf(target);
    const delta = (values.count ?? NaN) - pieces;
    if (delta === 0) return { correct: true, delta: 0 };
    return values.count === wholeWords ? { correct: false, delta, kind: "wholeWords" } : values.count === letters ? { correct: false, delta, kind: "letters" } : { correct: false, delta };
  },
  formatDelta: () => "",
};
