import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useOutletContext } from "react-router";
import { useTranslation } from "react-i18next";
import { CONTENT_LANG } from "@/lib/content-language";
import { learningApi, type DueReview } from "@/lib/learning-api";
import { formatDueDate } from "@/lib/due-date";
import { withRetry } from "@/lib/retry";
import { keepReview, readUnsaved } from "@/lib/unsaved-answers";
import { noteReviewTurn, reviewTurn } from "@/lib/review-turns";
import { useAuth } from "@/hooks/useAuth";
import { useOnReconnect } from "@/hooks/useOnReconnect";
import { useOnResume } from "@/hooks/useOnResume";
import { LoadingBlock } from "@/components/learning/page-kit";
import { useTapGuard } from "@/hooks/useTapGuard";
import type { AppLayoutContext } from "@/layouts/AppLayout";
import { getInteractive, type Values, type Verdict } from "@/components/learning/interactives";
import { withValue } from "@/components/learning/tokens";
import { ControlStack, splitControls, unanswered, useDemo } from "@/components/learning/controls";
import { usePrefersReducedMotion } from "@/lib/motion";
import { useBoardFit } from "@/components/learning/board-fit";
import { BoardPanel, PrimaryButton, SecondaryButton, Spinner } from "@/components/learning/ui";
import { bandColor } from "@/components/learning/bands";
import { allDiagnoses, diagnosis } from "@/components/learning/diagnosis";
import { keepEquations } from "@/components/learning/equation-text";
import { correctionValues, reviewCount, reviewSpec, startValues } from "@/components/learning/review-check";
import { useBoardRun } from "@/components/learning/use-board-run";
import { OriPerch } from "@/components/ori";
import type { Outcome } from "@/components/ori/machine";
import { ParticleLayer, burstFrom, cue, useLessonFeedback } from "@/components/learning/feedback";

const MAX_ATTEMPTS = 3;
/** Seconds the worked correction takes to carry the learner's answer to the right one. */
const CORRECTION_SECONDS = 2.5;
/** One quiet retry, then the learner gets the Retry button instead of a long spinner. */
const SAVE_RETRY_DELAYS_MS = [1000];
/** Room between the verdict and the cue that says it is stored, so they are heard as two things. */
const SAVED_CUE_GAP_MS = 450;

const earliest = (a: string | null, b: string | null) => (a && b ? (a < b ? a : b) : (a ?? b));

/**
 * Review tab: spaced, interleaved prediction checks on completed modules. The queue, the dates and
 * the tab's badge only ever show what the server has confirmed.
 */
