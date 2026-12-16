import { useTranslation } from "react-i18next";
import type { DeckStudyStats } from "@/lib/study-api";
import type { StudyMode } from "./RatingButtons";
import { StudyMessage } from "./StudyMessage";

interface NothingToStudyProps {
  mode: StudyMode;
  deck: DeckStudyStats;
  onStudy: (mode: StudyMode) => void;
  onBackToDeck: () => void;
}

/** The queue is empty. Says why, when the next card comes back, and what the learner can do now. */
export function NothingToStudy({ mode, deck, onStudy, onBackToDeck }: NothingToStudyProps) {
  const { t } = useTranslation("study");
  const back = { label: t("complete.backToDeck"), onClick: onBackToDeck };

  if (deck.total === 0) {
    return (
      <StudyMessage heading={t("empty.noCardsHeading")} actions={[back]}>
        <p>{t("empty.noCardsMessage")}</p>
      </StudyMessage>
    );
  }

  if (mode === "practice") {
    return (
      <StudyMessage
        heading={t("empty.allDueHeading")}
        actions={[{ label: t("empty.studyDue"), onClick: () => onStudy("due") }, back]}
      >
        <p>{t("empty.allDueMessage")}</p>
      </StudyMessage>
    );
  }

  return (
    <StudyMessage
      heading={t("empty.heading")}
      actions={[back, { label: t("empty.practice"), onClick: () => onStudy("practice") }]}
    >
      <p>{t("empty.message")}</p>
      <NextDue at={deck.nextDueAt} />
      <p className="text-sm">{t("empty.practiceNote")}</p>
    </StudyMessage>
  );
}

export function NextDue({ at }: { at: string | null }) {
  const { t, i18n } = useTranslation("study");
  if (!at) return null;
  const date = new Date(at).toLocaleString(i18n.language, {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
  });
  return <p className="font-semibold tabular-nums text-gb-ink">{t("empty.nextDue", { date })}</p>;
}
