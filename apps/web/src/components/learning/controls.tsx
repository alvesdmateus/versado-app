import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { Minus, Plus } from "lucide-react";
import type { ColorMappingEntry } from "./formula-types";
import { bandColor, fmt, isQuantity } from "./bands";
import type { ControlDef, InteractiveDefinition, Values } from "./interactives";
import { TokenTray } from "./tokens";

/**
 * Controls bound to a board axis become rails drawn by the board itself; the rest stay band sliders
 * under it. See `interactives/rail.tsx`.
 */
/** A multiple-choice control with nothing picked yet: the prediction cannot be committed. */
export function unanswered(controls: ControlDef[], values: Values): boolean {
  return controls.some((c) => c.choices && values[c.variableName] === undefined);
}

export function splitControls(def: InteractiveDefinition, controls: ControlDef[]) {
  const axes = def.axes ?? {};
  return {
    bound: controls.filter((c) => axes[c.variableName]),
    free: controls.filter((c) => !axes[c.variableName]),
  };
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** Still frames a demonstration is cut into when motion is reduced: a third of it per step, at most. */
const DEMO_STEPS = 3;
/** Longest time one frame may advance a demonstration, so it pauses while the app is in the background. */
const MAX_FRAME_MS = 100;

/** Still frames behind a point of a demonstration; the margin absorbs 2/3 not being exact. */
const framesPassed = (t: number) => Math.floor(t * DEMO_STEPS + 1e-6);

export interface Demo {
  /** How far the demonstration has run, 0 to 1. */
  t: number;
  /** It has been seen to its end (now or on an earlier visit): the learner may move on at any time. */
  watched: boolean;
  /** The learner is stepping through still frames, and there are more to come. */
  stepping: boolean;
  next: () => void;
  replay: () => void;
}

/**
 * Runs a demonstration (the Stage-1 opening, a guided practice item, a worked correction) from 0 to 1.
 * It plays over `seconds`; with reduced motion nothing plays, and the learner steps through
 * at most `DEMO_STEPS` still frames instead: a step runs on to the next frame that looks different
 * in `view`. Changing that setting midway carries on from the same point.
 * `key` names the demonstration: a new one starts from its beginning.
 */
export function useDemo(
  active: boolean,
  seconds: number,
  key: string | number,
  opts: {
    /** Where it is drawn. */
    view?: RefObject<HTMLElement>;
    /** Seen on an earlier visit. */
    seen?: boolean;
    /** With reduced motion, open on the last frame: the result is enough until Replay is asked for. */
    still?: boolean;
  } = {}
): Demo {
  const reduced = usePrefersReducedMotion();
  const [t, setT] = useState(0);
  const [replays, setReplays] = useState(0);
  const at = useRef(0);
  const run = useRef("");
  const watched = useRef<string | number | null>(null);
  const still = !!opts.still && replays === 0;

  const show = (next: number) => {
    at.current = next;
    if (next >= 1) watched.current = key;
    setT(next);
  };

  useLayoutEffect(() => {
    if (!active) {
      run.current = "";
      return;
    }
    const id = `${key}:${replays}`;
    if (run.current !== id) {
      run.current = id;
      show(reduced && still ? 1 : 0);
    }
    if (at.current >= 1) return;
    if (reduced) {
      show(framesPassed(at.current) / DEMO_STEPS);
      return;
    }
    let last = performance.now();
    let raf = requestAnimationFrame(function frame(now) {
      const elapsed = Math.min(MAX_FRAME_MS, Math.max(0, now - last));
      last = now;
      show(Math.min(1, at.current + elapsed / (seconds * 1000)));
      if (at.current < 1) raf = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(raf);
  }, [active, seconds, reduced, key, replays]);

  const next = () => {
    let n = framesPassed(at.current) + 1;
    const view = opts.view?.current;
    if (view) {
      // Drawn and compared before the browser paints, so only the frame settled on is ever seen.
      const drawn = (frame: number) => {
        flushSync(() => setT(frame / DEMO_STEPS));
        return view.innerHTML;
      };
      const before = view.innerHTML;
      while (n < DEMO_STEPS && drawn(n) === before) n++;
      const shown = drawn(n);
      while (n < DEMO_STEPS && drawn(n + 1) === shown) n++;
    }
    show(Math.min(1, n / DEMO_STEPS));
  };

  return {
    t,
    watched: !!opts.seen || (active && t >= 1) || watched.current === key,
    stepping: reduced && active && t < 1,
    next,
    replay: () => setReplays((n) => n + 1),
  };
}

/** A band on a track with a peg thumb. Native range input, so keyboard and screen readers work. */
export function BandSlider({
  control,
  value,
  onChange,
  disabled,
  shortLabel,
}: {
  control: ControlDef;
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  /** Every label in the stack is a letter or two: the track takes the room a word would need. */
  shortLabel?: boolean;
}) {
  const { t } = useTranslation("learn");
  const fill = ((value - control.min) / (control.max - control.min)) * 100;
  const color = bandColor(control.colorToken);
  const nudge = (dir: 1 | -1) => {
    const next = Math.round((value + dir * control.step) / control.step) * control.step;
    onChange(Math.min(control.max, Math.max(control.min, next)));
  };
  // As wide as its longest value, so the buttons beside it never move.
  const digits = Math.max(...[control.min, control.max, control.min + control.step, control.max - control.step].map((v) => fmt(v).length));
  const stepBtn =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-[5px] border border-gb-seam text-gb-ink transition-colors hover:border-gb-mute active:bg-gb-seam/60 disabled:opacity-35";
  return (
    // With enlarged text the name and track take a row of their own, above the value and its buttons.
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex min-w-0 flex-1 basis-[8.5rem] items-center gap-3">
        <span className={`${shortLabel ? "min-w-4" : "w-20"} shrink-0 text-sm font-semibold leading-tight`} style={{ color }}>
          {control.label}
        </span>
        <input
          type="range"
          className="gb-range"
          min={control.min}
          max={control.max}
          step={control.step}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          style={{ ["--band" as string]: color, ["--fill" as string]: `${fill}%` }}
          aria-valuetext={fmt(value)}
        />
      </label>
      <button type="button" className={`${stepBtn} ml-auto`} onClick={() => nudge(-1)} disabled={disabled || value <= control.min} aria-label={t("lesson.decrease", { label: control.label })}>
        <Minus className="h-4 w-4" strokeWidth={2.5} />
      </button>
      <span className="shrink-0 text-center font-mono text-reading" style={{ width: `${digits}ch` }}>
        {fmt(value)}
      </span>
      <button type="button" className={stepBtn} onClick={() => nudge(1)} disabled={disabled || value >= control.max} aria-label={t("lesson.increase", { label: control.label })}>
        <Plus className="h-4 w-4" strokeWidth={2.5} />
      </button>
    </div>
  );
}

export function ControlStack({
  controls,
  values,
  onChange,
  onClear,
  disabled,
  locked = [],
}: {
  controls: ControlDef[];
  values: Values;
  onChange: (name: string, v: number) => void;
  /** Empties a blank filled from the token tray. */
  onClear?: (name: string) => void;
  disabled?: boolean;
  /** Controls preset by the system (assisted completion): shown at their value, not movable. */
  locked?: string[];
}) {
  const shortLabels = controls.every((c) => c.label.length <= 2);
  const pieces = controls.filter((c) => c.piece);
  const rest = controls.filter((c) => !c.piece);
  return (
    <div className="flex flex-col gap-1">
      {pieces.length > 0 && <TokenTray controls={pieces} values={values} onChange={onChange} onClear={onClear} disabled={disabled} locked={locked} />}
      {rest.map((c) =>
        c.choices && c.optionLabels ? (
          // A toggle: its name stays visible above the two states, like a slider's label.
          <div key={c.variableName} className="flex flex-col gap-2">
            <span className="text-sm font-semibold leading-tight" style={{ color: bandColor(c.colorToken) }}>
              {c.label}
            </span>
            <ChoiceGrid
              control={c}
              value={values[c.variableName]}
              onChange={(v) => onChange(c.variableName, v)}
              disabled={disabled || locked.includes(c.variableName)}
            />
          </div>
        ) : c.choices ? (
          <ChoiceGrid
            key={c.variableName}
            control={c}
            value={values[c.variableName]}
            onChange={(v) => onChange(c.variableName, v)}
            disabled={disabled || locked.includes(c.variableName)}
          />
        ) : (
          <BandSlider
            key={c.variableName}
            control={c}
            value={values[c.variableName] ?? c.min}
            onChange={(v) => onChange(c.variableName, v)}
            disabled={disabled || locked.includes(c.variableName)}
            shortLabel={shortLabels}
          />
        )
      )}
    </div>
  );
}

/**
 * Multiple choice: a predicted result picked from a few boxes. Sliders are for tuning a quantity;
 * a computed answer is committed by choosing. Wrong options come from named misconceptions.
 */
export function ChoiceGrid({
  control,
  value,
  onChange,
  disabled,
  preview,
  columns,
  className,
}: {
  control: ControlDef;
  value: number | undefined;
  onChange: (v: number) => void;
  disabled?: boolean;
  /** Draws each option as a picture; its words stay as the accessible name only. */
  preview?: (opt: number, checked: boolean) => ReactNode;
  /** Options per row, overriding the default 2 (or 3 for three options). */
  columns?: number;
  /** Extra grid classes, e.g. to fill a fixed strip on a board. */
  className?: string;
}) {
  const { t } = useTranslation("learn");
  const color = bandColor(control.colorToken);
  const options = control.choices ?? [];
  const cols = columns ?? control.columns;
  const text = (opt: number) =>
    control.optionLabels?.[options.indexOf(opt)] ?? (control.choiceLabels?.[opt] ? t(control.choiceLabels[opt]!) : fmt(opt));
  const worded = (opt: number) => control.optionLabels !== undefined || control.choiceLabels?.[opt] !== undefined;
  // Four short numbers fit one row on short phones, where a second row would push Check off the screen.
  const oneRow = options.length === 4 && options.every((opt) => !worded(opt) && text(opt).length <= 4);
  // Large text in a narrow column: the longest word sets the size, so no answer is cut. Words share one size
  // and numbers another, so no answer stands out.
  const longest = (words: boolean) =>
    Math.max(1, ...options.filter((opt) => worded(opt) === words).flatMap((opt) => text(opt).split(/\s+/).map((w) => w.length)));
  const move = (dir: 1 | -1) => {
    const i = value === undefined ? -1 : options.indexOf(value);
    const next = options[(i + dir + options.length) % options.length];
    if (next !== undefined) onChange(next);
  };
  return (
    <div
      role="radiogroup"
      aria-label={control.label}
      className={`${options.length === 3 ? "grid grid-cols-3 gap-2" : "grid grid-cols-2 gap-2"}${oneRow ? " short:grid-cols-4" : ""}${className ? ` ${className}` : ""}`}
      style={cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } : undefined}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") (e.preventDefault(), move(1));
        if (e.key === "ArrowLeft" || e.key === "ArrowUp") (e.preventDefault(), move(-1));
      }}
    >
      {options.map((opt, i) => {
        const checked = opt === value;
        // Lines of code: never broken inside a statement, whatever the text size.
        const code = !preview && text(opt).includes("\n");
        return (
          <button
            key={opt}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={code ? spokenLines(text(opt)) : undefined}
            tabIndex={checked || (value === undefined && i === 0) ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(opt)}
            className={`flex items-center justify-center rounded-[6px] border-2 text-center transition-[border-color,background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-40 motion-reduce:transition-none ${
              code ? "whitespace-pre" : "@container px-1"
            } ${
              preview ? "min-h-0 p-1" : `${code || isQuantity(text(opt)) ? "font-mono text-reading" : "text-base font-semibold leading-tight"} ${control.optionLabels ? "min-h-12" : "min-h-16 short:min-h-12"}`
            }`}
            style={{
              borderColor: checked ? color : "var(--color-gb-seam)",
              backgroundColor: checked ? `color-mix(in srgb, ${color} 12%, var(--color-gb-panel))` : "var(--color-gb-panel)",
              color: "var(--color-gb-ink)",
            }}
          >
            {preview ? (
              <>
                {preview(opt, checked)}
                <span className="sr-only">{text(opt)}</span>
              </>
            ) : code ? (
              text(opt)
            ) : (
              <span style={{ fontSize: `min(1em, ${150 / longest(worded(opt))}cqi)` }}>{text(opt)}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Lines of code (an expression or option with line breaks) as one spoken phrase, with a pause between lines. */
export const spokenLines = (text: string) => text.replace(/\n/g, ", ");

/**
 * Stage 4: the formal expression with each symbol coloured like the shape it names. A line break in the
 * expression starts a new line of code: the lines share a left edge, and the block stays centred.
 */
export function Formula({ expression, mapping }: { expression: string; mapping: ColorMappingEntry[] }) {
  const { t } = useTranslation("learn");
  const parts = splitBySymbols(expression, mapping.map((m) => m.symbol));
  return (
    <figure className="flex flex-col gap-3">
      <p
        className={`font-mono text-2xl font-bold tracking-tight short:text-reading ${expression.includes("\n") ? "mx-auto w-fit whitespace-pre-line" : "text-center"}`}
        aria-label={spokenLines(expression)}
      >
        {parts.map((p, i) => {
          const entry = mapping.find((m) => m.symbol === p);
          return entry ? (
            <span key={i} style={{ color: bandColor(entry.colorToken) }}>
              {p}
            </span>
          ) : (
            <span key={i}>{p}</span>
          );
        })}
      </p>
      {/* No detached legend on screen (spatial contiguity): the board labels each shape with its symbol. */}
      <figcaption className="sr-only">
        {t("lesson.formulaLegend")}: {mapping.map((m) => `${m.symbol} — ${m.matchesVisual}`).join("; ")}
      </figcaption>
    </figure>
  );
}

/** Split an expression so mapped symbols become their own segments (longest symbols first). */
function splitBySymbols(expr: string, symbols: string[]): string[] {
  const sorted = [...symbols].sort((a, b) => b.length - a.length);
  const out: string[] = [];
  let i = 0;
  let buf = "";
  while (i < expr.length) {
    const hit = sorted.find((s) => expr.startsWith(s, i) && isBoundary(expr, i, s.length));
    if (hit) {
      if (buf) out.push(buf);
      buf = "";
      out.push(hit);
      i += hit.length;
    } else {
      buf += expr[i];
      i += 1;
    }
  }
  if (buf) out.push(buf);
  return out;
}

function isBoundary(expr: string, start: number, len: number): boolean {
  const before = expr[start - 1];
  const after = expr[start + len];
  const word = /[a-z0-9]/i;
  return !(before && word.test(before) && word.test(expr[start]!)) && !(after && word.test(after) && word.test(expr[start + len - 1]!));
}
