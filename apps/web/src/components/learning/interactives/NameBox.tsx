import { useEffect, useRef } from "react";
import i18n from "i18next";
import { bandColor, MISS, MUTE, signed, type BandToken } from "../bands";
import { cue } from "../feedback";
import { lerp, span, Svg, Tag } from "./board-kit";
import { CodePanel, colX, NameBox as Box, OutputTray, pointerY, Token, useReveal, type CodeLayout, type Scrubber, type Slot } from "./code-kit";
import { blank, isAssign, lineText, lit, names, output, print, ref, runTo, set, spans, type Stmt } from "./program";
import { RAIL_CROSS, RAIL_GUTTER, Rails, useBoardInput } from "./rail";
import type { BoardProps, ControlDef, InteractiveDefinition, Values, Verdict } from "./types";

/**
 * Variables as named boxes (Programming, chapter 1). A short Python program sits on the left; its
 * line pointer is a vertical rail, thumb level with the line that just ran, and each line's effect
 * plays on the boxes on the right: a value flies from its line into a box, an overwritten value drops
 * out through the floor, a copy flies from box to box.
 * Modes (`stage2Exploration.fixed.mode`): 0 assign · 1 update · 2 copy · 3 swap. Contracts in
 * `apps/api/src/content/programming.ts`. Practice targets with `write: 1` have the learner build the
 * program for a printed goal from pieces (a value per blank, or the lines of a swap), then run it.
 */

export const ASSIGN = 0;
export const UPDATE = 1;
export const COPY = 2;
export const SWAP = 3;
type Mode = typeof ASSIGN | typeof UPDATE | typeof COPY | typeof SWAP;

/** Choice value for a word answer (both values kept / Python stops with an error). */
export const WORDS = -1;

const tr = (key: string, opts?: Record<string, unknown>) => i18n.t(`learn:code.${key}`, opts) as string;

export function modeOf(spec: BoardProps["spec"] | undefined): Mode {
  const m = spec?.stage2Exploration.fixed?.mode ?? ASSIGN;
  return (m === UPDATE || m === COPY || m === SWAP ? m : ASSIGN) as Mode;
}

const BOX_BAND: Record<string, BandToken> = { x: "blue", a: "blue", b: "violet", t: "slate" };
const bandOf = (name: string): BandToken => BOX_BAND[name] ?? "blue";

/** The lines a swap is built from, in the order that works. A choice value is an index here. */
export const SWAP_LINES: Stmt[] = [set("t", ref("a")), set("a", ref("b")), set("b", ref("t"))];
/** The blanks they go in, top to bottom. The last line is given: two blanks are the most a scene may ask for. */
const LINE_SLOTS = ["line3", "line4"] as const;
/** How the pieces lie in the tray: never the answer read from left to right. */
const TRAY_ORDER = [2, 1, 0];

/** The program a lesson runs, built from its numbers. */
export function program(mode: Mode, p: Values): Stmt[] {
  // Guided demonstrations morph values continuously; code only ever shows whole numbers.
  const n = (k: string, d = 0) => Math.round(p[k] ?? d);
  switch (mode) {
    case UPDATE:
      return [set("x", lit(n("start"))), set("x", ref("x", n("add", 1))), set("x", ref("x", n("add", 1))), print("x")];
    case COPY:
      return [set("a", lit(n("first"))), set("b", ref("a")), set("a", lit(n("later"))), print("b")];
    case SWAP: {
      const head = [set("a", lit(n("a"))), set("b", lit(n("b")))];
      if (p.write === 1) {
        return [...head, ...LINE_SLOTS.map((slot) => SWAP_LINES[n(slot, -1)] ?? blank()), SWAP_LINES[2]!, print("a", "b")];
      }
      return n("spare") >= 0.5
        ? [...head, set("t", ref("a")), set("a", ref("b")), set("b", ref("t")), print("a", "b")]
        : [...head, set("a", ref("b")), set("b", ref("a")), print("a", "b")];
    }
    default:
      return [set("x", lit(n("first"))), set("x", lit(n("second"))), print("x")];
  }
}

const MAX_LINES: Record<Mode, number> = { [ASSIGN]: 3, [UPDATE]: 4, [COPY]: 4, [SWAP]: 6 };
const MAX_BOXES: Record<Mode, number> = { [ASSIGN]: 1, [UPDATE]: 1, [COPY]: 2, [SWAP]: 3 };

