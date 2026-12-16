import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ReviewRating } from "@versado/algorithms";
import type { DeckSchedule } from "@/lib/study-api";
import { studyTarget } from "@/lib/study-target";
import { syncAwareApi } from "@/lib/sync-aware-api";
import { NextDue } from "./NothingToStudy";
import { RATING_CHOICES, type StudyMode } from "./RatingButtons";
import { WaitingToSync } from "./SaveStatus";
import { StudyButton } from "./StudyMessage";

export interface SessionAnswer {
  rating: ReviewRating;
  responseTimeMs: number;
}

interface SessionSummaryProps {
  deckId: string;
  mode: StudyMode;
  answers: SessionAnswer[];
  onStudy: (mode: StudyMode) => void;
  onNavigate: (path: string) => void;
  /** Shown last, below everything the learner may want to do next. */
  offer?: ReactNode;
}

export function SessionSummary({ deckId, mode, answers, onStudy, onNavigate, offer }: SessionSummaryProps) {
  const { t } = useTranslation("study");
  const [deck, setDeck] = useState<DeckSchedule | null>(null);
  /** Another deck with cards due, offered once this one has none left. */
  const [next, setNext] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    // Set together, so the buttons settle once
    void Promise.allSettled([
      syncAwareApi.getDeckSchedule(deckId),
      mode === "due" ? syncAwareApi.getStats() : Promise.reject(),
    ]).then(([schedule, stats]) => {
      if (schedule.status === "rejected") return;
      setDeck(schedule.value);
      if (stats.status === "rejected" || schedule.value.dueToday > 0) return;
      const target = studyTarget(stats.value.decks.filter((d) => d.id !== deckId));
      if (target?.dueCount) setNext(target);
    });
  }, [deckId, mode]);

  const count = answers.length;
  const known = answers.filter((a) => a.rating >= 3).length;
  const accuracy = count > 0 ? Math.round((known / count) * 100) : 0;
  const avgSeconds =
    count > 0 ? Math.round(answers.reduce((sum, a) => sum + a.responseTimeMs, 0) / count / 1000) : 0;
  const moreDue = deck?.dueToday ?? 0;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-gb-ground px-5 py-8 text-gb-ink">
      <div className="w-full max-w-sm">
        <h1 className="text-[28px] font-extrabold leading-[1.08] tracking-tight text-balance">
          {mode === "practice" ? t("complete.practiceHeading") : t("complete.heading")}
        </h1>
        <p className="mt-2 text-base text-gb-mute">
          {mode === "practice" ? t("complete.practiced", { count }) : t("complete.reviewed", { count })}
        </p>

        <div className="mt-2">
          <WaitingToSync />
        </div>

        <dl className="mt-6 grid grid-cols-2 border-y border-gb-seam py-4 tabular-nums">
          <div>
            <dt className="text-sm text-gb-mute">{t("complete.accuracy")}</dt>
            <dd className="text-[22px] font-bold">{accuracy}%</dd>
          </div>
          <div>
            <dt className="text-sm text-gb-mute">{t("complete.avgTime")}</dt>
            <dd className="text-[22px] font-bold">{avgSeconds}s</dd>
          </div>
        </dl>

        <h2 className="mt-4 text-sm font-semibold">{t("complete.ratingBreakdown")}</h2>
        <ul className="mt-2 flex flex-col gap-2">
          {RATING_CHOICES[mode].map(({ rating, labelKey }) => {
            const given = answers.filter((a) => a.rating === rating).length;
            return (
              <li key={rating} className="flex items-center gap-3 text-sm">
                <span className="w-20 shrink-0">{t(`ratings.${labelKey}`)}</span>
                <span className="h-1 flex-1 overflow-hidden rounded-full bg-gb-seam" aria-hidden="true">
                  <span
                    className="block h-full rounded-full bg-gb-ink"
                    style={{ width: `${count > 0 ? (given / count) * 100 : 0}%` }}
                  />
                </span>
                <span className="w-6 text-right tabular-nums text-gb-mute">{given}</span>
              </li>
            );
          })}
        </ul>

        {deck && moreDue === 0 && (
          <div className="mt-6 text-base">
            <NextDue at={deck.nextDueAt} />
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2">
          {moreDue > 0 && (
            <StudyButton primary onClick={() => onStudy("due")}>
              {t("complete.continueDue", { count: moreDue })}
            </StudyButton>
          )}
          {next && (
            <StudyButton primary onClick={() => onNavigate(`/study/${next.id}`)}>
              {t("complete.nextDeck", { name: next.name })}
            </StudyButton>
          )}
          <StudyButton primary={moreDue === 0 && !next} onClick={() => onNavigate(`/decks/${deckId}`)}>
            {t("complete.backToDeck")}
          </StudyButton>
          {moreDue === 0 && !next && (
            <StudyButton onClick={() => onStudy("practice")}>
              {mode === "practice" ? t("complete.practiceAgain") : t("empty.practice")}
            </StudyButton>
          )}
          <div className="mt-1 flex justify-center gap-6">
            <TextLink onClick={() => onNavigate("/history")}>{t("complete.viewHistory")}</TextLink>
            <TextLink onClick={() => onNavigate("/flashcards")}>{t("complete.backHome")}</TextLink>
          </div>
        </div>
        {offer}
      </div>
    </main>
  );
}

function TextLink({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-11 text-sm text-gb-mute underline-offset-4 hover:text-gb-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-band-blue"
    >
      {children}
    </button>
  );
}
