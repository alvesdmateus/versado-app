import { useId, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { BoardSpeechContext, type BoardSpeech } from "./board-kit";
import { optionText, SPOKEN, type Spoken, type SpokenContext } from "./spoken-boards";
import type { BoardInput, BoardProps, InteractiveDefinition } from "./types";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Everything a board's sentences need, bound to one language. `t` reads the `learn` namespace. */
export function spokenContext(
  def: InteractiveDefinition,
  { spec, target, values, verdict }: Pick<SpokenContext, "spec" | "target" | "values" | "verdict">,
  t: Translate,
  language: string
): SpokenContext {
  const number = (signDisplay: "auto" | "exceptZero") => {
    const format = new Intl.NumberFormat(language, { maximumFractionDigits: 3, useGrouping: false, signDisplay });
    // Adding 0 turns a rounded −0 into 0; U+2212 is read "minus" where a hyphen is often skipped.
    return (n: number) => format.format((Math.round(n * 1000) || 0) / 1000).replace("-", "−");
  };
  const lists = new Intl.ListFormat(language, { type: "conjunction" });
  return {
    def,
    spec,
    target,
    values,
    verdict,
    say: (key, vars) => t(`spoken.${key}`, vars),
    word: t,
    num: number("auto"),
    signed: number("exceptZero"),
    list: (parts) => lists.format(parts),
  };
}

/** The moves on offer and where each one stands: every control the learner has, locked ones included. */
export function describeControls(c: SpokenContext, input: BoardInput, t: Translate): string {
  return input.controls
    .map((control) => {
      const { variableName: name, label, choices, min, max } = control;
      const value = c.values[name];
      const text = (v: number) => optionText(control, v, t, c.num);
      if (input.locked?.includes(name)) return c.say("locked", { label, value: text(value ?? min) });
      if (!choices) return c.say("slider", { label, value: text(value ?? min), min: text(min), max: text(max) });
      // A piece the task has used already is not in the tray (see `tokens.tsx`).
      const used = control.piece ? (input.locked ?? []).map((other) => c.values[other]) : [];
      const options = choices.filter((v) => !used.includes(v)).map(text).join("; ");
      return value === undefined
        ? c.say("choose", { label, options })
        : c.say("picked", { label, value: text(value), options });
    })
    .join(" ");
}

/**
 * Puts a board's spoken task around its picture. At the prediction gate it adds two live lines for
 * screen readers (the task's facts, then the signed gap after a miss) and names the picture after the
 * available moves and their current values. Lesson, practice and review all draw `def.Board`, so wrapping
 * the definition covers the three of them.
 */
export function withSpeech(def: InteractiveDefinition, spoken: Spoken | undefined): InteractiveDefinition {
  if (!spoken) return def;
  const Picture = def.Board;

  function SpokenBoard(props: BoardProps) {
    const { spec, stage, target, values, verdict, input } = props;
    const { t, i18n } = useTranslation("learn");
    const id = useId();
    const gate = stage === 3;
    const c = spokenContext(def, { spec, target, values, verdict }, t as Translate, i18n.language || "en");
    const label = gate && input ? [spoken!.now?.(c), describeControls(c, input, t as Translate)].filter(Boolean).join(" ") : undefined;
    const speech = useMemo<BoardSpeech>(
      () => ({ label, describedBy: gate ? id : undefined, operable: !!input }),
      [label, gate, id, !!input] // eslint-disable-line react-hooks/exhaustive-deps
    );
    return (
      <BoardSpeechContext.Provider value={speech}>
        {/* Kept mounted and empty before the gate: a live region only announces text added to it.
            The "status" role is left to the page, which has its own line to say (tries left, next check). */}
        <p id={id} aria-live="polite" aria-atomic="true" className="sr-only">
          {gate ? spoken!.problem(c) : ""}
        </p>
        <Picture {...props} />
        <p aria-live="polite" aria-atomic="true" className="sr-only">
          {gate && verdict && !verdict.correct ? spoken!.gap(c) : ""}
        </p>
      </BoardSpeechContext.Provider>
    );
  }

  return { ...def, Board: SpokenBoard };
}

/** Wraps every board that has a spoken task. */
export function withAllSpeech(boards: Record<string, InteractiveDefinition>): Record<string, InteractiveDefinition> {
  return Object.fromEntries(Object.entries(boards).map(([slug, def]) => [slug, withSpeech(def, SPOKEN[slug])]));
}