/** A pair of printed numbers as one choice value (a, b single digits). */
const pair = (a: number, b: number) => a * 10 + b;

type Kind = NonNullable<Verdict["kind"]>;

/** The options of a prediction: value, its text, and the misconception it stands for (none = truth). */
export function options(mode: Mode, target: Values): { value: number; label: string; kind?: Kind }[] {
  const n = (k: string) => target[k] ?? 0;
  let out: { value: number; label: string; kind?: Kind }[];
  switch (mode) {
    case UPDATE: {
      const s = n("start");
      const a = n("add");
      out = [
        { value: s + 2 * a, label: String(s + 2 * a) },
        { value: s + a, label: String(s + a), kind: "once" },
        { value: s, label: String(s), kind: "unchanged" },
        { value: WORDS, label: tr("error"), kind: "equation" },
      ];
      break;
    }
    case COPY: {
      const f = n("first");
      const l = n("later");
      out = [
        { value: f, label: String(f) },
        { value: l, label: String(l), kind: "linked" },
        { value: f + l, label: String(f + l), kind: "added" },
      ];
      break;
    }
    case SWAP: {
      const a = n("a");
      const b = n("b");
      const opt = (x: number, y: number, kind?: Kind) => ({ value: pair(x, y), label: `${x} ${y}`, kind });
      out =
        n("spare") >= 0.5
          ? [opt(b, a), opt(b, b, "lost"), opt(a, b, "unchanged")]
          : [opt(b, b), opt(b, a, "swapped"), opt(a, a, "backwards")];
      break;
    }
    default: {
      const f = n("first");
      const s = n("second");
      out = [
        { value: s, label: String(s) },
        { value: f, label: String(f), kind: "first" },
        { value: f + s, label: String(f + s), kind: "added" },
        { value: WORDS, label: `${f} ${s}`, kind: "both" },
      ];
    }
  }
  // Show options in reading order (numbers ascending, words last) so the answer's place says nothing.
  return [...out].sort((p, q) => (p.value === WORDS ? 1 : q.value === WORDS ? -1 : p.value - q.value));
}

/** The printed truth of a prediction target, as a choice value. */
function truth(mode: Mode, target: Values): number {
  const out = output(program(mode, target));
  return mode === SWAP ? pair(out[0] ?? 0, out[1] ?? 0) : (out[0] ?? 0);
}

/** Line where the learner's model parts from the program (0-based), by misconception. */
export function divergeLine(mode: Mode, kind: Kind | undefined, spare = 0): number | null {
  if (!kind) return null;
  if (mode === UPDATE) return kind === "once" ? 2 : 1;
  if (mode === COPY) return kind === "linked" ? 2 : 1;
  if (mode === SWAP) return spare >= 0.5 ? (kind === "unchanged" ? 3 : 2) : 2;
  return 1;
}

/** Which control a blank or a literal on a line is, while the learner may edit the program. */
export function slotNames(mode: Mode, write: boolean): Record<number, string> {
  if (mode === UPDATE) return write ? { 0: "start", 1: "add", 2: "add" } : { 1: "add", 2: "add" };
  if (mode === COPY) return write ? { 0: "first", 2: "later" } : { 0: "first" };
  if (mode === SWAP) return write ? { 2: LINE_SLOTS[0], 3: LINE_SLOTS[1] } : {};
  return write ? { 0: "first", 1: "second" } : { 1: "second" };
}

/** An update line's number is the amount added (emerald, like the piece that joins); others are values. */
const litBand = (mode: Mode, line: number): BandToken => (mode === UPDATE && (line === 1 || line === 2) ? "emerald" : "amber");

const LAYOUT: CodeLayout = { x: 22, top: 30, lineH: 30, size: 15 };
const W = 340;
const BOX_CX = 268;
const BOX_TOP = 46;
const BOX_H = 50;
const BOX_GAP = 30;
/** Room above line 1 for the step rail's name; stage 1 keeps it too so the board never resizes. */
const HEAD = 16;
/** Centre of the board's own area (the viewBox starts RAIL_GUTTER left of 0). */
const MID_X = (W - RAIL_GUTTER) / 2;
const viewFrame = (H: number) => ({ x: 0, y: -HEAD, w: W, h: H + HEAD });

