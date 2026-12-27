import { useTranslation } from "react-i18next";
import { bandColor, bandFill, INK, MUTE, QUANTITY, signed } from "../bands";
import { labelBox, Lattice, Svg, Tag } from "./board-kit";
import type { BoardProps, InteractiveDefinition, Values } from "./types";

/** (a + b)²: one square, two cuts, four pieces. */

const U = 21;
const MAX = 13;
const OX = 46;
const OY = 34;
const W = OX + MAX * U + 22;

/** A strip the answer left out, named inside it: along the strip when it is too narrow to read across. */
function MissingLabel({ x, y, w, h, k, text }: { x: number; y: number; w: number; h: number; k: number; text: string }) {
  const [cx, cy] = [x + w / 2, y + h / 2];
  const { x0, x1 } = labelBox(text, { x: 0, y: 0, anchor: "middle" }, 12 * k);
  return (
    <g transform={x1 - x0 > w - 4 * k ? `rotate(-90 ${cx} ${cy})` : undefined}>
      <Tag x={cx} y={cy + 4 * k} size={12} k={k}>
        {text}
      </Tag>
    </g>
  );
}

function Board({ stage, values, target, verdict, anchorT, changed, guide }: BoardProps) {
  const { t: tr } = useTranslation("learn");
  const a = stage === 3 ? (target.a ?? 1) : stage === 1 ? 5 : (values.a ?? 1);
  const b = stage === 3 ? (target.b ?? 1) : stage === 1 ? 3 : (values.b ?? 1);
  const gap = stage === 1 ? Math.sin(Math.PI * Math.min(1, anchorT * 1.25)) * 16 : 0;
  const guided = guide != null;
  const hidden = stage === 3 && verdict === null && !guided;
  /** A demonstration counts the pieces one by one; `target.squares` (assisted practice) gives the two squares. */
  const counted = (i: number, id: string) => (guided ? guide >= (i + 1) / 5 : !hidden || (target.squares === 1 && (id === "aa" || id === "bb")));
  // Which strips the answer left out: a² + b² skips both, a² + ab + b² skips one.
  const total = values.total;
  const missed = stage === 3 && verdict !== null && !verdict.correct;
  const skipped = !missed ? 0 : total === a * a + b * b ? 2 : total === a * a + a * b + b * b ? 1 : 0;
  const isMissed = (id: string) => (skipped === 2 && (id === "ab1" || id === "ab2")) || (skipped === 1 && id === "ab2");

  const sideA = bandColor(QUANTITY.first);
  const sideB = bandColor(QUANTITY.second);
  const H = OY + MAX * U + 52;
  // Once the square is fixed (prediction, formalization) the board crops to the figure so it is
  // the hero of the scene; k keeps labels and strokes at the same on-screen size. The crop has the
  // exploring board's proportions, so the board itself never changes size.
  const fit = stage >= 3;
  const n = a + b;
  const m = Math.max(1, Math.round((n / 0.66 - n) / 2)); // whole-peg margin on every side
  const span = (n + 2 * m + 1) * U; // half a peg of air beyond the outer pegs
  const k = fit ? span / W : 1;
  const box = fit
    ? { x: OX - m * U - U / 2, y: OY - m * U - U / 2, w: span, h: (span * H) / W }
    : undefined;
  const tick = (name: string) => (changed?.name === name ? changed.tick : 0);

  const A = a * U;
  const B = b * U;
  const pieces = [
    { id: "aa", x: OX, y: OY, w: A, h: A, token: QUANTITY.first, area: a * a, sym: "a²", pulse: tick("a") },
    { id: "ab1", x: OX + A + gap, y: OY, w: B, h: A, token: QUANTITY.product, area: a * b, sym: "ab", pulse: tick("a") + tick("b") },
    { id: "ab2", x: OX, y: OY + A + gap, w: A, h: B, token: QUANTITY.product, area: a * b, sym: "ab", pulse: tick("a") + tick("b") },
    { id: "bb", x: OX + A + gap, y: OY + A + gap, w: B, h: B, token: QUANTITY.second, area: b * b, sym: "b²", pulse: tick("b") },
  ];

  /** A number the narrowest strip still holds: at b = 1 the pieces must not lose their areas. */
  const fits = (text: string, w: number, h: number) => {
    const { x0, x1 } = labelBox(text, { x: 0, y: 0, anchor: "middle" }, 12 * k);
    return x1 - x0 <= w - 4 * k && h >= 18 * k;
  };
  /** The pieces in the order they are drawn, added up. */
  const sum = (parts: (string | number)[]) => `${parts.join(" + ")} = ${(a + b) ** 2}`;
  const picture = tr("pictures.splitSquare", { a, b });
  const shown = stage === 2 || stage === 4 || (stage === 3 && verdict?.correct);

  return (
    <Svg
      anchoring={stage === 1}
      width={W}
      height={H}
      box={box}
      label={shown ? `${picture}. ${tr("pictures.splitAreas", { first: a * a, strip: a * b, last: b * b })}` : picture}
    >
      {fit ? (
        <Lattice cols={n + 2 * m} rows={n + 2 * m} unit={U} ox={OX - m * U} oy={OY - m * U} r={1.6 * k} />
      ) : (
        <Lattice cols={MAX} rows={MAX} unit={U} ox={OX} oy={OY} />
      )}

      {pieces.map((p, i) => {
        const strip = isMissed(p.id);
        return (
          <g key={p.id}>
            <rect
              key={`${p.id}-${p.pulse}`}
              className="gb-snap gb-pulse"
              x={p.x}
              y={p.y}
              width={p.w}
              height={p.h}
              fill={strip ? "none" : bandFill(p.token, 26)}
              stroke={bandColor(p.token)}
              strokeWidth={(strip ? 3 : 2) * k}
              strokeDasharray={strip ? `${7 * k} ${4 * k}` : undefined}
            />
            {strip ? (
              <MissingLabel x={p.x} y={p.y} w={p.w} h={p.h} k={k} text={tr("pictures.missingPiece", { n: p.area })} />
            ) : (Math.min(p.w, p.h) >= 26 || (stage !== 4 && fits(String(p.area), p.w, p.h))) && (
              <Tag
                x={p.x + p.w / 2}
                y={p.y + p.h / 2 + 5 * k}
                color={stage === 4 ? bandColor(p.token) : INK}
                size={Math.min(p.w, p.h) / k >= 60 ? 16 : 12}
                k={k}
              >
                {!counted(i, p.id) ? "?" : stage === 4 ? `${p.sym} = ${p.area}` : p.area}
              </Tag>
            )}
          </g>
        );
      })}

      {/* Side lengths sit on the edges they measure */}
      <Tag x={OX + A / 2} y={OY - 10 * k} color={sideA} k={k}>
        {stage === 4 ? `a = ${a}` : a}
      </Tag>
      <Tag x={OX + A + gap + B / 2} y={OY - 10 * k} color={sideB} k={k}>
        {stage === 4 ? `b = ${b}` : b}
      </Tag>
      <Tag x={OX - 10 * k} y={OY + A / 2 + 5 * k} color={sideA} anchor="end" k={k}>
        {stage === 4 ? "a" : a}
      </Tag>
      <Tag x={OX - 10 * k} y={OY + A + gap + B / 2 + 5 * k} color={sideB} anchor="end" k={k}>
        {stage === 4 ? "b" : b}
      </Tag>

      {stage === 3 && (!guided || guide >= 1) && (
        <Tag x={OX + (A + B) / 2} y={OY + A + B + 30 * k} color={missed ? INK : MUTE} size={14} k={k}>
          {guided
            ? sum(pieces.map((p) => p.area))
            : verdict === null
            ? `your total: ${values.total ?? "?"}`
            : verdict.correct
              ? sum(pieces.map((p) => p.area))
              : `${values.total} → ${(a + b) ** 2}  (${signed(verdict.delta)})`}
        </Tag>
      )}
      {stage === 4 && (
        <Tag x={OX + (A + B) / 2} y={OY + A + B + 30 * k} color={INK} size={15} k={k}>
          {/* Each strip is one ab; the formula under the board then counts them together as 2ab */}
          {sum(pieces.map((p) => p.sym))}
        </Tag>
      )}
    </Svg>
  );
}