export function ReviewPage() {
  useLessonFeedback();
  const { t, i18n } = useTranslation("learn");
  const navigate = useNavigate();
  // Absent when the page is rendered outside the app layout (tests).
  const layout = useOutletContext<AppLayoutContext | undefined>();
  const [reviews, setReviews] = useState<DueReview[] | null>(null);
  const [nextReviewAt, setNextReviewAt] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  /** At least one check was saved since the page opened. */
  const [reviewed, setReviewed] = useState(false);
  /** How the open check stands: null while the learner is still answering it. */
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  /** The extra question the learner took on after the open check's worked correction. */
  const [extra, setExtra] = useState<Extra | null>(null);
  const skipped = useRef(new Set<string>());
  const request = useRef(0);
  const savedCue = useRef<ReturnType<typeof setTimeout>>();
  const left = useRef(false);

  const load = async () => {
    const id = ++request.current;
    setReviews(null);
    setFailed(false);
    try {
      const queue = await learningApi.getReviewQueue();
      if (id !== request.current) return;
      setReviews(queue.reviews.filter((r) => !skipped.current.has(r.module.id)));
      setNextReviewAt(queue.nextReviewAt);
      setIndex(0);
    } catch {
      if (id === request.current) setFailed(true);
    }
  };

  useEffect(() => {
    left.current = false;
    void load();
    return () => {
      request.current++;
      left.current = true;
      clearTimeout(savedCue.current);
    };
  }, []);

  const current = reviews?.[index];
  const idle = reviews !== null && !current;
  useOnResume(() => {
    if (idle && nextReviewAt && Date.parse(nextReviewAt) <= Date.now()) void load();
  });

  useOnReconnect(() => void load(), failed);

  const onSaved = (next: string | null, cueInMs: number) => {
    // Not cancelled by Next: it still answers the check just left. Leaving the page does cancel it.
    if (!left.current) savedCue.current = setTimeout(() => cue("saved"), cueInMs);
    setReviewed(true);
    setNextReviewAt((at) => earliest(at, next));
    layout?.refreshDue();
  };

  const onNext = () => {
    setExtra(null);
    if (reviews && index + 1 < reviews.length) setIndex(index + 1);
    else void load(); // The last one: ask the server what is left rather than assuming nothing is.
  };

  return (
    <div className="gb-surface gb-scene min-h-full">
      <header className="relative flex h-16 items-center gap-4 [&>h1]:mr-auto border-b border-gb-seam px-5 short:h-11">
        <h1 className="text-lg font-extrabold tracking-tight">{t("review.title")}</h1>
        {reviews && current && (
          <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-gb-mute">
            <span lang={CONTENT_LANG} className="truncate">{current.module.title}</span>
            <span className="shrink-0 tabular-nums">
              {index + 1} / {reviews.length}
            </span>
          </span>
        )}
        <OriPerch
          thinking={!!current && !outcome}
          outcome={current ? outcome : null}
          answer={t(!current ? "ori.review" : outcome === "miss" ? "ori.miss" : "ori.next")}
        />
      </header>

      {/* short: ends exactly at the tab bar (the layout leaves 5rem for its 4rem), so a fitted check never scrolls */}
      <div className="gb-review mx-auto max-w-md px-5 pb-28 pt-4 short:-mb-4 short:pb-0 short:pt-2">
        {failed && (
          <div className="flex flex-col gap-4 py-6">
            <div role="alert" className="flex flex-col gap-2">
              <p className="text-lg font-bold">{t("review.error")}</p>
              <p className="text-gb-mute">{t("home.error.body")}</p>
            </div>
            <PrimaryButton onClick={() => void load()}>{t("home.error.retry")}</PrimaryButton>
          </div>
        )}
        {!failed && reviews === null && <LoadingBlock />}
        {idle && (
          <div className="flex flex-col gap-3 py-6">
            <p className="text-display text-balance">
              {t(reviewed ? "review.finished.title" : "review.empty.title")}
            </p>
            <p className="text-gb-mute">
              {nextReviewAt
                ? t("review.nextDue", { when: formatDueDate(nextReviewAt, i18n.language) })
                : t("review.empty.body")}
            </p>
            <PrimaryButton className="mt-2" onClick={() => navigate("/")}>
              {t("review.toLearn")}
            </PrimaryButton>
          </div>
        )}
        {current &&
          (getInteractive(current.module.interactive) ? (
            <ReviewCheck
              key={`${current.module.id}${extra ? " extra" : ""}`}
              review={current}
              extra={extra}
              focusPrompt={index > 0 || !!extra}
              onOutcome={setOutcome}
              onSaved={onSaved}
              onExtra={setExtra}
              onNext={onNext}
            />
          ) : (
            // A board this version of the app does not have: leave the check due and move on.
            <div className="flex flex-col gap-3 py-6">
              <p className="text-display text-balance">{t("lesson.error.unsupported.title")}</p>
              <p className="text-gb-mute">{t("lesson.error.unsupported.body")}</p>
              <PrimaryButton
                className="mt-2"
                onClick={() => {
                  skipped.current.add(current.module.id);
                  onNext();
                }}
              >
                {t("review.next")}
              </PrimaryButton>
            </div>
          ))}
      </div>
    </div>
  );
}

type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "failed" } | { kind: "saved"; nextReviewAt: string | null };