function geometry(mode: Mode) {
  const codeBottom = LAYOUT.top + MAX_LINES[mode] * LAYOUT.lineH;
  const nb = MAX_BOXES[mode];
  const boxesBottom = BOX_TOP + nb * BOX_H + (nb - 1) * BOX_GAP;
  const trayY = Math.max(codeBottom, boxesBottom) + 12;
  return { trayY, H: trayY + 50 };
}

const boxTop = (i: number) => BOX_TOP + i * (BOX_H + BOX_GAP);
const tokenY = (i: number) => boxTop(i) + BOX_H - 19;

function Board({ spec, stage, values, target, verdict, anchorT, guide, input, changed }: BoardProps) {
  const mode = modeOf(spec);
  const { trayY, H } = geometry(mode);
  const write = stage === 3 && target.write === 1;
  const guided = guide !== null && guide !== undefined;
  const board = useBoardInput(input, values);

  const params: Values =
    stage === 2
      ? { ...spec.stage2Exploration.fixed, ...values }
      : stage === 4
        ? mode === SWAP
          ? { ...target, spare: 1 }
          : target
        : write
          ? { ...target, ...values }
          : target;
  const pieces = write && !guided;
  const prog = program(mode, params);
  /** Lines that run: all of them, unless one reads an empty box and Python stops there. */
  const stop = runTo(prog, prog.length).error;
  const N = prog.length;
  const last = stop === undefined ? N : stop + 1;

  // Stage 3 runs the program after a committed answer (or a guided demonstration runs it).
  const revealing = stage === 3 && (verdict !== null || guided);
  const t = useReveal(stage === 3 && verdict !== null && !guided, nameBox.revealMs!(target, spec), verdict);
  const step =
    stage === 2
      ? Math.min(N, values.step ?? 0)
      : stage === 4
        ? N
        : guided
          ? Math.min(N, Math.floor((guide ?? 0) * (N + 1)))
          : verdict
            ? Math.min(last, Math.floor(t * (N + 1)))
            : 0;
  const hidden = stage === 3 && !revealing;

  // Animate a line's effect only when the pointer moves forward onto it, and keep that state until
  // the pointer moves again (the reveal re-renders every frame; the flight must not restart or stop).
  const motion = useRef({ step, forward: false });
  if (motion.current.step !== step) motion.current = { step, forward: step > motion.current.step };
  const forward = motion.current.forward;
  const heard = useRef(step);
  useEffect(() => {
    if (step > heard.current && revealing) cue(isAssign(prog[step - 1]) ? "snap" : "step", 0.8);
    heard.current = step;
  }, [step, revealing]); // eslint-disable-line react-hooks/exhaustive-deps

  if (stage === 1) return <Anchor mode={mode} t={anchorT} />;

  const frame = runTo(prog, step);
  const ran = prog[step - 1];
  const boxNames = mode === SWAP ? ["a", "b", ...(names(prog).includes("t") ? ["t"] : [])] : names(prog);
  const index = (name: string) => boxNames.indexOf(name);
  const slots = slotNames(mode, write);

  /** Where the value that just landed came from: its literal on the line, another box, or its own box. */
  const origin = (name: string): { x: number; y: number } | undefined => {
    if (!forward || !isAssign(ran) || ran.assign !== name) return undefined;
    if ("lit" in ran.expr) {
      const sp = spans(ran).find((p) => p.kind === "lit");
      return { x: colX(LAYOUT, (sp?.col ?? 0) + (sp?.text.length ?? 1) / 2), y: pointerY(LAYOUT, step) };
    }
    if (ran.expr.ref !== name && index(ran.expr.ref) >= 0) return { x: BOX_CX, y: tokenY(index(ran.expr.ref)) };
    return { x: BOX_CX, y: tokenY(index(name)) - 30 };
  };

  const scrub: Scrubber | undefined = input && !pieces
    ? {
        slot: (line, sp) => (sp.kind === "lit" && board.can(slots[line] ?? "") ? slots[line] : undefined),
        can: board.can,
        set: board.set,
        value: (name) => values[name] ?? 0,
        color: (name) => (name === "add" ? "emerald" : "amber"),
      }
    : undefined;

  const slotOf = (line: number): { slot: Slot; whole: boolean } | undefined => {
    // Blanks last while the program is being written: once it is right, it is plain code.
    const name = pieces && input ? slots[line] : undefined;
    if (!name || input?.given?.includes(name)) return undefined;
    return {
      slot: {
        name,
        band: mode === SWAP ? "slate" : litBand(mode, line),
        filled: values[name] !== undefined,
        clear: board.can(name) ? () => input?.onClear?.(name) : undefined,
      },
      whole: mode === SWAP,
    };
  };

  const wrong = stage === 3 && verdict !== null && !verdict.correct && t >= 1;
  const out = frame.out;
  const picked = values.printed;
  const pulse = changed && changed.name !== "step" ? changed.tick : 0;

  const label = hidden
    ? tr("aria.predict", { lines: N })
    : frame.error !== undefined
      ? tr("aria.error", { n: frame.error + 1 })
      : out
      ? tr("aria.printed", { value: out.join(" ") })
      : tr("aria.step", { step, lines: N });

  return (
    <Svg width={W} height={H} box={viewFrame(H)} label={label} gutter={{ left: RAIL_GUTTER }}>
      <CodePanel
        prog={prog}
        layout={LAYOUT}
        colorOf={bandOf}
        litColor={(line) => litBand(mode, line)}
        pointer={hidden && !write ? null : write && !revealing ? null : step}
        dim={stage === 2 || revealing}
        diverge={wrong ? (write ? divergeWrite(mode, prog, target, values) : divergeLine(mode, verdict?.kind, target.spare)) : null}
        scrub={scrub}
        slotOf={slotOf}
      />

      {boxNames.map((name, i) => {
        const v = frame.env[name];
        const lost = forward && frame.lost?.name === name ? frame.lost.value : undefined;
        return (
          <Box key={name} cx={BOX_CX} top={boxTop(i)} name={name} band={bandOf(name)} pulse={forward && isAssign(ran) && ran.assign === name ? step : pulse}>
            {hidden ? (
              <text aria-hidden x={BOX_CX} y={tokenY(i) + 6} textAnchor="middle" fontSize={18} fontWeight={700} fill={MUTE}>
                ?
              </text>
            ) : (
              <>
                {lost !== undefined && <Token key={`lost-${step}`} x={BOX_CX} y={tokenY(i)} value={lost} departing />}
                {v !== undefined && <Token key={`${name}-${step}-${v}`} x={BOX_CX} y={tokenY(i)} value={v} from={origin(name)} />}
              </>
            )}
          </Box>
        );
      })}

      <OutputTray x={LAYOUT.x - 8} y={trayY} width={W - LAYOUT.x - 4} label={tr("output")}>
        {/* Where the confirmation burst starts: the first printed value, present before the reveal ends. */}
        {stage === 3 && verdict?.correct && <rect data-burst x={LAYOUT.x + 66} y={trayY + 7} width={36} height={28} fill="none" />}
        {hidden || !out ? (
          <text aria-hidden x={LAYOUT.x + 74} y={trayY + 27} fontSize={18} fontWeight={700} fill={MUTE}>
            {hidden ? "?" : ""}
            {frame.error !== undefined && <tspan fill={bandColor("red")}>NameError</tspan>}
          </text>
        ) : (
          out.map((v, i) => (
            <Token key={`out-${i}-${step}`} x={LAYOUT.x + 84 + i * 46} y={trayY + 21} value={v} from={forward ? { x: LAYOUT.x + 84 + i * 46, y: trayY + 6 } : undefined} />
          ))
        )}
        {write && target.goal !== undefined && (
          <Tag x={W - 10} y={trayY + 26} anchor="end" size={13} color={wrong ? MISS : MUTE}>
            {tr("goal", { value: target.goal })}
          </Tag>
        )}
        {wrong && !write && picked !== undefined && (
          <Tag x={W - 10} y={trayY + 26} anchor="end" size={13} color={MISS}>
            {tr("youPicked", { value: options(mode, target).find((o) => o.value === picked)?.label ?? "?" })}
          </Tag>
        )}
      </OutputTray>

      <Rails
        input={input}
        values={values}
        bind={{ step: { axis: "y", at: (v) => pointerY(LAYOUT, Math.min(v, N)), cross: -RAIL_CROSS, reach: LAYOUT.x - 14, head: HEAD } }}
      />
    </Svg>
  );
}

