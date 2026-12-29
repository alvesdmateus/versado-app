import i18n from "i18next";
import { bandColor, INK, MISS, MUTE, PANEL } from "../bands";
import { lerp, span, Svg, Tag } from "./board-kit";
import { MONO, useReveal } from "./code-kit";
import type { BoardProps, ControlDef, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * Numbers add, text joins (Programming, chapter 1). print(a + b) where each value is a number (a round
 * amber token) or text (a flat violet tile with quotes). Two numbers merge into their sum, two tiles
 * click together side by side, and a token with a tile bounce apart: Python stops with an error.
 * Shape and colour both carry the kind, so colour is never the only cue.
 * Result codes: 0 numbers add · 1 text joins · 2 error. Contract in `apps/api/src/content/programming.ts`.
 */

export const SUM = 0;
export const JOIN = 1;
export const ERROR = 2;
type Result = typeof SUM | typeof JOIN | typeof ERROR;

const tr = (key: string, opts?: Record<string, unknown>) => i18n.t(`learn:code.${key}`, opts) as string;

export function resultOf(aText: number, bText: number): Result {
  const at = aText >= 0.5;
  const bt = bText >= 0.5;
  return at && bt ? JOIN : !at && !bt ? SUM : ERROR;
}

/** What the result looks like printed (the error as its translated word). */
export function resultLabel(r: Result, a: number, b: number): string {
  // What print shows: text prints without its quotes, so "5" + "2" shows 52.
  return r === SUM ? String(a + b) : r === JOIN ? `${a}${b}` : tr("error");
}

type Kind = NonNullable<Verdict["kind"]>;

/** Name the mistake from the result picked (or built) against the true one. */
export function diagnose(picked: number, truth: Result): Kind | undefined {
  if (picked === truth) return undefined;
  if (truth === JOIN) return picked === SUM ? "numeric" : "error";
  if (truth === ERROR) return picked === SUM ? "converts" : "joins";
  return picked === JOIN ? "text" : "error";
}

/** In a write task the board runs what the learner built, so a miss is named after what those two pieces did. */
const BUILT: Record<Result, Kind> = { [SUM]: "merged", [JOIN]: "joined", [ERROR]: "bounced" };

const W = 340;
const H = 250;
const ROW = 112;
const RES = 200;
const LX = 112;
const RX = 228;
const MID = (LX + RX) / 2;
/** Second row, under the line of code: what it should do, or what the learner said it would. */
const NOTE = { x: 20, y: 68 };

function code(a: number, b: number, at: boolean, bt: boolean) {
  const v = (n: number, text: boolean) => (text ? `"${n}"` : String(n));
  return [
    { text: "print(", color: INK, weight: 500 },
    { text: v(a, at), color: bandColor(at ? "violet" : "amber"), weight: 700 },
    { text: " + ", color: MUTE, weight: 500 },
    { text: v(b, bt), color: bandColor(bt ? "violet" : "amber"), weight: 700 },
    { text: ")", color: INK, weight: 500 },
  ];
}

/** A value: a round number token or a flat text tile with its quotes. */
function Piece({ x, y, value, text, opacity = 1, ghost = false, scale = 1 }: { x: number; y: number; value: string; text: boolean; opacity?: number; ghost?: boolean; scale?: number }) {
  const band = ghost ? "ink" : text ? "violet" : "amber";
  const color = bandColor(band);
  const fill = ghost ? "none" : `color-mix(in srgb, ${color} 22%, ${PANEL})`;
  const dash = ghost ? "5 4" : undefined;
  const w = Math.max(44, value.length * 11 + 16) * scale;
  return (
    <g opacity={opacity}>
      {text ? (
        <rect x={x - w / 2} y={y - 19 * scale} width={w} height={38 * scale} rx={3} fill={fill} stroke={color} strokeWidth={2.25} strokeDasharray={dash} />
      ) : (
        <circle cx={x} cy={y} r={22 * scale} fill={fill} stroke={color} strokeWidth={2.25} strokeDasharray={dash} />
      )}
      <text aria-hidden x={x} y={y + 6} textAnchor="middle" fontFamily={MONO} fontSize={16} fontWeight={700} fill={ghost ? color : INK}>
        {value}
      </text>
    </g>
  );
}

/** The result row: a merged token, joined tiles, or a crack between two pieces that bounced apart. */
function Outcome({ r, a, b, y, ghost = false, x = MID }: { r: Result; a: number; b: number; y: number; ghost?: boolean; x?: number }) {
  if (r === SUM) return <Piece x={x} y={y} value={String(a + b)} text={false} ghost={ghost} scale={1.22} />;
  if (r === JOIN) {
    const value = `"${a}${b}"`;
    return (
      <g>
        <Piece x={x} y={y} value={value} text ghost={ghost} />
      </g>
    );
  }
  // Python's own error is red; the learner's wrong guess of one is a miss.
  const color = ghost ? MISS : bandColor("red");
  return (
    <g>
      <polyline points={`${x - 4},${y - 22} ${x + 5},${y - 9} ${x - 5},${y + 3} ${x + 4},${y + 16}`} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={ghost ? "4 3" : undefined} />
      <Tag x={x} y={y + 38} size={13} color={color}>
        TypeError
      </Tag>
    </g>
  );
}

function Board({ spec, stage, values, target, verdict, anchorT, guide, changed }: BoardProps) {
  const write = stage === 3 && target.write === 1;
  const guided = guide !== null && guide !== undefined;
  const fixed = spec.stage2Exploration.fixed ?? {};
  const p: Values = stage === 2 ? { ...fixed, ...values } : stage === 3 ? (write ? { ...target, ...values } : target) : target;
  const a = p.a ?? 3;
  const b = p.b ?? 4;
  const at = (p.aText ?? 0) >= 0.5;
  const bt = (p.bText ?? 0) >= 0.5;
  const r = resultOf(p.aText ?? 0, p.bText ?? 0);

  const t = useReveal(stage === 3 && verdict !== null && !guided, valueKinds.revealMs!(target, spec), verdict);
  const meet = stage === 2 || stage === 4 ? 1 : guided ? span(guide ?? 0, 0.2, 0.8) : verdict ? span(t, 0, 0.6) : 0;
  const shown = stage === 2 || stage === 4 || (guided && (guide ?? 0) >= 0.8) || (verdict !== null && t >= 0.6);
  const wrong = stage === 3 && verdict !== null && !verdict.correct && t >= 1;
  const pulse = changed ? changed.tick : 0;

  if (stage === 1) return <Anchor t={anchorT} />;

  const parts = code(a, b, at, bt);
  const label = shown ? tr("aria.kinds", { result: resultLabel(r, a, b) }) : tr("aria.kindsPredict");

  // Pieces travel down to the meeting point, then the outcome replaces them.
  const drift = (x: number) => (r === ERROR ? x : lerp(x, MID + (x < MID ? -24 : 24), meet));
  const yTravel = lerp(ROW, RES, meet);

  return (
    <Svg width={W} height={H} label={label}>
      <text aria-hidden x={20} y={42} fontFamily={MONO} fontSize={17} xmlSpace="preserve">
        {parts.map((s, i) => (
          <tspan key={i} fill={s.color} fontWeight={s.weight}>
            {s.text}
          </tspan>
        ))}
      </text>

      {/* The two values, each on its own peg */}
      <g key={`row-${pulse}`}>
        <Piece x={LX} y={ROW} value={at ? `"${a}"` : String(a)} text={at} opacity={shown && stage !== 2 && stage !== 4 ? 0.35 : 1} />
        <text aria-hidden x={MID} y={ROW + 7} textAnchor="middle" fontSize={22} fontWeight={700} fill={MUTE}>
          +
        </text>
        <Piece x={RX} y={ROW} value={bt ? `"${b}"` : String(b)} text={bt} opacity={shown && stage !== 2 && stage !== 4 ? 0.35 : 1} />
      </g>

      {/* Where they meet */}
      <line x1={LX} y1={ROW + 26} x2={MID - 10} y2={RES - 30} stroke={MUTE} strokeWidth={1.5} strokeDasharray="3 3" />
      <line x1={RX} y1={ROW + 26} x2={MID + 10} y2={RES - 30} stroke={MUTE} strokeWidth={1.5} strokeDasharray="3 3" />

      {!shown && meet > 0 && (
        <g>
          <Piece x={drift(LX)} y={yTravel} value={at ? `"${a}"` : String(a)} text={at} />
          <Piece x={drift(RX)} y={yTravel} value={bt ? `"${b}"` : String(b)} text={bt} />
        </g>
      )}
      {!shown && meet === 0 && (
        <text aria-hidden x={MID} y={RES + 7} textAnchor="middle" fontSize={22} fontWeight={700} fill={MUTE}>
          {write ? "" : "?"}
        </text>
      )}
      {/* Where the confirmation burst starts: the result, marked before the reveal ends. */}
      {stage === 3 && verdict?.correct && <rect data-burst x={MID - 30} y={RES - 20} width={60} height={40} fill="none" />}
      {shown && (
        <g key={`out-${r}-${pulse}`} className="gb-arrive" style={{ ["--dy" as string]: -30 }}>
          {r === ERROR && (
            <>
              <Piece x={MID - 62} y={RES} value={at ? `"${a}"` : String(a)} text={at} />
              <Piece x={MID + 62} y={RES} value={bt ? `"${b}"` : String(b)} text={bt} />
            </>
          )}
          <Outcome r={r} a={a} b={b} y={RES} />
        </g>
      )}

      {wrong && !write && values.result !== undefined && (
        <Tag {...NOTE} anchor="start" size={13} color={MISS}>
          {tr("youPicked", { value: resultLabel(values.result as Result, a, b) })}
        </Tag>
      )}
      {write && target.goal !== undefined && (
        <Tag {...NOTE} anchor="start" size={13} color={wrong ? MISS : MUTE}>
          {target.goal === ERROR ? tr("goalError") : tr("goal", { value: resultLabel(target.goal as Result, a, b) })}
        </Tag>
      )}

      {stage === 4 && (
        <Tag x={20} y={H - 10} anchor="start" size={13} color={bandColor(r === SUM ? "amber" : r === JOIN ? "violet" : "red")}>
          {r === JOIN ? `"${a}${b}"` : resultLabel(r, a, b)}
        </Tag>
      )}
    </Svg>
  );
}

// ── Stage 1: three meetings, each kept at its end so the last frame tells all three ────────────────

function Anchor({ t }: { t: number }) {
  const ease = (x: number) => 1 - (1 - x) ** 3;
  const rows = [62, 140, 218];
  const m1 = ease(span(t, 0.04, 0.26));
  const m2 = ease(span(t, 0.36, 0.58));
  const m3a = ease(span(t, 0.68, 0.8));
  const m3b = ease(span(t, 0.8, 0.94));
  const gap3 = m3a < 1 ? lerp(70, 34, m3a) : lerp(34, 92, m3b);
  return (
    <Svg anchoring width={W} height={H} label={tr("aria.kindsAnchor")}>
      {/* Two numbers merge into one bigger token */}
      {m1 < 1 ? (
        <>
          <Piece x={lerp(MID - 70, MID - 6, m1)} y={rows[0]!} value="" text={false} />
          <Piece x={lerp(MID + 70, MID + 6, m1)} y={rows[0]!} value="" text={false} />
        </>
      ) : (
        <Piece x={MID} y={rows[0]!} value="" text={false} scale={1.3} />
      )}
      {/* Two text tiles click together side by side */}
      <Piece x={lerp(MID - 80, MID - 22, m2)} y={rows[1]!} value="" text />
      <Piece x={lerp(MID + 80, MID + 22, m2)} y={rows[1]!} value="" text />
      {/* A token and a tile meet and bounce apart */}
      <Piece x={MID - gap3} y={rows[2]!} value="" text={false} />
      <Piece x={MID + gap3} y={rows[2]!} value="" text />
      {m3b > 0 && (
        <polyline points={`${MID - 4},${rows[2]! - 20} ${MID + 5},${rows[2]! - 7} ${MID - 5},${rows[2]! + 5} ${MID + 4},${rows[2]! + 18}`} fill="none" stroke={bandColor("red")} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" opacity={m3b} />
      )}
    </Svg>
  );
}

// ── Definition ─────────────────────────────────────────────────────────────────────────────────────

function kindToggle(variableName: "aText" | "bText", key: string): ControlDef {
  return {
    variableName,
    label: tr(key),
    min: 0,
    max: 1,
    step: 1,
    // Neutral: colour on this board means kind (amber number, violet text), not left or right.
    colorToken: "slate",
    choices: [0, 1],
    optionLabels: [tr("number"), tr("text")],
  };
}

function solve(target: Values): Values {
  if (target.write === 1) {
    const goal = target.goal ?? JOIN;
    return goal === SUM ? { aText: 0, bText: 0 } : goal === JOIN ? { aText: 1, bText: 1 } : { aText: 1, bText: 0 };
  }
  return { result: resultOf(target.aText ?? 0, target.bText ?? 0) };
}

export const valueKinds: InteractiveDefinition = {
  Board,
  initialValues(spec, stage, target) {
    if (stage === 3) {
      if (target.write !== 1) return {};
      // Two numbers to start from, unless they are the answer: the learner always has something to change.
      const start = target.goal === SUM ? 1 : 0;
      return { aText: start, bText: start };
    }
    if (stage === 4) return solve(target);
    const v: Values = {};
    for (const c of spec.stage2Exploration.controls) v[c.variableName] = c.initial;
    return v;
  },
  predictionControls(_spec, target) {
    if (target.write === 1) return [kindToggle("aText", "leftValue"), kindToggle("bText", "rightValue")];
    const a = target.a ?? 0;
    const b = target.b ?? 0;
    return [
      {
        variableName: "result",
        label: tr("printed"),
        min: SUM,
        max: ERROR,
        step: 1,
        colorToken: "slate",
        choices: [SUM, JOIN, ERROR],
        optionLabels: [resultLabel(SUM, a, b), resultLabel(JOIN, a, b), resultLabel(ERROR, a, b)],
      },
    ];
  },
  solve,
  evaluate(values, target): Verdict {
    if (target.write === 1) {
      const built = resultOf(values.aText ?? 0, values.bText ?? 0);
      return built === (target.goal ?? JOIN) ? { correct: true, delta: 0 } : { correct: false, delta: 0, kind: BUILT[built] };
    }
    const truth = resultOf(target.aText ?? 0, target.bText ?? 0);
    const picked = values.result ?? -1;
    const kind = diagnose(picked, truth);
    return kind ? { correct: false, delta: 0, kind } : { correct: true, delta: 0 };
  },
  formatDelta() {
    return "";
  },
  cue(name, next, prev, _spec, stage) {
    if (stage === 2 && (name === "aText" || name === "bText")) {
      const r = resultOf(name === "aText" ? next : (prev.aText ?? 0), name === "bText" ? next : (prev.bText ?? 0));
      return r === ERROR ? "place" : "snap";
    }
    return "place";
  },
  revealMs() {
    return 900;
  },
};
