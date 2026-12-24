import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Ori } from "@/components/onboarding/Ori";
import { canAsk, isVisible, moodOf, type OriState } from "./machine";
import { hush, speak } from "./voice";
import "./companion.css";

export { speak };

/** The one Ori on screen, drawn into the perch he stands on. */
export function OriCompanion({ state, onAsk }: { state: OriState; onAsk: () => void }) {
  const { t } = useTranslation("learn");
  const { perch, gesture } = state;

  // His sound lasts no longer than his gesture: leaving, thinking, muting or hiding him ends both.
  useEffect(() => {
    if (!gesture) return;
    if (gesture.kind !== "verdict") speak(gesture.mood);
    return hush;
  }, [gesture]);
  // In the guide the page speaks for him; leaving it ends the sound. Between two pegs he stands nowhere for a
  // moment, so it ends only when no new perch has come by the time this turn is over.
  const guiding = !!perch?.pose;
  const left = useRef(false);
  useEffect(() => {
    if (!guiding) return;
    left.current = false;
    return () => {
      left.current = true;
      queueMicrotask(() => left.current && hush());
    };
  }, [guiding]);

  if (!perch || !isVisible(state)) return null;
  const figure = <Ori mood={moodOf(state)} />;
  // In the guide he is the piece the learner moves; the board and the text say where he is.
  if (perch.pose) return createPortal(figure, perch.slot);

  const answering = gesture?.kind === "answer";
  return createPortal(
    <>
      <button
        type="button"
        className="ori-companion"
        aria-label={t("ori.ask")}
        aria-expanded={answering}
        disabled={!canAsk(state)}
        onClick={onAsk}
      >
        {figure}
      </button>
      {/* Always present: screen readers announce text added to a live region, not a new region. */}
      <div role="status">{answering && <p className="ori-says">{perch.answer}</p>}</div>
    </>,
    perch.slot
  );
}
