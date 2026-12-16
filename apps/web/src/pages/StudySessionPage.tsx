import { useState, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { X, ChevronUp, MoreVertical } from "lucide-react";
import type { ReviewRating } from "@versado/algorithms";
import type { DeckSchedule, DueCard } from "@/lib/study-api";
import { isUnreachable, syncAwareApi } from "@/lib/sync-aware-api";
import { profileApi } from "@/lib/profile-api";
import { ApiError } from "@/lib/api-client";
import { getCardTheme, type CardTheme } from "@/lib/card-themes";
import { haptic, playSound, setHapticEnabled, setSoundEnabled } from "@/lib/feedback";
import { GoFluentModal } from "@/components/shared/GoFluentModal";
import { StudyOnboardOverlay, useStudyOnboard } from "@/components/shared/StudyOnboardOverlay";
import { CardLabelBadges } from "@/components/shared/CardLabelBadges";
import { NothingToStudy } from "@/components/study/NothingToStudy";
import { RATING_CHOICES, RatingButtons, type StudyMode } from "@/components/study/RatingButtons";
import { UnsavedRating, WaitingToSync } from "@/components/study/SaveStatus";
import { SessionSummary, type SessionAnswer } from "@/components/study/SessionSummary";
import { StudyMessage } from "@/components/study/StudyMessage";
import { useAuth } from "@/hooks/useAuth";

/** The longest answer time the API accepts; a card left open longer still gets its rating saved. */
const MAX_RESPONSE_MS = 300_000;

/** Swipes are shortcuts for two of the buttons. */
const SWIPE_RATING: Record<StudyMode, Record<"left" | "right", ReviewRating>> = {
  due: { left: 2, right: 4 },
  practice: { left: 1, right: 3 },
};

function GraduationCapIcon() {
  return (
    <svg className="h-10 w-10 text-primary-300" viewBox="0 0 24 24" fill="currentColor">
      <path d="M11.7 2.805a.75.75 0 0 1 .6 0A60.65 60.65 0 0 1 22.83 8.72a.75.75 0 0 1-.231 1.337 49.949 49.949 0 0 0-9.902 3.912l-.003.002-.34.18a.75.75 0 0 1-.707 0A50.88 50.88 0 0 0 7.5 12.174v-.224c0-.131.067-.248.172-.311a.75.75 0 0 0-.114-1.332A60.653 60.653 0 0 1 1.401 10.06a.75.75 0 0 1-.23-1.337A60.664 60.664 0 0 1 11.7 2.805Z" />
      <path d="M13.06 15.473a48.45 48.45 0 0 1 7.666-3.282c.134 1.414.22 2.843.255 4.285a.75.75 0 0 1-.46.71 47.878 47.878 0 0 0-8.105 4.342.75.75 0 0 1-.832 0 47.877 47.877 0 0 0-8.104-4.342.75.75 0 0 1-.461-.71c.035-1.442.121-2.87.255-4.286A48.4 48.4 0 0 1 10.94 15.473a.75.75 0 0 0 .114.032l1.006.337a.75.75 0 0 0 .476 0l1.006-.337a.756.756 0 0 0 .114-.032Z" />
      <path d="M4.75 12.025V16.5a.75.75 0 0 0 .75.75h.5a.75.75 0 0 0 .75-.75v-3.698a49.3 49.3 0 0 0-2 -.777Z" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg className="h-10 w-10 text-neutral-300" viewBox="0 0 24 24" fill="currentColor">
      <path fillRule="evenodd" d="M12.516 2.17a.75.75 0 0 0-1.032 0 11.209 11.209 0 0 1-7.877 3.08.75.75 0 0 0-.722.515A12.74 12.74 0 0 0 2.25 9.75c0 5.942 4.064 10.933 9.563 12.348a.749.749 0 0 0 .374 0c5.499-1.415 9.563-6.406 9.563-12.348 0-1.39-.223-2.73-.635-3.985a.75.75 0 0 0-.722-.516l-.143.001c-2.996 0-5.717-1.17-7.734-3.08Zm3.094 8.016a.75.75 0 1 0-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.14-.094l3.75-5.25Z" clipRule="evenodd" />
    </svg>
  );
}

type SessionState = "loading" | "studying" | "reviewing" | "complete" | "empty" | "offline" | "error";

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
  const navigate = useNavigate();
  const { t } = useTranslation("study");
  const { user } = useAuth();
  const { seen: onboardSeen, markSeen: markOnboardSeen } = useStudyOnboard();
  const [showOnboard, setShowOnboard] = useState(false);

  const [sessionState, setSessionState] = useState<SessionState>("loading");
  const [dueCards, setDueCards] = useState<DueCard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  // Named here, so ratings given offline still belong to one session
  const [sessionId] = useState(() => crypto.randomUUID());
  /** One id per card shown: sending its rating again cannot count twice. */
  const reviewIdRef = useRef<string>(crypto.randomUUID());
  const [unsaved, setUnsaved] = useState<(Rating & { offline: boolean }) | null>(null);
  const [ratedElsewhere, setRatedElsewhere] = useState(false);
  const [answers, setAnswers] = useState<SessionAnswer[]>([]);
  const [emptyDeck, setEmptyDeck] = useState<DeckSchedule | null>(null);
  const [isLimitReached, setIsLimitReached] = useState(false);
  const [isGoFluentOpen, setIsGoFluentOpen] = useState(false);
  const [cardTheme, setCardTheme] = useState<CardTheme>(getCardTheme());
  const isResettingRef = useRef(false);
  /** One rating at a time: taps, keys, and swipes during a pending save are ignored. */
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const cardStartTimeRef = useRef(Date.now());

  // Swipe gesture state (X = left/right, Y = up for master)
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [swipeOffsetY, setSwipeOffsetY] = useState(0);
  const [swipeExit, setSwipeExit] = useState<"left" | "right" | "up" | null>(null);
  const swipeStartX = useRef(0);
  const swipeStartY = useRef(0);
  const swipeStartTime = useRef(0);
  const isDragging = useRef(false);
  const swipeAxis = useRef<"x" | "y" | null>(null);
  const [isSnapping, setIsSnapping] = useState(false);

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
    if (sessionState === "studying") {
      setIsFlipped(true);
      setSessionState("reviewing");
      haptic("light");
      playSound("flip");
    } else if (sessionState === "reviewing") {
      setIsFlipped(false);
      setSessionState("studying");
      haptic("light");
      playSound("flip");
    }
  }, [sessionState]);

  const rate = useCallback(
    async (rating: ReviewRating, { master = false, lockTaken = false } = {}) => {
      if (submittingRef.current && !lockTaken) return;
      submittingRef.current = true;
      setSubmitting(true);
      try {
        if (!currentCard) return;

        haptic(rating === 4 ? "success" : "medium");
        playSound(master ? "swipeUp" : "rate");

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
        reviewIdRef.current = crypto.randomUUID();

        const nextIndex = currentIndex + 1;
        if (nextIndex >= dueCards.length) {
          void syncAwareApi.endSession(sessionId);
          setSessionState("complete");
        } else {
          // Instantly reset card to front (no transition)
          isResettingRef.current = true;
          setIsFlipped(false);
          setSwipeOffset(0);
          setSwipeOffsetY(0);
          setSwipeExit(null);
          setCurrentIndex(nextIndex);
          setSessionState("studying");
          cardStartTimeRef.current = Date.now();

          // Re-enable transition on next frame
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              isResettingRef.current = false;
            });
          });
        }
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [currentIndex, dueCards.length, currentCard, sessionId, mode]
  );

  // Swipe gesture handlers (only active in reviewing state)
  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (sessionState !== "reviewing" || swipeExit || submittingRef.current) return;
      e.preventDefault();
      swipeStartX.current = e.clientX;
      swipeStartY.current = e.clientY;
      swipeStartTime.current = Date.now();
      swipeAxis.current = null;
      isDragging.current = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [sessionState, swipeExit]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isDragging.current) return;
      e.preventDefault();
      const dx = e.clientX - swipeStartX.current;
      const dy = e.clientY - swipeStartY.current;

      // Lock axis after 10px of movement — favor Y when moving upward
      if (!swipeAxis.current && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
        // Favor vertical when the upward component is significant
        if (dy < -10 && Math.abs(dy) > Math.abs(dx) * 0.7) {
          swipeAxis.current = "y";
        } else {
          swipeAxis.current = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        }
      }

      if (swipeAxis.current === "y") {
        // Only track upward movement (negative dy)
        setSwipeOffsetY(Math.min(0, dy));
        setSwipeOffset(0);
      } else {
        setSwipeOffset(dx);
        setSwipeOffsetY(0);
      }
    },
    []
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (!isDragging.current) return;
      isDragging.current = false;
      const dx = e.clientX - swipeStartX.current;
      const dy = e.clientY - swipeStartY.current;
      const axis = swipeAxis.current;
      swipeAxis.current = null;
      const elapsed = Math.max(1, Date.now() - swipeStartTime.current);
      const velocityX = Math.abs(dx) / elapsed; // px/ms
      const velocityY = Math.abs(dy) / elapsed;
      const SWIPE_THRESHOLD = 60;
      const SWIPE_UP_THRESHOLD = 50;
      const VELOCITY_THRESHOLD = 0.4; // px/ms — a fast flick

      if (axis === "y" && mode === "due" && (dy < -SWIPE_UP_THRESHOLD || (dy < -30 && velocityY > VELOCITY_THRESHOLD))) {
        // Swipe up — master the card
        haptic("heavy");
        playSound("swipeUp");
        setSwipeExit("up");
        // Take the lock now: a tap during the exit animation must not rate this card again.
        submittingRef.current = true;
        setSubmitting(true);
        setTimeout(() => {
          setSwipeExit(null);
          setSwipeOffset(0);
          setSwipeOffsetY(0);
          void rate(4, { master: true, lockTaken: true });
        }, 300);
      } else if (axis !== "y" && (Math.abs(dx) > SWIPE_THRESHOLD || (Math.abs(dx) > 30 && velocityX > VELOCITY_THRESHOLD))) {
        // Swipe left/right
        const direction = dx > 0 ? "right" : "left";
        haptic("heavy");
        playSound(direction === "right" ? "swipeRight" : "swipeLeft");
        setSwipeExit(direction);
        submittingRef.current = true;
        setSubmitting(true);
        setTimeout(() => {
          setSwipeExit(null);
          setSwipeOffset(0);
          setSwipeOffsetY(0);
          void rate(SWIPE_RATING[mode][direction], { lockTaken: true });
        }, 300);
      } else {
        // Tap (no significant movement) — flip card back to question
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
          setSwipeOffset(0);
          setSwipeOffsetY(0);
          handleFlip();
        } else {
          // Smooth snap back
          setIsSnapping(true);
          setSwipeOffset(0);
          setSwipeOffsetY(0);
          setTimeout(() => setIsSnapping(false), 300);
        }
      }
    },
    [rate, handleFlip, mode]
  );

  const handleClose = useCallback(() => {
    void syncAwareApi.endSession(sessionId);
    navigate("/flashcards");
  }, [navigate, sessionId]);

  // Keyboard support
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((sessionState === "studying" || sessionState === "reviewing") && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        handleFlip();
      } else if (sessionState === "reviewing" && RATING_CHOICES[mode][Number(e.key) - 1]) {
        void rate(RATING_CHOICES[mode][Number(e.key) - 1]!.rating);
      } else if (sessionState === "reviewing" && mode === "due" && e.key.toLowerCase() === "m") {
        void rate(4, { master: true });
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sessionState, handleFlip, rate, mode]);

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

  // Celebrate session completion + prompt upgrade every 3rd session
  useEffect(() => {
    if (sessionState === "complete") {
      haptic("success");
      playSound("complete");

      if (user?.tier === "free") {
        const key = "versado:study-session-count";
        const count = Number(localStorage.getItem(key) || "0") + 1;
        localStorage.setItem(key, String(count));
        if (count % 3 === 0) {
          setIsGoFluentOpen(true);
        }
      }
    }
  }, [sessionState, user?.tier]);

  // Loading
  if (sessionState === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-50">
        <p className="text-sm text-neutral-400">{t("loading")}</p>
      </div>
    );
  }

  const backToDeck = () => navigate(`/decks/${deckId}`);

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
      <SessionSummary deckId={deckId} mode={mode} answers={answers} onStudy={onStudy} onNavigate={navigate} />
    );
  }

  const isReviewing = sessionState === "reviewing";

  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      {/* Header */}
      <header className="px-5 pt-4 pb-3">
        <div className="flex items-center justify-between">
          <button
            onClick={handleClose}
            aria-label={t("session.closeSession")}
            className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-500 transition-all hover:bg-neutral-200 active:scale-90"
          >
            <X className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-neutral-700">
            {current} / {total}
          </span>
          {isReviewing ? (
            <button aria-label={t("session.moreOptions")} className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-500 transition-all hover:bg-neutral-200 active:scale-90">
              <MoreVertical className="h-5 w-5" />
            </button>
          ) : (
            <div className="h-9 w-9" />
          )}
        </div>
        {/* Progress bar */}
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-neutral-200">
          <div
            className="h-full rounded-full bg-primary-500 transition-all duration-300"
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

      {/* Card area — 3D flip + swipe */}
      <div className="relative flex flex-1 flex-col items-center justify-center px-5 overflow-hidden">
        {/* Swipe direction gradient backgrounds (behind the card) */}
        {isReviewing && !swipeExit && (swipeOffset !== 0 || swipeOffsetY < 0) && (
          <>
            {/* Right swipe = easy = green gradient on right */}
            <div
              className="pointer-events-none absolute inset-y-0 right-0 w-1/2 flex items-center justify-center"
              style={{
                background: "linear-gradient(to left, rgba(34,197,94,0.8), transparent)",
                opacity: Math.max(0, swipeOffset / 150),
              }}
            >
              <span className="text-3xl font-black uppercase text-white/90 tracking-widest -rotate-90">
                {mode === "practice" ? t("ratings.gotIt") : t("swipe.easy")}
              </span>
            </div>
            {/* Left swipe = hard = red gradient on left */}
            <div
              className="pointer-events-none absolute inset-y-0 left-0 w-1/2 flex items-center justify-center"
              style={{
                background: "linear-gradient(to right, rgba(239,68,68,0.8), transparent)",
                opacity: Math.max(0, -swipeOffset / 150),
              }}
            >
              <span className="text-3xl font-black uppercase text-white/90 tracking-widest rotate-90">
                {mode === "practice" ? t("ratings.missed") : t("swipe.hard")}
              </span>
            </div>
            {/* Up swipe = mastered = light blue gradient on top */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-1/2 flex items-center justify-center"
              style={{
                background: "linear-gradient(to bottom, rgba(56,189,248,0.8), transparent)",
                opacity: Math.max(0, -swipeOffsetY / 120),
              }}
            >
              <span className="text-3xl font-black uppercase text-white/90 tracking-widest">
                {t("swipe.mastered")}
              </span>
            </div>
          </>
        )}

        <div
          className={`flip-card relative z-10 w-full max-w-md ${swipeExit === "up" ? "swipe-exit-up" : ""} ${swipeExit === "left" ? "swipe-exit-left" : ""} ${swipeExit === "right" ? "swipe-exit-right" : ""}`}
          style={{
            touchAction: isReviewing ? "none" : "auto",
            ...(!swipeExit && swipeOffsetY < 0
              ? {
                  transform: `translateY(${swipeOffsetY}px) scale(${1 + swipeOffsetY / 1000})`,
                  opacity: 1 - Math.abs(swipeOffsetY) / 400,
                  transition: isSnapping ? "transform 0.3s ease-out, opacity 0.3s ease-out" : "none",
                }
              : !swipeExit && (swipeOffset !== 0 || isSnapping)
                ? {
                    transform: `translateX(${swipeOffset}px) rotate(${swipeOffset * 0.05}deg)`,
                    opacity: swipeOffset === 0 ? 1 : 1 - Math.abs(swipeOffset) / 600,
                    transition: isSnapping ? "transform 0.3s ease-out, opacity 0.3s ease-out" : "none",
                  }
                : {}),
          }}
          onClick={sessionState === "studying" ? handleFlip : undefined}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          role={!isReviewing ? "button" : undefined}
          tabIndex={!isReviewing ? 0 : undefined}
        >
          <div
            className={`flip-card-inner w-full ${isFlipped ? "flipped" : ""} ${isResettingRef.current ? "no-transition" : ""}`}
          >
            {/* Front face — Question */}
            <div className={`flip-card-face flex w-full flex-col items-center gap-4 p-8 min-h-[280px] max-h-[60vh] transition-shadow ${cardTheme.cardClassName} ${!isReviewing ? "cursor-pointer hover:shadow-card-hover active:scale-[0.98]" : ""}`}>
              <span className={`shrink-0 text-xs font-semibold uppercase tracking-wider ${cardTheme.labelClassName}`}>
                {t("card.question")}
              </span>
              {currentCard?.flashcard.tags && (
                <CardLabelBadges tags={currentCard.flashcard.tags} />
              )}
              <p className={`flex-1 overflow-y-auto break-words text-xl font-bold text-center ${cardTheme.textClassName}`}>
                {currentCard?.flashcard.front}
              </p>
              <div className="shrink-0">
                <GraduationCapIcon />
              </div>
            </div>

            {/* Back face — Answer */}
            <div className={`flip-card-face flip-card-back flex w-full flex-col items-center gap-4 p-8 min-h-[280px] max-h-[60vh] ${cardTheme.cardClassName}`}>
              <span className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-wider ${cardTheme.answerLabelClassName}`}>
                {t("card.answerRevealed")}
              </span>
              <p className={`flex-1 overflow-y-auto break-words text-base leading-relaxed text-center ${cardTheme.textClassName}`}>
                {currentCard?.flashcard.back}
              </p>
              <div className="shrink-0">
                <ShieldIcon />
              </div>
            </div>
          </div>
        </div>

        {/* Mastery indicator */}
        {currentCard && (() => {
          const interval = currentCard.progress.interval;
          const masteryPercent = Math.min(100, Math.round((interval / 21) * 100));
          const status = currentCard.progress.status;
          const statusConfig = {
            new: { label: t("status.new"), color: "text-neutral-400", ring: "stroke-neutral-300" },
            learning: { label: t("status.learning"), color: "text-primary-500", ring: "stroke-primary-500" },
            relearning: { label: t("status.learning"), color: "text-primary-500", ring: "stroke-primary-500" },
            review: { label: t("status.review"), color: "text-warning-500", ring: "stroke-warning-500" },
            mastered: { label: t("status.mastered"), color: "text-success-500", ring: "stroke-success-500" },
          }[status] ?? { label: status, color: "text-neutral-400", ring: "stroke-neutral-300" };

          return (
            <div className="mt-3 flex items-center gap-2">
              {/* Mini circular progress ring */}
              <svg className="h-5 w-5 -rotate-90" viewBox="0 0 20 20">
                <circle cx="10" cy="10" r="8" fill="none" className="stroke-neutral-200" strokeWidth="2.5" />
                <circle
                  cx="10" cy="10" r="8" fill="none"
                  className={statusConfig.ring}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={`${masteryPercent * 0.5} 50`}
                  style={{ transition: "stroke-dasharray 0.5s ease" }}
                />
              </svg>
              <span className={`text-xs font-medium ${statusConfig.color}`}>
                {statusConfig.label}
              </span>
              <span className="text-xs text-neutral-400">
                {t("card.masteryProgress", { percent: masteryPercent })}
              </span>
            </div>
          );
        })()}
      </div>

      {/* Footer */}
      <footer className="px-5 pb-6 pt-4">
        {isReviewing ? (
          <div className="flex flex-col items-center gap-4 animate-in fade-in duration-300">
            <p id="rating-question" className="text-sm font-semibold text-gb-ink">
              {mode === "practice" ? t("card.howWellPractice") : t("card.howWell")}
            </p>
            {unsaved && (
              <UnsavedRating
                offline={unsaved.offline}
                disabled={submitting}
                onRetry={() => void rate(unsaved.rating, { master: unsaved.master })}
              />
            )}
            <RatingButtons mode={mode} card={currentCard!.progress} disabled={submitting} onRate={rate} />
          </div>
        ) : (
          <button
            onClick={handleFlip}
            className="flex w-full flex-col items-center gap-1 py-2 text-neutral-400 transition-colors hover:text-neutral-600"
          >
            <ChevronUp className="h-5 w-5 animate-bounce-subtle" />
            <span className="text-sm">{t("card.tapToReveal")}</span>
          </button>
        )}
      </footer>

      <GoFluentModal
        isOpen={isLimitReached}
        onClose={() => {
          setIsLimitReached(false);
          void syncAwareApi.endSession(sessionId);
          navigate("/flashcards");
        }}
        trigger="limit"
        limit="review"
      />

      <GoFluentModal
        isOpen={isGoFluentOpen}
        onClose={() => setIsGoFluentOpen(false)}
        trigger="session"
      />

      {showOnboard && (
        <StudyOnboardOverlay
          onComplete={() => {
            markOnboardSeen();
            setShowOnboard(false);
          }}
        />
      )}
    </div>
  );
}
