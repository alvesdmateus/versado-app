import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Button, Card, ProgressBar } from "@versado/ui";
import { formatDueDate } from "@/lib/due-date";
import type { DeckSchedule } from "@/lib/study-api";

interface DeckStudyPanelProps {
  deckId: string;
  total: number;
  mastered: number;
  /** Null when it could not be read: the button then names no number. */
  schedule: DeckSchedule | null;
}

/** How much of the deck is known, and the one button that changes it. */
export function DeckStudyPanel({ deckId, total, mastered, schedule }: DeckStudyPanelProps) {
  const { t, i18n } = useTranslation("flashcards");
  const navigate = useNavigate();
  const known = Math.min(mastered, total);
  const nothingDue = schedule?.dueToday === 0;

  return (
    // The ink border marks a next step, so the panel loses it when there is none
    <Card current={!nothingDue} className="mt-5 p-4">
      <p className="text-sm font-semibold text-gb-mute">{t("masteredOf", { mastered: known, total })}</p>
      <ProgressBar className="mt-2" value={known} max={total} />
      {nothingDue ? (
        <>
          {schedule.nextDueAt && (
            <p className="mt-4 text-base font-bold">
              {t("deck.nextCard", { when: formatDueDate(schedule.nextDueAt, i18n.language) })}
            </p>
          )}
          <Button
            variant="secondary"
            size="lg"
            fullWidth
            className="mt-4"
            onClick={() => navigate(`/study/${deckId}?mode=practice`)}
          >
            {t("deck.practice")}
          </Button>
          <p className="mt-2 text-center text-sm text-gb-mute">{t("deck.practiceNote")}</p>
        </>
      ) : (
        <Button size="lg" fullWidth className="mt-4" onClick={() => navigate(`/study/${deckId}`)}>
          {schedule ? t("study", { count: schedule.dueToday }) : t("studyNow")}
        </Button>
      )}
    </Card>
  );
}
