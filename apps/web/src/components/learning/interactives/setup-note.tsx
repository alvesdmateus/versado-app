import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { fmt } from "../bands";
import type { BoardInput } from "./types";

/**
 * A setup slider catches the asked-for value this close to it (a share of its range, five to ten pixels
 * of track), because no finger lands on one exact step.
 */
const CATCH = 0.05;

/** The input's `onChange`, with control `name` caught by `goal` whenever it comes close. */
export function catching({ controls, onChange }: BoardInput, name: string, goal: number): BoardInput["onChange"] {
  const setup = controls.find((c) => c.variableName === name);
  const reach = setup ? CATCH * (setup.max - setup.min) + 1e-8 : 0;
  return (changed, v) => onChange(changed, changed === name && Math.abs(v - goal) <= reach ? goal : v);
}

/**
 * Holds the place of answers that wait for another control: what to set first, at the height of one row
 * of choices, so nothing moves when they arrive. Without a `value` it asks for any move, for a setting
 * that is itself a prediction.
 */
export function SetupNote({ label, value }: { label: string; value?: number }) {
  const { t } = useTranslation("learn");
  return (
    <p
      data-setup-note
      className="flex min-h-16 items-center justify-center rounded-[6px] border-2 border-dashed border-gb-seam px-3 text-center text-base font-semibold leading-tight text-gb-mute short:min-h-12"
    >
      {value === undefined ? t("lesson.moveFirst", { label }) : t("lesson.setFirst", { label, value: fmt(value) })}
    </p>
  );
}

/**
 * Sliders and answers a board lays out under its own drawing. `useBoardFit` may narrow the drawing on a
 * short phone; these keep the scene's width, so a slider still has a track to drag along.
 */
export function OwnControls({ children }: { children: ReactNode }) {
  return (
    <div data-own-controls className="relative left-1/2 mt-4 flex w-[var(--scene-width,100%)] -translate-x-1/2 flex-col gap-1 short:mt-2">
      {children}
    </div>
  );
}
