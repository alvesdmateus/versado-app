import { useState, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useParams, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { MASTERED_INTERVAL_DAYS, type ReviewRating } from "@versado/algorithms";
import { usePrefersReducedMotion } from "@/components/learning/controls";
import type { DeckSchedule, DueCard } from "@/lib/study-api";
import { isUnreachable, syncAwareApi } from "@/lib/sync-aware-api";
import { profileApi } from "@/lib/profile-api";
import { ApiError } from "@/lib/api-client";
import { getCardTheme, type CardTheme } from "@/lib/card-themes";
import { haptic, playSound, setHapticEnabled, setSoundEnabled } from "@/lib/feedback";
import { UpgradeBanner } from "@/components/profile/UpgradeBanner";
import { GoFluentModal } from "@/components/shared/GoFluentModal";
import { StudyOnboardOverlay, useStudyOnboard } from "@/components/shared/StudyOnboardOverlay";
import { NothingToStudy } from "@/components/study/NothingToStudy";
import { RATING_CHOICES, RatingButtons, type StudyMode } from "@/components/study/RatingButtons";
import { UnsavedRating, WaitingToSync } from "@/components/study/SaveStatus";
import { SessionSummary, type SessionAnswer } from "@/components/study/SessionSummary";
import { StudyCard, type SwipeDirection } from "@/components/study/StudyCard";
import { StudyButton, StudyMessage } from "@/components/study/StudyMessage";
import { useAuth } from "@/hooks/useAuth";
import { useLeave } from "@/hooks/useLeave";
import { useTapGuard } from "@/hooks/useTapGuard";

/** The longest answer time the API accepts; a card left open longer still gets its rating saved. */
const MAX_RESPONSE_MS = 300_000;

const CONTROLS = "button, a[href], input, select, textarea, summary, [role=button], [contenteditable=true]";

/** A swiped card leaves the screen in this time (index.css). */
const SWIPE_EXIT_MS = 300;

type SessionState = "loading" | "studying" | "complete" | "empty" | "offline" | "error";

interface Rating {
  rating: ReviewRating;
  master: boolean;
}

/** `/study/:deckId` studies the cards due now; `?mode=practice` rehearses the ones that are not. */
export function StudySessionPage() {
  const { deckId = "" } = useParams<{ deckId: string }>();
  const [params, setParams] = useSearchParams();
  const [round, setRound] = useState(0);
  const mode: StudyMode = params.get("mode") === "practice" ? "practice" : "due";

  function study(next: StudyMode) {
    setParams(next === "practice" ? { mode: "practice" } : {}, { replace: true });
    setRound((n) => n + 1);
  }

  return <StudySession key={`${deckId}:${mode}:${round}`} deckId={deckId} mode={mode} onStudy={study} />;
}

interface StudySessionProps {
  deckId: string;
  mode: StudyMode;
  onStudy: (mode: StudyMode) => void;
}

function StudySession({ deckId, mode, onStudy }: StudySessionProps) {
  const leave = useLeave();
  const { t } = useTranslation("study");
  const { user } = useAuth();
  const reducedMotion = usePrefersReducedMotion();
  const { seen: onboardSeen, markSeen: markOnboardSeen } = useStudyOnboard();
  const [showOnboard, setShowOnboard] = useState(false);

  const [sessionState, setSessionState] = useState<SessionState>("loading");
  const [dueCards, setDueCards] = useState<DueCard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [aimed, setAimed] = useState<ReviewRating | null>(null);
  // Named here, so ratings given offline still belong to one session
  const [sessionId] = useState(() => crypto.randomUUID());
  /** One id per card shown: sending its rating again cannot count twice. */
  const reviewIdRef = useRef<string>(crypto.randomUUID());
  const [unsaved, setUnsaved] = useState<(Rating & { offline: boolean }) | null>(null);
  const [ratedElsewhere, setRatedElsewhere] = useState(false);
  const [answers, setAnswers] = useState<SessionAnswer[]>([]);
  const [emptyDeck, setEmptyDeck] = useState<DeckSchedule | null>(null);
  const [isLimitReached, setIsLimitReached] = useState(false);
  const [showOffer, setShowOffer] = useState(false);
  const [cardTheme, setCardTheme] = useState<CardTheme>(getCardTheme());
  /** One rating at a time: taps, keys, and swipes during a pending save are ignored. */
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const cardStartTimeRef = useRef(Date.now());

  // The ratings, the next card's "Show answer" and the summary's buttons share one place on the screen
  const tap = useTapGuard(`${sessionState}:${currentIndex}:${revealed}`);

  const currentCard = dueCards[currentIndex] ?? null;
  const total = dueCards.length;
  const current = currentIndex + 1;

  useEffect(() => {
    profileApi.getPreferences().then((prefs) => {
      setCardTheme(getCardTheme(prefs.cardTheme));
      setHapticEnabled(prefs.hapticFeedback ?? true);
      setSoundEnabled(prefs.soundFeedback ?? true);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    async function loadCards() {
      try {
        const cards = await syncAwareApi.getStudyCards(deckId, mode);

        if (cards.length === 0) {
          setEmptyDeck(await syncAwareApi.getDeckSchedule(deckId));
          setSessionState("empty");
          return;
        }

        setDueCards(cards);
        void syncAwareApi.startSession(deckId, sessionId);
        cardStartTimeRef.current = Date.now();
        if (!onboardSeen) {
          setShowOnboard(true);
        }
        setSessionState("studying");
      } catch (err) {
        setSessionState(isUnreachable(err) ? "offline" : "error");
      }
    }

    loadCards();
  }, [deckId, mode, sessionId]);

  const handleFlip = useCallback(() => {
    if (submittingRef.current) return;
    setRevealed(!revealed);
    haptic("light");
    playSound("flip");
  }, [revealed]);

  const rate = useCallback(
    async (rating: ReviewRating, { master = false, swiped }: { master?: boolean; swiped?: SwipeDirection } = {}) => {
      if (submittingRef.current || !currentCard) return;
      submittingRef.current = true;
      setSubmitting(true);
      try {
        // One cue per answer, however it was given
        haptic(rating === 4 ? "success" : "medium");
        playSound(master ? "swipeUp" : swiped === "left" ? "swipeLeft" : swiped === "right" ? "swipeRight" : "rate");
        const cardIsGone =
          swiped && !reducedMotion ? new Promise((done) => setTimeout(done, SWIPE_EXIT_MS)) : undefined;

        const responseTimeMs = Math.min(Date.now() - cardStartTimeRef.current, MAX_RESPONSE_MS);
        setUnsaved(null);
        setRatedElsewhere(false);

        try {
          await syncAwareApi.submitReview(currentCard, {
            progressId: currentCard.progress.id,
            version: currentCard.progress.version,
            reviewId: reviewIdRef.current,
            sessionId,
            rating,
            responseTimeMs,
            forceMaster: master,
            practice: mode === "practice",
          });
          setAnswers((prev) => [...prev, { rating, responseTimeMs }]);
        } catch (err) {
          const code = err instanceof ApiError ? err.code : undefined;
          if (code === "REVIEW_LIMIT_REACHED") {
            setIsLimitReached(true);
            return;
          }
          if (code !== "REVIEW_CONFLICT") {
            setUnsaved({ rating, master, offline: isUnreachable(err) });
            return;
          }
          setRatedElsewhere(true);
        }
        await cardIsGone;
        reviewIdRef.current = crypto.randomUUID();

        const nextIndex = currentIndex + 1;
        if (nextIndex >= dueCards.length) {
          void syncAwareApi.endSession(sessionId);
          setSessionState("complete");
        } else {
          setRevealed(false);
          setCurrentIndex(nextIndex);
          cardStartTimeRef.current = Date.now();
        }
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [currentIndex, dueCards.length, currentCard, sessionId, mode, reducedMotion]
  );

  const handleClose = useCallback(() => {
    void syncAwareApi.endSession(sessionId);
    leave("/flashcards");
  }, [leave, sessionId]);

  // Space or Enter turns the card, 1 to 4 press the rating buttons, M marks the card as mastered
  const dialogOpen = showOnboard || isLimitReached;
  useEffect(() => {
    if (sessionState !== "studying" || dialogOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === " " || e.key === "Enter") {
        // A focused control keeps its own keys
        if (e.target instanceof Element && e.target.closest(CONTROLS)) return;
        e.preventDefault();
        handleFlip();
      } else if (revealed) {
        const choice = RATING_CHOICES[mode][Number(e.key) - 1];
        if (choice) void rate(choice.rating);
        else if (mode === "due" && e.key.toLowerCase() === "m") void rate(4, { master: true });
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sessionState, dialogOpen, revealed, handleFlip, rate, mode]);

  // The connection is back: save the waiting rating, or load the cards, without being asked.
  // A layout effect listens from the moment the message shows, so no reconnect is missed
  useLayoutEffect(() => {
    function handleOnline() {
      if (sessionState === "offline") onStudy(mode);
      else if (unsaved) void rate(unsaved.rating, { master: unsaved.master });
    }
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [sessionState, unsaved, rate, onStudy, mode]);

  // Celebrate session completion. Every 3rd one, the summary ends with the Fluent offer.
  useEffect(() => {
    if (sessionState === "complete") {
      haptic("success");
      playSound("complete");

      if (user?.tier === "free") {
        const key = "versado:study-session-count";
        const count = Number(localStorage.getItem(key) || "0") + 1;
        localStorage.setItem(key, String(count));
        setShowOffer(count % 3 === 0);
      }
    }
  }, [sessionState, user?.tier]);

  // Loading
  if (sessionState === "loading") {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-gb-ground">
        <p role="status" className="text-base text-gb-mute">
          {t("loading")}
        </p>
      </main>
    );
  }

  const backToDeck = () => leave(`/decks/${deckId}`);

  if (sessionState === "offline" || sessionState === "error") {
    return (
      <StudyMessage
        heading={t(`saving.${sessionState}Heading`)}
        actions={[
          { label: t("saving.tryAgain"), onClick: () => onStudy(mode) },
          { label: t("complete.backToDeck"), onClick: backToDeck },
        ]}
      >
        <p>{t(`saving.${sessionState}Message`)}</p>
      </StudyMessage>
    );
  }

  if (sessionState === "empty" && emptyDeck) {
    return <NothingToStudy mode={mode} deck={emptyDeck} onStudy={onStudy} onBackToDeck={backToDeck} />;
  }

  if (sessionState === "complete") {
    return (
      <SessionSummary
        deckId={deckId}
        mode={mode}
        answers={answers}
        onStudy={(next) => tap(() => onStudy(next))()}
        onNavigate={(path) => tap(() => leave(path))()}
        offer={showOffer && <UpgradeBanner className="mt-6" />}
      />
    );
  }

  if (!currentCard) return null;

  // It covers the whole screen, so nothing behind it stays reachable
  if (showOnboard) {
    return (
      <StudyOnboardOverlay
        onComplete={() => {
          markOnboardSeen();
          setShowOnboard(false);
        }}
      />
    );
  }

  const { interval, status } = currentCard.progress;

  return (
    <main className="flex min-h-dvh flex-col bg-gb-ground text-gb-ink low:grid low:grid-cols-2 low:grid-rows-[auto_1fr] low:pl-[env(safe-area-inset-left)] low:pr-[env(safe-area-inset-right)]">
      <header className="px-5 pt-3 low:col-span-2 low:pt-1">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={handleClose}
            aria-label={t("session.closeSession")}
            className="-ml-3 flex h-11 w-11 items-center justify-center rounded-[5px] text-gb-mute transition-colors hover:text-gb-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-band-blue"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="text-sm font-semibold tabular-nums">
            {current} / {total}
          </span>
          <span className="-mr-3 w-11" />
        </div>
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-gb-seam" aria-hidden="true">
          <div
            className="h-full rounded-full bg-gb-ink transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${(current / total) * 100}%` }}
          />
        </div>
        {mode === "practice" && (
          <p className="mt-3 text-center text-sm text-gb-mute">{t("session.practiceNote")}</p>
        )}
        <div className="mt-2 text-center">
          <WaitingToSync />
          {ratedElsewhere && (
            <p role="status" className="text-sm text-gb-mute">
              {t("saving.elsewhere")}
            </p>
          )}
        </div>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center overflow-hidden px-5 py-4 low:py-2 low:pr-2">
        <StudyCard
          key={currentCard.progress.id}
          card={currentCard}
          mode={mode}
          theme={cardTheme}
          revealed={revealed}
          takeFocus={!dialogOpen}
          onFlip={handleFlip}
          onSwipe={(swiped, { rating, master }) => rate(rating, { master, swiped })}
          onAim={setAimed}
        />
        {/* Hidden while the learner rates: their own judgment comes first */}
        <p className={`mt-3 text-[13px] tabular-nums text-gb-mute ${revealed ? "invisible" : ""}`}>
          {t(`status.${status === "relearning" ? "learning" : status}`)}
          {" · "}
          {t("card.masteryProgress", { percent: Math.min(100, Math.round((interval / MASTERED_INTERVAL_DAYS) * 100)) })}
        </p>
      </div>

      <footer className="flex min-h-36 flex-col items-center justify-end gap-3 px-5 low:min-h-0 low:justify-center low:pl-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {revealed ? (
          <>
            {unsaved && (
              <UnsavedRating
                offline={unsaved.offline}
                busy={submitting}
                onRetry={() => void rate(unsaved.rating, { master: unsaved.master })}
              />
            )}
            <p id="rating-question" className="text-sm font-semibold">
              {mode === "practice" ? t("card.howWellPractice") : t("card.howWell")}
            </p>
            <RatingButtons
              mode={mode}
              card={currentCard.progress}
              busy={submitting}
              marked={aimed ?? unsaved?.rating ?? null}
              onRate={(rating) => tap(() => void rate(rating))()}
            />
          </>
        ) : (
          <div className="w-full max-w-md">
            <StudyButton primary onClick={tap(handleFlip)}>
              {t("card.showAnswer")}
            </StudyButton>
          </div>
        )}
      </footer>

      <GoFluentModal
        isOpen={isLimitReached}
        onClose={() => {
          setIsLimitReached(false);
          void syncAwareApi.endSession(sessionId);
          leave("/flashcards");
        }}
        limit="review"
      />
    </main>
  );
}