/** In a write task, the line whose literal the learner should have set differently. */
export function divergeWrite(mode: Mode, prog: Stmt[], target: Values, values: Values): number | null {
  // Right after one update: it is the second update line that was left out of the count.
  if (mode === UPDATE) return (values.start ?? 0) + (values.add ?? 0) === target.goal ? 2 : 1;
  if (mode === COPY) return values.later === target.goal ? 2 : 0;
  if (mode === SWAP) {
    // The line Python stops at, or the first one that knocks a value out of its box.
    const { error } = runTo(prog, prog.length);
    if (error !== undefined) return error;
    for (let step = 1; step <= prog.length; step++) if (runTo(prog, step).lost) return step - 1;
    return 2;
  }
  return 1;
}

// ── Stage 1: boxes and tokens only, no code and no numbers ─────────────────────────────────────────

function AnchorToken({ x, y, wide = false, opacity = 1 }: { x: number; y: number; wide?: boolean; opacity?: number }) {
  const w = wide ? 46 : 30;
  const band: BandToken = wide ? "emerald" : "amber";
  return (
    <rect x={x - w / 2} y={y - 14} width={w} height={28} rx={7} opacity={opacity} fill={`color-mix(in srgb, ${bandColor(band)} 25%, var(--color-gb-panel))`} stroke={bandColor(band)} strokeWidth={2.25} />
  );
}

