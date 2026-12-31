import { useTranslation } from "react-i18next";
import { bandColor, clamp, GROUND, INK, MISS, SEAM } from "../bands";
import { sceneLabel, span, Svg, Tag } from "./board-kit";
import type { BoardProps, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * A small network that reads digits (Artificial Intelligence, chapter 2). Dots go in, seven neurons each look
 * for one stroke, and ten outputs compare the strokes with a digit; the largest wins. Everything is worked out
 * from the dots, so a rubbed-out digit or plain noise gets the answer this network really gives.
 * Dots are blue, wires violet, what the network says ink, the digit that was drawn emerald.
 */
const W = 340;
const H = 272;
const blue = bandColor("blue");
const emerald = bandColor("emerald");
const violet = bandColor("violet");
const COLS = 5;
const ROWS = 7;

/** Top, upper left, upper right, middle, lower left, lower right, bottom: the dots of each stroke, row and column. */
export const STROKES = ["top", "upperLeft", "upperRight", "middle", "lowerLeft", "lowerRight", "bottom"] as const;
const DOTS: [number, number][][] = [
  [[0, 1], [0, 2], [0, 3]],
  [[1, 0], [2, 0]],
  [[1, 4], [2, 4]],
  [[3, 1], [3, 2], [3, 3]],
  [[4, 0], [5, 0]],
  [[4, 4], [5, 4]],
  [[6, 1], [6, 2], [6, 3]],
];
/** Which strokes each digit has, 0 to 9. */
export const DIGITS = ["1110111", "0010010", "1011101", "1011011", "0111010", "1101011", "1101111", "1010010", "1111111", "1111011"];
/** Dots thrown at random, kept because the network still answers with a digit. */
export const NOISE = ["11110001010011100001010110000100010", "00100100011011101111000010010110001", "11100000010101100111000010111111010", "00110010010100101010110101010011011"];

const at = (r: number, c: number) => r * COLS + c;

/** The dots of a drawn digit; the corners between two strokes are drawn too, and mean nothing to the network. */
export function drawn(digit: number, without = -1): boolean[] {
  const has = [...DIGITS[digit]!].map((v, i) => v === "1" && i !== without);
  const dots = Array.from({ length: ROWS * COLS }, () => false);
  has.forEach((on, i) => on && DOTS[i]!.forEach(([r, c]) => (dots[at(r, c)] = true)));
  const corners: [number, number, number[]][] = [[0, 0, [0, 1]], [0, 4, [0, 2]], [3, 0, [1, 4]], [3, 4, [2, 5]], [6, 0, [4, 6]], [6, 4, [5, 6]]];
  for (const [r, c, strokes] of corners) if (strokes.every((i) => has[i])) dots[at(r, c)] = true;
  return dots;
}
/** The same digit with `n` of its dots rubbed out, always in the same scattered order. */
export function rubbed(digit: number, n: number): boolean[] {
  const dots = drawn(digit);
  const order = dots.flatMap((on, i) => (on ? [i] : [])).sort((a, b) => ((a * 23 + 11) % 37) - ((b * 23 + 11) % 37));
  for (const i of order.slice(0, n)) dots[i] = false;
  return dots;
}

/** Half of its dots are enough for a stroke, so a two-dot stroke never hangs in the balance. */
const squash = (x: number) => 1 / (1 + Math.exp(-16 * (x - 0.42)));
/** How strongly each stroke lights: from the share of its dots that are there. */
export const strokesOf = (dots: boolean[]) => DOTS.map((stroke) => squash(stroke.filter(([r, c]) => dots[at(r, c)]).length / stroke.length));
/** The ten outputs, as shares of one: a digit loses for every stroke that is missing or too many. */
export function sharesOf(strokes: number[]): number[] {
  const scores = DIGITS.map((d) => Math.exp(-3 * strokes.reduce((sum, v, i) => sum + Math.abs(v - Number(d[i])), 0)));
  const all = scores.reduce((a, b) => a + b, 0);
  return scores.map((v) => v / all);
}
const ranked = (shares: number[]) => shares.map((_, i) => i).sort((a, b) => shares[b]! - shares[a]!);

export const UNSURE = -1;
export const dotsOf = (p: Values): boolean[] =>
  p.noise !== undefined ? [...(NOISE[p.noise] ?? NOISE[0]!)].map((v) => v === "1") : p.gone !== undefined ? drawn(p.digit ?? 0, p.gone) : rubbed(p.digit ?? 0, p.rub ?? 0);
export const answerOf = (p: Values) => ranked(sharesOf(strokesOf(dotsOf(p))))[0]!;
/** The answer, the digit closest behind it, and "not sure". */
export function digitChoices(p: Values): number[] {
  const [first, second] = ranked(sharesOf(strokesOf(dotsOf(p))));
  return [...[first!, second!].sort((a, b) => a - b), UNSURE];
}

// ── Drawing ────────────────────────────────────────────────────────────────────────────────────────

const CELL = 17;
const GRID = { x: 14, y: 76 };
const MIDDLE_X = 166;
const midY = (i: number) => 28 + i * 36;
const OUT_X = 262;
const outY = (d: number) => 19 + d * 26;

/** The seven strokes as a small figure around 0,0, with some of them lit. */
function Figure({ lit, size = 1, color = INK }: { lit: (i: number) => boolean; size?: number; color?: string }) {
  const [w, h] = [5 * size, 8.5 * size];
  const lines = [[-w, -h, w, -h], [-w, -h, -w, 0], [w, -h, w, 0], [-w, 0, w, 0], [-w, 0, -w, h], [w, 0, w, h], [-w, h, w, h]] as const;
  return (
    <g>
      {lines.map(([x1, y1, x2, y2], i) => !lit(i) && <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={SEAM} strokeWidth={1.5} strokeLinecap="round" />)}
      {lines.map(([x1, y1, x2, y2], i) => lit(i) && <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={3.4} strokeLinecap="round" />)}
    </g>
  );
}

function Board({ spec, stage, values, target, verdict, anchorT, guide }: BoardProps) {
  const { t } = useTranslation("learn");
  const anchoring = stage === 1;
  const guided = guide != null;
  const formal = stage === 4;
  const p: Values = stage >= 3 ? target : { ...spec.stage2Exploration.fixed, ...(stage === 2 ? values : {}) };
  const dots = dotsOf(p);
  const strokes = strokesOf(dots);
  const shares = sharesOf(strokes);
  const winner = ranked(shares)[0]!;
  const told = stage !== 3 || !!verdict || guided;
  // Light runs through the layers: dots, then strokes, then digits.
  const dotShow = anchoring ? span(anchorT, 0.05, 0.35) : 1;
  const strokeShow = anchoring ? span(anchorT, 0.4, 0.6) : guided ? span(guide, 0.1, 0.35) : 1;
  const outShow = anchoring ? span(anchorT, 0.7, 0.9) : guided ? span(guide, 0.5, 0.8) : told ? 1 : 0;
  const wrong = !!verdict && !verdict.correct;
  const hint = stage === 3 && !told && values.peek !== undefined;
  const drawnDigit = p.noise === undefined ? p.digit : undefined;

  return (
    <Svg width={W} height={H} anchoring={anchoring} label={sceneLabel(spec, stage)}>
      {/* Wires: from the picture to the strokes, and from the lit strokes to the digit that wins. */}
      {strokes.map((_, i) => <line key={i} x1={GRID.x + COLS * CELL + 4} y1={GRID.y + (ROWS * CELL) / 2 + (i - 3) * 14} x2={MIDDLE_X - 17} y2={midY(i)} stroke={violet} strokeWidth={1.5} opacity={0.55} />)}
      {strokes.map((v, i) => outShow > 0 && v > 0.5 && <line key={i} data-digits="wire" x1={MIDDLE_X + 17} y1={midY(i)} x2={OUT_X - 14} y2={outY(winner)} stroke={violet} strokeWidth={2.5} opacity={outShow} />)}

      <rect x={GRID.x - 4} y={GRID.y - 4} width={COLS * CELL + 8} height={ROWS * CELL + 8} rx={5} fill="none" stroke={SEAM} strokeWidth={1.5} />
      {dots.map((on, i) => (
        <rect key={i} data-digits={on ? "dot" : undefined} x={GRID.x + (i % COLS) * CELL + 1.5} y={GRID.y + Math.floor(i / COLS) * CELL + 1.5} width={CELL - 3} height={CELL - 3} rx={3}
          fill={on && (i + 1) / dots.length <= dotShow + 0.001 ? blue : "none"} stroke={on ? "none" : SEAM} strokeWidth={1} />
      ))}

      {strokes.map((v, i) => {
        const on = v > 0.5 && strokeShow > (anchoring || guided ? i / 7 : 0);
        return (
          <g key={i} transform={`translate(${MIDDLE_X} ${midY(i)})`} data-digits={on ? "stroke-on" : "stroke-off"}>
            <circle r={16} fill={GROUND} stroke={on ? INK : SEAM} strokeWidth={on ? 3 : 1.5} />
            <Figure lit={(k) => k === i} color={on ? INK : SEAM} />
          </g>
        );
      })}

      {shares.map((v, d) => {
        const size = outShow * v;
        const won = told && d === winner && outShow > 0.6;
        return (
          <g key={d} data-digits={won ? "winner" : undefined}>
            <line x1={OUT_X + 16} x2={OUT_X + 70} y1={outY(d)} y2={outY(d)} stroke={SEAM} strokeWidth={10} />
            {size > 0.01 && <line x1={OUT_X + 16} x2={OUT_X + 16 + 54 * size} y1={outY(d)} y2={outY(d)} stroke={INK} strokeWidth={10} />}
            {anchoring ? (
              <g transform={`translate(${OUT_X} ${outY(d)})`}><Figure size={0.8} lit={(i) => DIGITS[d]![i] === "1"} color={won ? INK : "var(--color-gb-mute)"} /></g>
            ) : (
              <Tag x={OUT_X} y={outY(d) + 5.5} color={INK} size={16} weight={won ? 800 : 600}>{String(d)}</Tag>
            )}
            {!anchoring && drawnDigit === d && told && outShow > 0.6 && <circle data-digits="drawn" cx={OUT_X} cy={outY(d)} r={12} fill="none" stroke={emerald} strokeWidth={2.5} />}
            {wrong && values.digit === d && <circle data-digits="miss" cx={OUT_X} cy={outY(d)} r={12} fill="none" stroke={MISS} strokeWidth={2.5} strokeDasharray="5 3" className="gb-march" />}
          </g>
        );
      })}
      {wrong && values.digit === UNSURE && (
        // What "not sure" would look like: every output a little, none of them much.
        <line data-digits="miss" x1={OUT_X + 16 + 5.4} x2={OUT_X + 16 + 5.4} y1={outY(0) - 8} y2={outY(9) + 8} stroke={MISS} strokeWidth={2.5} strokeDasharray="6 4" className="gb-march" />
      )}
      {hint && digitChoices(p).filter((d) => d !== UNSURE).map((d) => (
        <g key={d} transform={`translate(${OUT_X - 32} ${outY(d)})`} data-digits="hint">
          <Figure size={1.1} lit={(i) => DIGITS[d]![i] === "1"} />
        </g>
      ))}
      {told && !anchoring && !formal && outShow > 0.9 && (
        <Tag x={GRID.x + (COLS * CELL) / 2} y={GRID.y + ROWS * CELL + 28} color={INK} size={14}>{t("digits.sure", { n: Math.round(clamp(shares[winner]!, 0, 1) * 100) })}</Tag>
      )}
      {formal && (
        <>
          <Tag x={GRID.x + (COLS * CELL) / 2} y={GRID.y - 14} color={blue} size={15}>x</Tag>
          <Tag x={126} y={150} color={violet} size={15}>f₁</Tag>
          <Tag x={214} y={outY(winner) + (winner > 4 ? -34 : 44)} color={violet} size={15}>f₂</Tag>
          <Tag x={OUT_X + 43} y={outY(winner) + 20} color={INK} size={13}>answer</Tag>
        </>
      )}
    </Svg>
  );
}

const solve = (target: Values): Values => ({ digit: answerOf(target), peek: 1 });

export const digitLayers: InteractiveDefinition = {
  Board,
  initialValues(spec, stage, target) {
    if (stage === 4) return solve(target);
    if (stage === 3) return {};
    return Object.fromEntries(spec.stage2Exploration.controls.map((c) => [c.variableName, c.initial]));
  },
  predictionControls(_spec, target) {
    return [{ variableName: "digit", label: "It answers", min: UNSURE, max: 9, step: 1, colorToken: "slate", choices: digitChoices(target), choiceLabels: { [UNSURE]: "lesson.choice.digit-layers.unsure" } }];
  },
  solve,
  evaluate(values, target): Verdict {
    const goal = answerOf(target);
    const delta = (values.digit ?? NaN) - goal;
    if (delta === 0) return { correct: true, delta: 0 };
    if (values.digit !== UNSURE) return { correct: false, delta, kind: "otherStrokes" };
    return { correct: false, delta, kind: target.noise === undefined ? "needsExact" : "saysUnsure" };
  },
  formatDelta: () => "",
};