/**
 * A fresh question after a missed check. The check is already counted as missed, so this one is only for
 * learning: it is neither stored nor sent, and `nextReviewAt` is the date the miss earned.
 */
type Extra = { turn: number; nextReviewAt: string | null };

function ReviewCheck({
  review,
  extra,
  focusPrompt,
  onOutcome,
  onSaved,
  onExtra,
  onNext,
}: {
  review: DueReview;
  extra: Extra | null;
  /** Move focus to the question, for checks that replace an earlier one on the page. */
  focusPrompt: boolean;
  /** What the learner may know about their answer so far. */
  onOutcome: (outcome: Outcome | null) => void;
  /** The server stored it. Its cue may sound after `cueInMs`, when the verdict has been heard. */
  onSaved: (nextReviewAt: string | null, cueInMs: number) => void;
  onExtra: (extra: Extra) => void;
  onNext: () => void;
}) {
  const { t, i18n } = useTranslation("learn");
  const userId = useAuth().user?.id ?? "";
  const { module } = review;
  const dueAt = review.progress.nextReviewAt ?? "";
  const def = getInteractive(module.interactive)!;
  const count = reviewCount(module.spec);
  const [turn] = useState(() => extra?.turn ?? reviewTurn(userId, module.id, dueAt, count, review.progress.repetitions));
  const spec = useMemo(() => reviewSpec(module.spec, turn), [module.spec, turn]);
  const target = spec.retentionHooks.reviewTarget;
  const feedback = spec.stage3Prediction.adaptiveFeedback;
  const [values, setValues] = useState<Values>(() => startValues(def, spec, target));
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  /** Tries already spent on this same check count on, also after a reload. */
  const [attempts, setAttempts] = useState(() => {
    const spent = readUnsaved(userId).reviews[module.id];
    return !extra && spent?.dueAt === dueAt ? spent.attempts : 0;
  });
  const [touched, setTouched] = useState(false);
  const [changed, setChanged] = useState<{ name: string; tick: number } | null>(null);
  const [correcting, setCorrecting] = useState(false);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const saving = useRef(false);
  const promptRef = useRef<HTMLHeadingElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const actionRef = useRef<HTMLDivElement>(null);
  useBoardFit(boardRef, actionRef, module.id);
  const reducedMotion = usePrefersReducedMotion();
  const run = useBoardRun();
  /** The verdict as far as the learner may know it: none while the board is still playing their answer. */
  const told = run.running ? null : verdict;
  const outcome = told && (told.correct ? "correct" : "miss");
  useEffect(() => {
    onOutcome(outcome);
    return () => onOutcome(null);
  }, [outcome, onOutcome]);
  /** When the last verdict is heard: the save's own cue waits until that one has been told apart. */
  const verdictAt = useRef(0);
  useEffect(() => {
    if (focusPrompt) promptRef.current?.focus({ preventScroll: true });
  }, []);

  const Board = def.Board;
  const reviewControls = def.predictionControls(spec, target);
  const { free } = splitControls(def, reviewControls);
  const solved = !!told?.correct;
  /** Tries the learner has seen the result of. */
  const tries = run.running ? attempts - 1 : attempts;
  const finished = solved || tries >= MAX_ATTEMPTS;

  // The worked correction: the learner's last answer travels to the right one on their own board.
  const correctionT = useDemo(correcting, CORRECTION_SECONDS, module.id, { still: true }).t;
  const corrected = correcting && correctionT >= 1;
  const answer = def.solve(target, spec);
  const shown = correcting ? correctionValues(values, answer, correctionT, reviewControls) : values;
  const shownVerdict = !correcting
    ? verdict
    : corrected
      ? def.evaluate({ ...values, ...answer }, target, spec.stage3Prediction.tolerance, spec)
      : null;

  /** Send the finished check, as `check` stored it. */
  const submit = async () => {
    if (saving.current) return;
    saving.current = true;
    setSave({ kind: "saving" });
    try {
      // No progress: the check was counted before this try, so only its new date is missing here.
      const saved = await withRetry(() => learningApi.sendReview(userId, module.id), SAVE_RETRY_DELAYS_MS);
      const progress = saved ?? (await learningApi.getModule(module.id).then((m) => m.progress, () => null));
      const next = progress?.nextReviewAt ?? null;
      setSave({ kind: "saved", nextReviewAt: next });
      // Only a stored check says so.
      onSaved(next, Math.max(0, verdictAt.current + SAVED_CUE_GAP_MS - performance.now()));
    } catch {
      setSave({ kind: "failed" });
    } finally {
      saving.current = false;
    }
  };

  const check = () => {
    const v = def.evaluate(values, target, spec.stage3Prediction.tolerance, spec);
    const used = attempts + 1;
    setVerdict(v);
    setAttempts(used);
    setTouched(false);
    const over = v.correct || used >= MAX_ATTEMPTS;
    if (extra) {
      if (over) setSave({ kind: "saved", nextReviewAt: extra.nextReviewAt });
    } else {
      // On this device first: a reload neither gives a spent try back nor loses the answer.
      keepReview(userId, module.id, { dueAt, attempts: used, ...(over && { correct: v.correct }) });
      if (over) void submit();
    }
    const reveal = reducedMotion ? 0 : (def.revealMs?.(target, spec) ?? 0);
    verdictAt.current = performance.now() + reveal;
    if (reveal > 0) cue("run");
    run.start(reveal, () => {
      cue(v.correct ? "correct" : "miss");
      if (v.correct)
        burstFrom(
          boardRef.current?.querySelector("[data-burst]") ??
            controlsRef.current?.querySelector('[role="radio"][aria-checked="true"]') ??
            boardRef.current
        );
    });
  };

  const onControl = (name: string, v: number | undefined) => {
    if (finished || run.running) return;
    const sound = v === undefined ? "place" : def.cue?.(name, v, values, spec, 3);
    if (sound) cue(sound);
    run.cancel();
    setValues((p) => withValue(p, name, v));
    setVerdict(null);
    setTouched(true);
    setChanged((c) => ({ name, tick: (c?.tick ?? 0) + 1 }));
  };

  const onClear = (name: string) => onControl(name, undefined);

  const { spacedReviewPrompt, reviewOnSuccess } = spec.retentionHooks;
  const missed = told !== null && !solved && !correcting;
  const prompt = missed ? diagnosis(feedback, told) : solved || correcting ? reviewOnSuccess : spacedReviewPrompt;

  const saveFailed = save.kind === "failed" && (solved || correcting);
  // Seeing the answer comes first, even when the save failed; only a confirmed save opens Next.
  const action: { label: React.ReactNode; onClick: () => void; disabled?: boolean; /** Off, but it keeps the focus. */ busy?: boolean } = !finished
    ? {
        label: told ? t("lesson.checkAgain") : t("lesson.check"),
        onClick: check,
        busy: run.running,
        // A fresh move each time: a double tap never spends a second try or an untouched board.
        disabled: !run.running && (!touched || unanswered(reviewControls, values)),
      }
    : !solved && !correcting
      ? {
          label: t("review.showAnswer"),
          onClick: () => {
            run.cancel();
            setCorrecting(true);
            if (save.kind === "failed") void submit();
          },
        }
      : saveFailed
        ? { label: t("lesson.retryFinish"), onClick: () => void submit() }
        : {
            label: save.kind === "saved" ? t("review.next") : <Spinner />,
            onClick: onNext,
            disabled: save.kind !== "saved" || (correcting && !corrected),
          };
  /** After the correction of a missed check: Next, or first the same idea on a question not seen yet. */
  const offersExtra = correcting && !saveFailed && !extra && count > 1;
  const tryNew = () => {
    if (save.kind !== "saved") return;
    const next = (turn + 1) % count;
    noteReviewTurn(userId, module.id, dueAt, next); // The next check goes on from here.
    onExtra({ turn: next, nextReviewAt: save.nextReviewAt });
  };
  const tap = useTapGuard(!finished ? "check" : !solved && !correcting ? "show" : save.kind);

  return (
    <section className="gb-player flex flex-col gap-4 short:gap-2">
      <ParticleLayer />
      {/* Every text this check can show shares one grid cell, so a verdict never moves the board */}
      <div className="grid min-h-12 short:min-h-0">
        {[...new Set([spacedReviewPrompt, reviewOnSuccess, ...allDiagnoses(feedback)])].map((text) => (
          <p key={text} aria-hidden className={`invisible ${PROMPT_CELL} text-prompt`}>
            {keepEquations(text)}
          </p>
        ))}
        <h2
          ref={promptRef}
          tabIndex={-1}
          lang={CONTENT_LANG}
          className={`outline-none ${PROMPT_CELL} ${missed ? "text-hint" : "text-prompt"}`}
          aria-live="polite"
        >
          {keepEquations(prompt)}
        </h2>
      </div>
      <BoardPanel className="short:p-1">
        <div ref={boardRef} className="mx-auto">
          <Board
            spec={spec}
            stage={3}
            values={shown}
            target={target}
            verdict={shownVerdict}
            anchorT={1}
            changed={changed}
            guide={correcting ? correctionT : null}
            alone
            input={{
              controls: reviewControls,
              onChange: onControl,
              onClear,
              // Over: the board keeps its own controls too, locked, so nothing under it moves up.
              locked: finished || run.running ? reviewControls.map((c) => c.variableName) : undefined,
            }}
          />
        </div>
      </BoardPanel>
      {/* Controls stay, locked, once the check is over: the button keeps its place and the answer stays readable */}
      {free.length > 0 && (
        <div ref={controlsRef} className="[&_[aria-checked=true]:disabled]:opacity-100">
          <ControlStack controls={free} values={shown} onChange={onControl} onClear={onClear} disabled={finished || run.running} />
        </div>
      )}
      {/* Pinned above the tab bar: on short phones the board is taller than the screen, the action never is */}
      <div ref={actionRef} data-action className="sticky bottom-[var(--tab-bar)] -mx-5 bg-gb-ground px-5 pb-1 pt-2 short:pb-0 short:pt-1">
        {saveFailed && (
          <p className="mb-2 text-sm font-semibold" role="alert" style={{ color: bandColor("red") }}>
            {t("review.saveError")}
          </p>
        )}
        {/* Side by side, so the second button takes no height from the board */}
        <div className="flex gap-2">
          {offersExtra && (
            <div className="flex-1">
              <SecondaryButton className="w-full min-w-0 px-[min(1.25rem,20px)] wrap-anywhere" onClick={tap(onNext)} disabled={action.disabled}>
                {t("review.next")}
              </SecondaryButton>
            </div>
          )}
          <div key="main" className="flex-1">
            <PrimaryButton
              onClick={action.busy ? undefined : tap(offersExtra ? tryNew : action.onClick)}
              disabled={action.disabled}
              aria-disabled={action.busy}
            >
              {offersExtra && save.kind === "saved" ? t("review.tryNew") : action.label}
            </PrimaryButton>
          </div>
        </div>
        <p className="mt-1.5 min-h-5 text-center text-sm short:mt-0.5 font-semibold text-gb-mute" role="status">
          {!finished
            ? tries > 0
              ? t("review.attemptsLeft", { count: MAX_ATTEMPTS - tries })
              : extra && t("review.extra")
            : save.kind === "saved"
              ? save.nextReviewAt
                ? t("review.nextDue", { when: formatDueDate(save.nextReviewAt, i18n.language) })
                : t("review.saved")
              : null}
        </p>
      </div>
    </section>
  );
}

/** The question reads as a prompt; after a miss, the same place says where to look, as a hint. */
const PROMPT_CELL = "col-start-1 row-start-1 text-balance";
