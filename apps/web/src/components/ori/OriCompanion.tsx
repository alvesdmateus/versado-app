import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Ori } from "@/components/onboarding/Ori";
import { canAsk, isVisible, moodOf, type OriState } from "./machine";
import "./companion.css";

/** The one Ori on screen, drawn into the perch he stands on. */
export function OriCompanion({ state, onAsk }: { state: OriState; onAsk: () => void }) {
  const { t } = useTranslation("learn");
  const { perch, gesture, mode } = state;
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
        data-waiting={mode === "hints" || undefined}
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