/** Quadratic arc between two points (a value flying between boxes). */
function arc(t: number, a: { x: number; y: number }, b: { x: number; y: number }, lift = 60) {
  const mx = (a.x + b.x) / 2;
  const my = Math.min(a.y, b.y) - lift;
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * mx + t * t * b.x, y: u * u * a.y + 2 * u * t * my + t * t * b.y };
}

function ArcGuide({ a, b, lift = 60 }: { a: { x: number; y: number }; b: { x: number; y: number }; lift?: number }) {
  const mx = (a.x + b.x) / 2;
  const my = Math.min(a.y, b.y) - lift;
  return <path d={`M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`} fill="none" stroke={MUTE} strokeWidth={1.5} strokeDasharray="3 3" />;
}

function Anchor({ mode, t }: { mode: Mode; t: number }) {
  const H = geometry(mode).H;
  const ease = (x: number) => 1 - (1 - x) ** 3;
  const drop = (x: number) => x * x;
  let scene: React.ReactNode;

  if (mode === ASSIGN) {
    const cx = MID_X;
    const top = 70;
    const floor = top + BOX_H - 19;
    const a = ease(span(t, 0.06, 0.3));
    const b = ease(span(t, 0.45, 0.66));
    const out = drop(span(t, 0.6, 0.85));
    scene = (
      <Box cx={cx} top={top} name="" band="blue">
        <AnchorToken x={cx} y={lerp(-20, floor, a) + out * 60} opacity={1 - out} />
        {t >= 0.45 && <AnchorToken x={cx} y={lerp(-20, floor, b)} wide />}
      </Box>
    );
  } else if (mode === UPDATE) {
    const cx = MID_X;
    const top = 80;
    const floor = top + BOX_H - 19;
    const up = ease(span(t, 0.12, 0.32)) - ease(span(t, 0.62, 0.82));
    // The added piece flies in first, then merges into the token.
    const fly = ease(span(t, 0.2, 0.36));
    const join = ease(span(t, 0.36, 0.56));
    const y = floor - up * 56;
    const w = 30 + join * 16;
    scene = (
      <g>
        {t >= 0.62 && <ArcGuide a={{ x: cx - 26, y: floor - 16 }} b={{ x: cx + 26, y: floor - 16 }} lift={62} />}
        <Box cx={cx} top={top} name="" band="blue">
          <rect x={cx - w / 2} y={y - 14} width={w} height={28} rx={7} fill={`color-mix(in srgb, ${bandColor("amber")} 25%, var(--color-gb-panel))`} stroke={bandColor("amber")} strokeWidth={2.25} />
          {/* It keeps its size all the way: up to the token's edge, then the token grows around it. */}
          {t >= 0.2 && <rect x={lerp(lerp(W - 40, cx + 15, fly), cx + 7, join)} y={y - 10} width={13} height={20} rx={4} fill={bandColor("emerald")} opacity={lerp(1, 0.85, join)} />}
        </Box>
      </g>
    );
  } else if (mode === COPY) {
    const A = { x: MID_X - 65, y: 90 + BOX_H - 19 };
    const B = { x: MID_X + 65, y: 90 + BOX_H - 19 };
    const fly = ease(span(t, 0.15, 0.45));
    const swap = drop(span(t, 0.58, 0.82));
    const land = ease(span(t, 0.55, 0.75));
    const twin = arc(fly, A, B);
    scene = (
      <g>
        {t >= 0.45 && <ArcGuide a={A} b={B} />}
        <Box cx={A.x} top={90} name="" band="blue">
          <AnchorToken x={A.x} y={A.y + swap * 60} opacity={1 - swap} />
          {t >= 0.55 && <AnchorToken x={A.x} y={lerp(-10, A.y, land)} wide />}
        </Box>
        <Box cx={B.x} top={90} name="" band="violet" />
        {t >= 0.15 && <AnchorToken x={twin.x} y={twin.y} />}
      </g>
    );
  } else {
    const A = { x: MID_X - 65, y: 70 + BOX_H - 19 };
    const B = { x: MID_X + 65, y: 70 + BOX_H - 19 };
    const T = { x: MID_X, y: 170 + BOX_H - 19 };
    // Direct trade (0 → 0.4): b's value copies into a and knocks a's out; the scene then resets.
    const copy1 = ease(span(t, 0.06, 0.24));
    const fall = drop(span(t, 0.2, 0.38));
    const fade = span(t, 0.4, 0.47);
    // Through the spare box (0.5 → 0.95).
    const m1 = ease(span(t, 0.5, 0.64));
    const m2 = ease(span(t, 0.66, 0.8));
    const m3 = ease(span(t, 0.82, 0.96));
    const second = t >= 0.47;
    const narrow = !second ? A : m1 < 1 ? arc(m1, A, T, 20) : m3 > 0 ? arc(m3, T, B) : T;
    const wide = !second ? B : m2 > 0 ? arc(m2, B, A) : B;
    scene = (
      <g>
        {t >= 0.96 && (
          <>
            <ArcGuide a={A} b={T} lift={20} />
            <ArcGuide a={B} b={A} />
            <ArcGuide a={T} b={B} lift={-60} />
          </>
        )}
        <Box cx={A.x} top={70} name="" band="blue" />
        <Box cx={B.x} top={70} name="" band="violet" />
        <Box cx={T.x} top={170} name="" band="slate" />
        {!second ? (
          <g opacity={1 - fade}>
            <AnchorToken x={A.x} y={A.y + fall * 70} opacity={1 - fall} />
            <AnchorToken x={B.x} y={B.y} wide />
            {copy1 > 0 && <AnchorToken {...arc(copy1, B, A)} wide />}
          </g>
        ) : (
          <g>
            <AnchorToken x={narrow.x} y={narrow.y} />
            <AnchorToken x={wide.x} y={wide.y} wide />
          </g>
        )}
      </g>
    );
  }

  return (
    <Svg anchoring width={W} height={H} box={viewFrame(H)} label={tr("aria.anchor")} gutter={{ left: RAIL_GUTTER }}>
      {/* The scene has no code beside it, so it sits centred and a little larger. */}
      <g transform={`translate(${MID_X} ${H / 2}) scale(1.3) translate(${-MID_X} ${-H / 2})`}>{scene}</g>
    </Svg>
  );
}

