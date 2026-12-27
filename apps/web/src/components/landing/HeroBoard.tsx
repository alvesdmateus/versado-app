import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ControlStack, useDemo } from "@/components/learning/controls";
import { usePrefersReducedMotion } from "@/lib/motion";
import { getInteractive, type Values } from "@/components/learning/interactives";
import { SAMPLE_LESSON } from "@/lib/sample-lesson";

const OPENING_SECONDS = 2.8;
/** The size the board's opening is drawn at, so the first slide starts from the square already on screen. */
const START: Values = { a: 5, b: 3 };

const { interactive, spec } = SAMPLE_LESSON;
const { Board } = getInteractive(interactive)!;
const controls = spec.stage2Exploration.controls.map(({ variableName, label, min, max, step, colorToken }) => ({
  variableName,
  label,
  min,
  max,
  step,
  colorToken,
}));

/**
 * The sample lesson's own board, live: it comes apart once on arrival, then the visitor slides its sides.
 * Its pegs run on to the edge of the screen (`.gb-plane` in index.css).
 */
export function HeroBoard() {
  const { t } = useTranslation("landing");
  const reducedMotion = usePrefersReducedMotion();
  const [values, setValues] = useState(START);
  const [changed, setChanged] = useState<{ name: string; tick: number } | null>(null);
  const opening = useDemo(!reducedMotion && changed === null, OPENING_SECONDS, "landing");
  const opened = reducedMotion || changed !== null || opening.t >= 1;

  const onChange = (name: string, value: number) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setChanged((prev) => ({ name, tick: (prev?.tick ?? 0) + 1 }));
  };

  return (
    <div className="gb-plane">
      <div className="gb-plane-board">
        <div className="gb-plane-fit">
          <Board
            spec={spec}
            stage={opened ? 2 : 1}
            values={values}
            target={START}
            verdict={null}
            anchorT={opening.t}
            changed={changed}
          />
        </div>
      </div>
      <div className="border-t border-gb-seam bg-gb-ground px-5 pb-2 pt-3 max-lg:short:pb-1 max-lg:short:pt-2 lg:pb-5 lg:pt-4">
        <div className="mx-auto max-w-[34rem]">
          {/* Both lines hold the space, so the first slide never pushes the sliders from under the finger. */}
          <div className="grid pb-1 text-pretty text-base font-bold *:col-start-1 *:row-start-1">
            <p aria-hidden className="invisible">
              {t("hero.moved")}
            </p>
            <p aria-live="polite" className="self-end">
              {t(changed ? "hero.moved" : "hero.prompt")}
            </p>
          </div>
          <ControlStack controls={controls} values={values} onChange={onChange} />
        </div>
      </div>
    </div>
  );
}