function solve(target: Values): Values {
  const a = target.a ?? 1;
  const b = target.b ?? 1;
  return { a, b, total: (a + b) ** 2 };
}

/**
 * The four boxes for "predict the total area": the true (a + b)² and three named misconceptions —
 * a² + b² (both strips forgotten), a² + ab + b² (one strip), 2(a + b) (doubled instead of squared).
 * Shown in ascending order so position gives nothing away.
 */
export function choicesFor(a: number, b: number): number[] {
  const truth = (a + b) ** 2;
  const candidates = [a * a + b * b, a * a + a * b + b * b, 2 * (a + b), truth + a * b, truth - 1, truth + 1];
  const out = [truth];
  for (const c of candidates) if (c > 0 && !out.includes(c) && out.length < 4) out.push(c);
  return out.sort((x, y) => x - y);
}

export const binomialSquare: InteractiveDefinition = {
  Board,
  initialValues(spec, stage, target) {
    // Nothing is picked until the learner commits to a box.
    if (stage === 3) return { a: target.a ?? 1, b: target.b ?? 1 };
    if (stage === 4) return solve(target);
    const v: Values = {};
    for (const c of spec.stage2Exploration.controls) v[c.variableName] = c.initial;
    return v;
  },
  predictionControls(_spec, target) {
    const choices = choicesFor(target.a ?? 1, target.b ?? 1);
    return [
      {
        variableName: "total",
        label: "Total area",
        min: choices[0]!,
        max: choices[choices.length - 1]!,
        step: 1,
        colorToken: "slate",
        choices,
      },
    ];
  },
  solve,
  evaluate(values, target) {
    const a = target.a ?? 1;
    const b = target.b ?? 1;
    const delta = (values.total ?? 0) - solve(target).total!;
    if (delta !== 0 && values.total === 2 * (a + b)) return { correct: false, delta, kind: "doubled" as const };
    return { correct: delta === 0, delta };
  },
  formatDelta(v) {
    return signed(v.delta);
  },
};
