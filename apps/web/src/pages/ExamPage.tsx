import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Check, X, ArrowLeft, Clock, Trophy } from "lucide-react";
import { FlashcardView } from "@versado/ui";
import { Button } from "@versado/ui";
import { useTrack } from "@/hooks/useTrack";
import { ApiError } from "@/lib/api-client";
import { examApi, type ExamResult, type ExamSessionResponse } from "@/lib/exam-api";
import { GoFluentModal } from "@/components/shared/GoFluentModal";
import { CardLabelBadges } from "@/components/shared/CardLabelBadges";
import { PrimaryButton, SecondaryButton, Spinner } from "@/components/learning/ui";

type Phase =
  | "loading"
  | "examining"
  | "finishing"
  | "results"
  | "limitReached"
  | "noCards"
  | "startFailed"
  | "resultFailed";

/** The result of an exam the server closed although its reply never reached us. */
async function storedResult(sessionId: string, trackId: string): Promise<ExamResult | null> {
  const { sessions } = await examApi.getHistory(trackId);
  const stored = sessions.find((s) => s.id === sessionId);
  return stored ? { ...stored, score: Math.round((stored.correctCount / stored.questionCount) * 100) } : null;
}

export function ExamPage() {
  const { t } = useTranslation("study");
  const navigate = useNavigate();
  const { track } = useTrack();
  // Exams exist only for certification tracks. On a direct link there is no track yet, and the app
  // runs every account as "custom", so there is nothing to wait for.
  const trackId = track?.examMode.enabled ? track.id : null;

  const [phase, setPhase] = useState<Phase>("loading");
  const [session, setSession] = useState<ExamSessionResponse | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [result, setResult] = useState<ExamResult | null>(null);

  const startTimeRef = useRef(0);
  /** Seconds spent, fixed when the exam first ends so that a retry does not add to them. */
  const elapsedRef = useRef<number | null>(null);
  const finishingRef = useRef(false);
  /** Answers the server has not confirmed, oldest first, and the request sending them. */
  const unsentRef = useRef<{ cardId: string; knew: boolean }[]>([]);
  const sendingRef = useRef<Promise<void>>(Promise.resolve());

  const startExam = useCallback(async () => {
    if (!trackId) return;
    setPhase("loading");
    try {
      const started = await examApi.startExam(trackId);
      startTimeRef.current = Date.now();
      elapsedRef.current = null;
      finishingRef.current = false;
      unsentRef.current = [];
      setSession(started);
      setCurrentIndex(0);
      setIsFlipped(false);
      setResult(null);
      setTimeRemaining(started.timeLimitSeconds);
      setPhase("examining");
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === "EXAM_LIMIT_REACHED") setPhase("limitReached");
      else if (code === "NO_CARDS") setPhase("noCards");
      else setPhase("startFailed");
    }
  }, [trackId]);

  useEffect(() => {
    void startExam();
  }, [startExam]);

  /** Send what is waiting, one at a time: the server adds each answer to the ones it already has. */
  const sendAnswers = useCallback((sessionId: string) => {
    sendingRef.current = sendingRef.current
      .catch(() => {})
      .then(async () => {
        for (let answer = unsentRef.current[0]; answer; answer = unsentRef.current[0]) {
          await examApi.submitAnswer(sessionId, answer.cardId, answer.knew);
          unsentRef.current.shift();
        }
      });
    return sendingRef.current;
  }, []);

  const finish = useCallback(async () => {
    if (!session || !trackId || finishingRef.current) return;
    finishingRef.current = true;
    elapsedRef.current ??= Math.round((Date.now() - startTimeRef.current) / 1000);
    setPhase("finishing");
    try {
      // The score counts the answers the server holds, so all of them must be there first.
      await sendAnswers(session.id);
      const res = await examApi.completeExam(session.id, elapsedRef.current).catch(async (err: unknown) => {
        const closed = err instanceof ApiError && err.code === "SESSION_COMPLETED";
        const stored = closed ? await storedResult(session.id, trackId) : null;
        if (!stored) throw err;
        return stored;
      });
      setResult(res);
      setPhase("results");
    } catch {
      setPhase("resultFailed");
    } finally {
      finishingRef.current = false;
    }
  }, [session, trackId, sendAnswers]);

  useEffect(() => {
    if (phase !== "examining" || !session) return;
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
      const left = Math.max(0, session.timeLimitSeconds - elapsed);
      setTimeRemaining(left);
      if (left === 0) void finish();
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, session, finish]);

  const handleAnswer = (knew: boolean) => {
    const card = session?.cards[currentIndex];
    if (!card || finishingRef.current) return;
    unsentRef.current.push({ cardId: card.id, knew });
    if (currentIndex + 1 >= session.cards.length) {
      void finish();
      return;
    }
    sendAnswers(session.id).catch(() => {}); // Kept, and sent again with the next one.
    setCurrentIndex(currentIndex + 1);
    setIsFlipped(false);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const leave = () => navigate("/flashcards");

  /** A full-screen message. The way back is always on it, so no state of this page is a dead end. */
  const notice = (title: string, body: string, retry?: () => void) => (
    <main className="gb-surface flex min-h-dvh flex-col justify-center">
      <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-[20px] py-10">
        <div role={phase === "loading" ? undefined : "alert"}>
          <h1 className="text-[28px] font-extrabold leading-[1.08] tracking-tight text-balance">{title}</h1>
          <p className="mt-2 text-gb-mute">{body}</p>
        </div>
        <div className="flex flex-col gap-3">
          {retry && <PrimaryButton onClick={retry}>{t("exam.tryAgain")}</PrimaryButton>}
          {retry ? (
            <SecondaryButton onClick={leave}>{t("exam.backToFlashcards")}</SecondaryButton>
          ) : (
            <PrimaryButton onClick={leave}>{t("exam.backToFlashcards")}</PrimaryButton>
          )}
        </div>
      </div>
    </main>
  );

  if (!trackId) return notice(t("exam.unavailable.title"), t("exam.unavailable.body"));
  if (phase === "noCards") return notice(t("exam.unavailable.title"), t("exam.noCards"));
  if (phase === "startFailed") {
    return notice(t("exam.startFailed.title"), t("exam.startFailed.body"), () => void startExam());
  }
  if (phase === "resultFailed") {
    return notice(t("exam.resultFailed.title"), t("exam.resultFailed.body"), () => void finish());
  }

  if (phase === "limitReached") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-50">
        <GoFluentModal isOpen onClose={leave} limit="exam" />
      </div>
    );
  }

  if (phase === "loading" || phase === "finishing" || !session) {
    return (
      <main className="gb-surface flex min-h-dvh flex-col items-center justify-center gap-4 px-[20px]">
        <Spinner />
        <p role="status" className="text-sm text-gb-mute">
          {t(phase === "finishing" ? "exam.finishing" : "exam.starting")}
        </p>
        <Button variant="ghost" onClick={leave}>
          {t("exam.backToFlashcards")}
        </Button>
      </main>
    );
  }

  if (phase === "results" && result) {
    const { passed, score, correctCount, questionCount, passingScore, timeSpentSeconds } = result;
    const minutes = Math.floor(timeSpentSeconds / 60);
    const seconds = timeSpentSeconds % 60;

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 px-5">
        <div className="w-full max-w-sm text-center">
          <div
            className={`mx-auto flex h-24 w-24 items-center justify-center rounded-full ${
              passed
                ? "bg-success-100 text-success-600"
                : "bg-error-100 text-error-600"
            }`}
          >
            {passed ? (
              <Trophy className="h-12 w-12" />
            ) : (
              <X className="h-12 w-12" />
            )}
          </div>

          <h1 className="mt-6 text-2xl font-bold text-neutral-900">
            {passed ? t("exam.passed") : t("exam.failed")}
          </h1>

          <div className="mt-6 rounded-2xl bg-neutral-0 p-6 shadow-card">
            <p className="text-4xl font-bold text-neutral-900">{score}%</p>
            <p className="mt-1 text-sm text-neutral-500">
              {t("exam.correct", { count: correctCount })} / {questionCount}
            </p>

            <div className="relative mt-4 h-3 overflow-hidden rounded-full bg-neutral-100">
              <div
                className={`absolute inset-y-0 left-0 rounded-full ${
                  passed ? "bg-success-500" : "bg-error-500"
                }`}
                style={{ width: `${score}%` }}
              />
              <div
                className="absolute inset-y-0 w-0.5 bg-neutral-400"
                style={{ left: `${passingScore}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-neutral-400">
              {t("exam.passingScore", { score: passingScore })}
            </p>

            <p className="mt-4 text-sm text-neutral-500">
              {t("exam.timeTaken", { minutes, seconds })}
            </p>
          </div>

          <div className="mt-6 flex flex-col gap-3">
            <Button onClick={() => void startExam()}>{t("exam.tryAgain")}</Button>
            <Button variant="secondary" onClick={leave}>
              {t("exam.backToFlashcards")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const { cards } = session;
  const card = cards[currentIndex]!;
  const progress = ((currentIndex + 1) / cards.length) * 100;
  const isTimeLow = timeRemaining < 60;

  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      {/* Header */}
      <header className="flex items-center justify-between px-4 pt-4 pb-2">
        <button
          onClick={leave}
          aria-label={t("exam.backToFlashcards")}
          className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <p className="text-sm font-medium text-neutral-700">
          {t("exam.question", {
            current: currentIndex + 1,
            total: cards.length,
          })}
        </p>
        <div
          className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-mono ${
            isTimeLow
              ? "bg-error-50 text-error-600 animate-pulse"
              : "bg-neutral-100 text-neutral-600"
          }`}
        >
          <Clock className="h-4 w-4" />
          {formatTime(timeRemaining)}
        </div>
      </header>

      {/* Progress bar */}
      <div className="mx-4 h-1.5 overflow-hidden rounded-full bg-neutral-200">
        <div
          className="h-full rounded-full bg-primary-500 transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Card */}
      <div className="flex flex-1 items-center justify-center px-5 py-6">
        <div className="w-full max-w-md">
          <FlashcardView
            front={
              <div className="flex flex-col items-center gap-2">
                <CardLabelBadges tags={card.tags} />
                <p className="text-center text-lg font-medium text-neutral-900">
                  {card.front}
                </p>
              </div>
            }
            back={
              <p className="text-center text-base text-neutral-700">
                {card.back}
              </p>
            }
            isFlipped={isFlipped}
            onFlip={() => setIsFlipped((f) => !f)}
          />
        </div>
      </div>

      {/* Answer buttons */}
      {isFlipped && (
        <div className="flex gap-4 px-5 pb-8 animate-fade-in-up">
          <button
            onClick={() => handleAnswer(false)}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-error-50 py-4 text-error-700 font-semibold shadow-card transition-colors active:bg-error-100"
          >
            <X className="h-5 w-5" />
            {t("exam.iDontKnowThis")}
          </button>
          <button
            onClick={() => handleAnswer(true)}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-success-50 py-4 text-success-700 font-semibold shadow-card transition-colors active:bg-success-100"
          >
            <Check className="h-5 w-5" />
            {t("exam.iKnowThis")}
          </button>
        </div>
      )}
    </div>
  );
}