// ── Definition ─────────────────────────────────────────────────────────────────────────────────────

/**
 * The values in the tray for a goal: the ones that solve it, and the ones a named misconception reaches
 * for (the goal itself in the wrong line, a sum that adds the boxes, one update instead of two).
 */
export function trayValues(mode: Mode, target: Values): number[] {
  const goal = target.goal ?? 0;
  const start = target.start ?? 0;
  const other = (mode === COPY ? target.later : target.first) ?? 0;
  const pool =
    mode === UPDATE
      ? [start, (goal - start) / 2, goal - start, (goal + start) / 2, goal]
      : [goal, other, goal + other, Math.abs(goal - other)];
  return [...new Set(pool)].sort((a, b) => a - b);
}

/** The blanks of a program the learner writes: a number on some lines, or the lines of a swap. */
function writeControls(mode: Mode, target: Values): ControlDef[] {
  if (mode === SWAP) {
    return LINE_SLOTS.map((variableName, i) => ({
      variableName,
      label: tr("line", { n: i + 3 }),
      min: 0,
      max: SWAP_LINES.length - 1,
      step: 1,
      colorToken: "slate",
      piece: "line",
      choices: TRAY_ORDER,
      optionLabels: TRAY_ORDER.map((o) => lineText(SWAP_LINES[o]!)),
    }));
  }
  const choices = trayValues(mode, target);
  const c = (variableName: string, key: string): ControlDef => ({
    variableName,
    label: tr(key),
    min: choices[0]!,
    max: choices[choices.length - 1]!,
    step: 1,
    colorToken: variableName === "add" ? "emerald" : "amber",
    piece: "value",
    choices,
  });
  if (mode === UPDATE) return [c("start", "line1Value"), c("add", "amount")];
  if (mode === COPY) return [c("first", "line1Value"), c("later", "line3Value")];
  return [c("first", "line1Value"), c("second", "line2Value")];
}

function solve(target: Values, spec?: BoardProps["spec"]): Values {
  const mode = modeOf(spec);
  if (target.write === 1) {
    const goal = target.goal ?? 0;
    if (mode === UPDATE) return { start: target.start ?? 0, add: ((goal - (target.start ?? 0)) / 2) };
    if (mode === COPY) return { first: goal, later: target.later ?? 0 };
    if (mode === SWAP) return Object.fromEntries(LINE_SLOTS.map((slot, i) => [slot, i]));
    return { first: target.first ?? 0, second: goal };
  }
  return { printed: truth(mode, target) };
}

function evaluateWrite(mode: Mode, values: Values, target: Values): Verdict {
  const goal = target.goal ?? 0;
  if (mode === SWAP) {
    const prog = program(mode, { ...target, ...values });
    const out = output(prog);
    if (out[0] === target.b && out[1] === target.a) return { correct: true, delta: 0 };
    // A wrong order reads the spare box while it is empty, or overwrites a value nobody saved; the board
    // outlines that line.
    return { correct: false, delta: 0, kind: runTo(prog, prog.length).error === undefined ? undefined : "unset" };
  }
  const out = output(program(mode, { ...target, ...values }))[0] ?? 0;
  const delta = out - goal;
  if (delta === 0) return { correct: true, delta };
  let kind: Kind | undefined;
  if (mode === ASSIGN) kind = values.first === goal ? "first" : (values.first ?? 0) + (values.second ?? 0) === goal ? "added" : undefined;
  if (mode === UPDATE) kind = (values.start ?? 0) + (values.add ?? 0) === goal ? "once" : values.start === goal ? "unchanged" : undefined;
  if (mode === COPY) kind = values.later === goal ? "linked" : undefined;
  return { correct: false, delta, kind };
}

export const nameBox: InteractiveDefinition = {
  Board,
  axes: { step: "y" },
  initialValues(spec, stage, target) {
    if (stage === 3) {
      return {}; // Nothing picked, and every blank empty.
    }
    if (stage === 4) return solve(target, spec);
    const v: Values = {};
    for (const c of spec.stage2Exploration.controls) v[c.variableName] = c.initial;
    return v;
  },
  predictionControls(spec, target) {
    const mode = modeOf(spec);
    if (target.write === 1) return writeControls(mode, target);
    const opts = options(mode, target);
    return [
      {
        variableName: "printed",
        label: tr("printed"),
        min: Math.min(...opts.map((o) => o.value)),
        max: Math.max(...opts.map((o) => o.value)),
        step: 1,
        colorToken: "slate",
        choices: opts.map((o) => o.value),
        optionLabels: opts.map((o) => o.label),
      },
    ];
  },
  solve,
  evaluate(values, target, _tolerance, spec): Verdict {
    const mode = modeOf(spec);
    if (target.write === 1) return evaluateWrite(mode, values, target);
    const picked = values.printed;
    const truthValue = truth(mode, target);
    if (picked === truthValue) return { correct: true, delta: 0 };
    const opt = options(mode, target).find((o) => o.value === picked);
    const delta = picked === undefined || picked === WORDS || mode === SWAP ? 0 : picked - truthValue;
    return { correct: false, delta, kind: opt?.kind };
  },
  formatDelta(v) {
    return signed(v.delta);
  },
  cue(name, next, prev, spec, stage) {
    if (name !== "step") return stage === 3 ? "snap" : "place";
    const prog = program(modeOf(spec), { ...(stage === 2 ? spec.stage2Exploration.fixed : {}), ...prev });
    return next > (prev.step ?? 0) && isAssign(prog[next - 1]) ? "snap" : "step";
  },
  revealMs(_target, spec) {
    return (MAX_LINES[modeOf(spec)] + 1) * 320;
  },
};
