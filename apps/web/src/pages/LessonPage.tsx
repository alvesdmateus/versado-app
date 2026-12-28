import { Fragment, forwardRef, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { ArrowLeft, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import type { ModuleSpec, ModuleStage } from "@versado/core";
import { CONTENT_LANG } from "@/lib/content-language";
import { learningApi, type WireModule } from "@/lib/learning-api";
import { keepProgress, type UnsavedProgress } from "@/lib/unsaved-answers";
import { dropHandedLesson, handedLesson } from "@/lib/handed-lesson";
import { enteredLesson, leftLesson } from "@/lib/last-lesson";
import { chapterPath, lessonPath } from "@/lib/learn-routes";
import { pathBelow, placeBelow } from "@/lib/entry-below";
import { ApiError } from "@/lib/api-client";
import type { Build } from "@/lib/circuit";
import { withRetry } from "@/lib/retry";
import { practiceDone, savePracticeDone } from "@/lib/practice-position";
import { useAuth } from "@/hooks/useAuth";
import { useLeave } from "@/hooks/useLeave";
import { useOnReconnect } from "@/hooks/useOnReconnect";
import { useTapGuard } from "@/hooks/useTapGuard";
import { useToast } from "@/contexts/ToastContext";
import { getInteractive, type ControlDef, type InteractiveDefinition, type Values, type Verdict } from "@/components/learning/interactives";
import { ControlStack, Formula, splitControls, unanswered, useDemo, type Demo } from "@/components/learning/controls";
import { motionReduced, usePrefersReducedMotion } from "@/lib/motion";
import { withValue } from "@/components/learning/tokens";
import { useBoardFit } from "@/components/learning/board-fit";
import { BoardPanel, PrimaryButton, SecondaryButton, Spinner, StageRail } from "@/components/learning/ui";
import { bandColor } from "@/components/learning/bands";
import { allDiagnoses, diagnosis } from "@/components/learning/diagnosis";
import { keepEquations } from "@/components/learning/equation-text";
import { practiceStart } from "@/components/learning/practice-start";
import { useBoardRun } from "@/components/learning/use-board-run";
import { OriPerch } from "@/components/ori";
import { ParticleLayer, burstFrom, cue, useLessonFeedback } from "@/components/learning/feedback";

type LoadState =
  | { kind: "loading" }
  | { kind: "error"; reason: "locked" | "missing" | "network" }
  | { kind: "ready"; module: WireModule };

export function LessonPage() {
  const { trackId, chapterId, lessonId, moduleId: legacyId } = useParams();
  const moduleId = lessonId ?? legacyId ?? "";
  const navigate = useNavigate();
  const leave = useLeave();
  const { state: entry } = useLocation();
  const { t } = useTranslation(["learn", "errors", "common"]);
  const { showToast } = useToast();
  /** The lesson as its chapter handed it over; without it, or on another lesson, the server is asked. */
  const [handed] = useState(() => handedLesson(moduleId));
  const [load, setLoad] = useState<LoadState>(handed ? { kind: "ready", module: handed } : { kind: "loading" });
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (handed?.id === moduleId) return;
    let alive = true;
    setLoad({ kind: "loading" });
    learningApi
      .getModule(moduleId)
      .then((module) => {
        if (!alive) return;
        // Keep one URL per lesson: /learn/:id and mismatched parents resolve to the nested path. Its
        // chapter is always right under it, so Back goes there also from the hub or a direct link.
        const canonical = lessonPath(module);
        const chapter = chapterPath(module.trackId, module.chapterId);
        if (pathBelow(entry) !== chapter) navigate(canonical, { state: placeBelow(chapter) });
        else if (window.location.pathname !== canonical) navigate(canonical, { replace: true, state: entry });
        setLoad({ kind: "ready", module });
      })
      .catch((err) => {
        if (!alive) return;
        const reason = err instanceof ApiError && err.status === 403 ? "locked" : err instanceof ApiError && err.status === 404 ? "missing" : "network";
        setLoad({ kind: "error", reason });
      });
    return () => {
      alive = false;
    };
  }, [moduleId, tries]);
  useOnReconnect(() => setTries((n) => n + 1), load.kind === "error" && load.reason === "network");

  useEffect(() => {
    enteredLesson(moduleId);
    dropHandedLesson();
    return () => leftLesson(moduleId);
  }, [moduleId]);

  // Before the lesson is known, its address may still name the chapter.
  const close = () => leave(trackId && chapterId ? chapterPath(trackId, chapterId) : "/");

  if (load.kind === "loading") {
    return (
      <Shell onClose={close}>
        <div role="status" className="flex flex-1 items-center justify-center">
          <span className="sr-only">{t("common:loading")}</span>
          <Spinner />
        </div>
      </Shell>
    );
  }

  if (load.kind === "error") {
    return (
      <Shell onClose={close}>
        <div data-alone className="flex flex-1 flex-col justify-center gap-4">
          <div role="alert" className="flex flex-col gap-4">
            <h1 className="text-display text-balance">{t(`lesson.error.${load.reason}.title`)}</h1>
            <p className="text-gb-mute">{t(`lesson.error.${load.reason}.body`)}</p>
          </div>
          {load.reason === "network" ? (
            <>
              <PrimaryButton onClick={() => setTries((n) => n + 1)}>{t("home.error.retry")}</PrimaryButton>
              <SecondaryButton onClick={close}>{t("lesson.backToTrack")}</SecondaryButton>
            </>
          ) : (
            <PrimaryButton onClick={close}>{t("lesson.backToTrack")}</PrimaryButton>
          )}
        </div>
      </Shell>
    );
  }

  return (
    <LessonPlayer
      module={load.module}
      onExit={() => leave(chapterPath(load.module.trackId, load.module.chapterId))}
      onLeftUnsaved={(reason) =>
        showToast(reason === "waiting" ? t("errors:lessonNotSaved", { title: load.module.title }) : t("lesson.predictionLost"), "info")
      }
    />
  );
}

function Shell({
  children,
  onClose,
  rail,
  title,
  ori,
  sound,
}: {
  children: React.ReactNode;
  onClose: () => void;
  rail?: React.ReactNode;
  title?: string;
  /** Ori's perch, left of the switch. */
  ori?: React.ReactNode;
  /** Sound-effects switch (the learner's `soundFeedback` preference), right of the rail. */
  sound?: { on: boolean; toggle: () => void };
}) {
  const { t } = useTranslation("learn");
  return (
    <main className="gb-surface gb-scene flex min-h-dvh flex-col">
      <div className="gb-player mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-[max(0.75rem,env(safe-area-inset-top))] short:pt-[max(0.25rem,env(safe-area-inset-top))]">
        <header className="relative flex h-12 items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label={t("lesson.close")}
            className="-ml-2 flex h-[min(2.75rem,48px)] w-[min(2.75rem,48px)] shrink-0 items-center justify-center rounded-[5px] text-gb-ink hover:bg-gb-seam/50"
          >
            <X className="h-5 w-5" strokeWidth={2.25} />
          </button>
          {(rail || title) && (
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              {/* Short phones: the board needs the room, so the title shrinks to a caption over the rail */}
              {title && (
                <span aria-hidden lang={CONTENT_LANG} className="hidden truncate text-xs font-semibold text-gb-mute short:block">
                  {title}
                </span>
              )}
              {rail}
            </div>
          )}
          {ori}
          {sound && (
            <button
              type="button"
              onClick={sound.toggle}
              aria-pressed={sound.on}
              aria-label={t("lesson.sound")}
              title={t(sound.on ? "lesson.soundOn" : "lesson.soundOff")}
              className="-mr-2 flex h-[min(2.75rem,48px)] w-[min(2.75rem,48px)] shrink-0 items-center justify-center rounded-[5px] text-gb-mute hover:bg-gb-seam/50 hover:text-gb-ink"
            >
              {sound.on ? <Volume2 className="h-5 w-5" strokeWidth={2} /> : <VolumeX className="h-5 w-5" strokeWidth={2} />}
            </button>
          )}
        </header>
        {title && <h1 lang={CONTENT_LANG} className="mt-2 text-display text-balance short:sr-only">{title}</h1>}
        {children}
      </div>
    </main>
  );
}

const PROMPT_FADE_MS = 160;
const PROMPT_CELL = "col-start-1 row-start-1 text-balance";

/**
 * The scene prompt above the board; after a miss it says where to look, as a hint. `swaps` lists every text this scene can change to (challenge,
 * diagnoses, success) and `lesson` every text of the whole lesson; they sit invisibly in the same grid
 * cell, so the prompt holds the height of the longest and neither a verdict nor the next stage pushes
 * the board down. Four lines is the most a scene holds for the others (96px, not rem): with enlarged
 * text an opening would otherwise start with a screen of nothing.
 */
function ScenePrompt({ text, scene, lesson, swaps = [], miss, ours }: { text: string; scene: string | number; lesson: string[]; swaps?: string[]; miss: boolean; /** The app's own words, in the learner's language. */ ours?: boolean }) {
  const shown = useRef<HTMLHeadingElement>(null);
  const before = useRef(scene);
  // From one scene to the next only the words fade in; the board and its controls stay where they are.
  useLayoutEffect(() => {
    if (before.current === scene) return;
    before.current = scene;
    if (!motionReduced()) shown.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: PROMPT_FADE_MS, easing: "ease-out" });
  }, [scene]);
  const hold = (texts: string[]) =>
    [...new Set(texts)].map((r) => (
      <p key={r} aria-hidden className={`invisible ${PROMPT_CELL} text-prompt`}>
        {keepEquations(r)}
      </p>
    ));
  return (
    <div className="mt-2 grid min-h-12 short:mt-1">
      <div aria-hidden className="invisible col-start-1 row-start-1 grid max-h-[96px] overflow-hidden">
        {hold(lesson)}
      </div>
      {hold(swaps)}
      <h2 ref={shown} lang={ours ? undefined : CONTENT_LANG} className={`${PROMPT_CELL} ${miss ? "text-hint" : "text-prompt"}`} aria-live="polite">
        {keepEquations(text)}
      </h2>
    </div>
  );
}

/** Every text the prompt shows anywhere in this lesson. */
function lessonTexts(spec: ModuleSpec, practised: string): string[] {
  const { challengePrompt, adaptiveFeedback } = spec.stage3Prediction;
  const items = spec.practice?.items ?? [];
  return [
    spec.stage1Anchoring.caption,
    ...(spec.stage2Exploration.first ? [spec.stage2Exploration.first.prompt] : []),
    spec.stage2Exploration.prompt,
    challengePrompt,
    adaptiveFeedback.onSuccess,
    ...allDiagnoses(adaptiveFeedback),
    spec.stage4Formalization.caption,
    ...(items.length > 0 ? [...items.map((i) => i.prompt), practised] : []),
  ];
}

/** Stage 2's controls in the shape the control stack and the boards read; only the `first` one while it is alone. */
function exploreControls(spec: ModuleSpec, alone = false): ControlDef[] {
  const { controls, first } = spec.stage2Exploration;
  return controls.filter((c) => !alone || c.variableName === first?.variableName).map((c) => ({
    variableName: c.variableName,
    label: c.label,
    min: c.min,
    max: c.max,
    step: c.step,
    colorToken: c.colorToken,
    // A toggle is two named states, picked like a choice (never a 0..1 slider).
    ...(c.controlType === "toggle" && c.stateLabels ? { choices: [c.min, c.max], optionLabels: c.stateLabels } : {}),
  }));
}

const ignore = () => {};

/**
 * What each stage puts under the board. Never seen, and out of the page except for the moment in which
 * `useBoardFit` shows it to itself to read how tall it gets.
 */
const StageHeights = memo(
  forwardRef<HTMLDivElement, { def: InteractiveDefinition; spec: ModuleSpec }>(function StageHeights({ def, spec }, ref) {
    const target = spec.stage3Prediction.target;
    const stack = (controls: ControlDef[], values: Values) => {
      const own = controls.filter((c) => def.ownsBelow?.(c.variableName, spec));
      return (
        <div>
          {own.length > 0 && (
            <div data-own className="pt-4 short:pt-2">
              <ControlStack controls={own} values={values} onChange={ignore} />
            </div>
          )}
          <ControlStack controls={splitControls(def, controls).free} values={values} onChange={ignore} />
        </div>
      );
    };
    return (
      <div ref={ref} aria-hidden className="relative h-0 shrink-0 overflow-hidden" style={{ display: "none", visibility: "hidden" }}>
        {stack(exploreControls(spec), def.initialValues(spec, 2, target))}
        {stack(def.predictionControls(spec, target), def.initialValues(spec, 3, target))}
        {(spec.practice?.items ?? [])
          .filter((item) => item.fade !== "guided")
          .map((item, i) => (
            <Fragment key={i}>{stack(def.predictionControls(spec, item.target), practiceStart(def, spec, item))}</Fragment>
          ))}
        <Formula expression={spec.stage4Formalization.formalExpression} mapping={spec.stage4Formalization.colorMapping} />
      </div>
    );
  })
);

/**
 * Pinned action footer: one primary action in the same thumb spot, with any error set above it. Sticky,
 * so when zoomed text makes the scene taller than the screen the action stays and the scene scrolls.
 */
const ActionFooter = forwardRef<HTMLElement, { children: React.ReactNode; error?: string }>(function ActionFooter({ children, error }, ref) {
  return (
    <footer
      ref={ref}
      data-action
      className="sticky bottom-0 mt-auto flex flex-col gap-2 bg-gb-ground pb-[max(1rem,env(safe-area-inset-bottom))] pt-6 short:pb-[max(0.5rem,env(safe-area-inset-bottom))] short:pt-2"
    >
      {error && (
        <p className="text-sm font-semibold" role="alert" style={{ color: bandColor("red") }}>
          {error}
        </p>
      )}
      <div className="flex gap-[8px]">{children}</div>
    </footer>
  );
});

function lerpValues(from: Values, to: Values, t: number): Values {
  const out: Values = { ...to };
  for (const key of Object.keys(to)) {
    const a = from[key] ?? to[key]!;
    out[key] = a + (to[key]! - a) * t;
  }
  return out;
}

/** Seconds a guided demonstration takes to morph the line into place. */
const GUIDE_SECONDS = 3.5;
/** One quiet retry of Finish, then the learner gets a button instead of a long spinner. */
const FINISH_RETRY_DELAYS_MS = [1000];
/** A Finish still under way this long after the learner left: by now the chapter shows without it, so say why. */
const LEFT_SENDING_MS = 5000;

/**
 * The 4-stage lesson, then practice. With `sample` (the public sample lesson) nothing is read from or saved
 * to an account: `sample.onProgress` hears what would have been saved, and `sample.end` takes the place of the
 * closing message.
 */
export function LessonPlayer({
  module,
  onExit,
  onLeftUnsaved,
  sample,
}: {
  module: WireModule;
  onExit: () => void;
  /** The learner pressed Finish and left, and it is not saved: it waits on this device, or needs a new answer. */
  onLeftUnsaved?: (reason: "waiting" | "lost") => void;
  sample?: { end: React.ReactNode; onProgress: (input: { stage: ModuleStage; completed?: boolean }) => void };
}) {
  const { t } = useTranslation("learn");
  const { user } = useAuth();
  const userId = sample ? "" : (user?.id ?? "");
  const def = getInteractive(module.interactive);
  const spec = module.spec;
  const target = spec.stage3Prediction.target;
  const practiceItems = spec.practice?.items ?? [];

  // Resume where the learner left off, but never past the prediction gate without a stored
  // correct prediction (rows saved before the server enforced this can say stage 4). With one
  // stored the gate is passed: reloading right after the answer does not ask for it again.
  const saved = module.progress && !module.progress.completedAt ? module.progress : null;
  const resumeStage: ModuleStage = !saved ? 1 : saved.predictionCorrect > 0 ? 4 : (Math.min(saved.stage, 3) as ModuleStage);
  const [stage, setStage] = useState<ModuleStage>(resumeStage);
  /** Practice items done before this visit; null when practice has not been started. */
  const [resumed] = useState(() => (resumeStage === 4 ? practiceDone(userId, module.id, practiceItems.length) : null));
  /** Index of the current practice item, or null while still in the 4-stage lesson. */
  const [practice, setPractice] = useState<number | null>(resumed !== null && resumed < practiceItems.length ? resumed : null);
  /** Every item solved but the module not finished yet: Finish is all that is left. */
  const [practised, setPractised] = useState(resumed !== null && resumed >= practiceItems.length);
  const [values, setValues] = useState<Values>(() =>
    def && practice !== null ? practiceStart(def, spec, practiceItems[practice]!) : (def?.initialValues(spec, resumeStage, target) ?? {})
  );
  /**
   * What the learner has built on the board, by task ("lesson", or a practice item's index), for the tasks
   * answered that way. The board owns it; here it outlives the stage, so a look back at Explore loses nothing.
   */
  const [builds, setBuilds] = useState<Record<string, Build>>({});
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [touched, setTouched] = useState(false);
  const [changed, setChanged] = useState<{ name: string; tick: number } | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState(false);
  /** The server had no correct prediction on record when finishing: predict again. */
  const [predictionLost, setPredictionLost] = useState(false);
  const [done, setDone] = useState(false);
  /** Explore has been worked through: coming back to it from Predict asks for nothing again. */
  const [explored, setExplored] = useState(resumeStage >= 3);
  /** Explore opens with one control, the other held still, when the lesson has such a first step. */
  const [alone, setAlone] = useState(!!spec.stage2Exploration.first);
  /** Predictions committed on this module. */
  const attempts = useRef(module.progress?.predictionAttempts ?? 0);
  /** Where the last press of Finish stands. A learner who leaves before it is saved is told, once. */
  const finishState = useRef<"idle" | "sending" | "failed">("idle");
  const telling = useRef<ReturnType<typeof setTimeout>>();
  const sayUnsaved = useRef(onLeftUnsaved);
  sayUnsaved.current = onLeftUnsaved;
  useEffect(() => {
    return () => {
      if (finishState.current === "failed") sayUnsaved.current?.("waiting");
      else if (finishState.current === "sending") telling.current = setTimeout(() => settleLeft("waiting"), LEFT_SENDING_MS);
    };
  }, []);
  /** Finish ended, or took too long, after the learner left. */
  const settleLeft = (unsaved?: "waiting" | "lost") => {
    if (telling.current === undefined) return;
    clearTimeout(telling.current);
    telling.current = undefined;
    if (unsaved) sayUnsaved.current?.(unsaved);
  };
  const reducedMotion = usePrefersReducedMotion();
  const { soundOn, toggleSound } = useLessonFeedback({ account: !sample });
  const sound = { on: soundOn, toggle: toggleSound };
  const boardRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const heightsRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<SVGSVGElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const run = useBoardRun();
  /** The verdict as far as the learner may know it: none while the board is still playing their answer. */
  const told = run.running ? null : verdict;
  useEffect(() => {
    if (!done) return;
    cue("complete");
    burstFrom(doneRef.current, { colors: ["red", "amber", "emerald", "blue"], count: 18 });
  }, [done]);

  const item = practice !== null ? practiceItems[practice] : undefined;
  const goal = item ? item.target : target;
  const task = String(practice ?? "lesson");
  const buildGate = def?.build?.asked(spec, goal) ? def.build : undefined;
  const bare = useMemo(() => buildGate?.start(spec, goal), [buildGate, spec, goal]);
  const built = buildGate && (builds[task] ?? bare);
  /** Nothing on the board yet but what the task put there: there is no answer to power. */
  const unbuilt = !!built && JSON.stringify(built) === JSON.stringify(bare);
  // Ori is still through the opening and until an answer is in; the public sample has no account to ask.
  const exploring = !item && stage === 2;
  const ori = !sample && (
    <OriPerch
      className="ml-auto [--ori-from:40px] [--ori-to:96px]"
      thinking={!done && !told && !exploring && (!!item || stage !== 4)}
      outcome={done ? "done" : told && (told.correct ? "correct" : "miss")}
      answer={done ? undefined : t(exploring ? "ori.explore" : told && !told.correct ? "ori.miss" : "ori.next")}
    />
  );
  useBoardFit(boardRef, footerRef, `${practice ?? ""}:${stage}:${done}`, { below: controlsRef, tallest: heightsRef });
  const texts = useMemo(() => lessonTexts(spec, t("practice.correct")), [spec, t]);
  // A lesson worked on before has shown its opening already: it still plays, but holds nobody back.
  const seen = module.progress !== null;
  const opening = useDemo(stage === 1 && practice === null, spec.stage1Anchoring.durationSeconds, "opening", { view: boardRef, seen, still: seen });
  const repeated = module.progress?.completedAt != null;
  const guide = useDemo(item?.fade === "guided", GUIDE_SECONDS, practice ?? -1, { view: boardRef, seen: repeated, still: repeated });

  // The primary button keeps its place while its action changes: what it does now, in one word each.
  const tap = useTapGuard([stage, alone, practice, done, !!told?.correct, opening.stepping || guide.stepping].join());

  const stageLabels = useMemo(() => {
    const base = [t("stage.anchor"), t("stage.explore"), t("stage.predict"), t("stage.formalize")];
    return practiceItems.length > 0 ? [...base, t("stage.practice")] : base;
  }, [t, practiceItems.length]);

  const onSampleProgress = sample?.onProgress;
  // Kept on this device first, then sent. A save carries everything the server has not confirmed yet, so a
  // lost answer goes out again with the next stage, with Finish itself, or when the app is next opened.
  const save = useCallback(
    async (input: UnsavedProgress, retryDelaysMs?: number[]) => {
      if (onSampleProgress) return onSampleProgress(input);
      keepProgress(userId, module.id, input);
      await withRetry(() => learningApi.sendProgress(userId, module.id), retryDelaysMs);
    },
    [userId, module.id, onSampleProgress]
  );

  // Progress updates ride out short outages on their own.
  const track = useCallback((input: UnsavedProgress) => void save(input).catch(() => {}), [save]);

  const resetInteraction = () => {
    run.cancel();
    setVerdict(null);
    setTouched(false);
    setChanged(null);
  };

  const goTo = (next: ModuleStage) => {
    setStage(next);
    setValues(def?.initialValues(spec, next, target) ?? {});
    resetInteraction();
    if (next >= 3) setExplored(true);
    if (next > stage) track({ stage: next }); // The server keeps the highest stage reached.
  };

  /** For a button that its own press takes away: hand the keyboard to the primary action. */
  const focusPrimary = () =>
    requestAnimationFrame(() => footerRef.current?.querySelector<HTMLButtonElement>("button:last-of-type")?.focus());

  /** From the one control to both, with the board as the learner left it. Trying more is up to them. */
  const exploreTogether = () => {
    setAlone(false);
    setExplored(true);
    resetInteraction();
  };

  /** Back from the gate to the controls. Attempts already made stay counted. */
  const exploreAgain = () => {
    goTo(2);
    setAlone(false);
    setPredictionLost(false);
    focusPrimary();
  };

  /** Replay, once there is something to show again: not on the first still frame. */
  const replayButton = (demo: Demo) =>
    !(demo.stepping && demo.t === 0) && (
      <SecondaryButton
        onClick={() => {
          demo.replay();
          if (reducedMotion) focusPrimary();
        }}
        aria-label={t("lesson.replay")}
        title={t("lesson.replay")}
        className="w-[48px] shrink-0 px-0"
      >
        <RotateCcw className="h-5 w-5" />
      </SecondaryButton>
    );

  const rememberPractice = (done: number | null) => {
    if (userId && !module.progress?.completedAt) savePracticeDone(userId, module.id, done);
  };

  const startPractice = (index: number) => {
    setPractice(index);
    rememberPractice(index);
    setValues(def ? practiceStart(def, spec, practiceItems[index]!) : {});
    resetInteraction();
  };

  const onControl = (name: string, v: number | undefined) => {
    const sound = v === undefined ? "place" : def?.cue?.(name, v, values, spec, practice !== null ? 3 : stage);
    if (sound) cue(sound);
    run.cancel();
    setValues((prev) => withValue(prev, name, v));
    setTouched(true);
    setVerdict(null);
    setChanged((c) => ({ name, tick: (c?.tick ?? 0) + 1 }));
  };

  const onClear = (name: string) => onControl(name, undefined);

  const onBuild = (next: Build) => {
    cue("place");
    run.cancel();
    setBuilds((prev) => ({ ...prev, [task]: next }));
    setTouched(true);
    setVerdict(null);
  };
  /** The learner's build, for the board: theirs to change until it runs or has passed. */
  const buildAnswer = built && { value: built, onChange: (item || stage === 3) && !run.running && !told?.correct ? onBuild : undefined };
  const commitLabel = buildGate ? t(told ? "lesson.powerAgain" : "lesson.power") : t(told ? "lesson.checkAgain" : "lesson.check");

  const check = () => {
    if (!def) return;
    const result = buildGate && built ? buildGate.evaluate(built, goal, spec) : def.evaluate(values, goal, spec.stage3Prediction.tolerance, spec);
    setVerdict(result);
    // The run cue answers the commit; everything that says how it went waits for the board's reveal to end.
    const reveal = reducedMotion ? 0 : (def.revealMs?.(goal, spec) ?? 0);
    if (reveal > 0) cue("run");
    run.start(reveal, () => {
      cue(result.correct ? "correct" : "miss");
      if (result.correct) {
        // A board may mark where its confirmation happens (the box that took the value) with data-burst.
        const origin = boardRef.current?.querySelector("[data-burst]");
        const picked = controlsRef.current?.querySelector('[role="radio"][aria-checked="true"]');
        burstFrom(origin ?? picked ?? boardRef.current);
      }
    });
    setTouched(false);
    setPredictionLost(false);
    if (!item) {
      attempts.current++;
      track({ stage: 3, predictionAttempt: { correct: result.correct, number: attempts.current } });
    } else if (result.correct && practice !== null) {
      rememberPractice(practice + 1);
    }
  };

  const finish = async () => {
    run.cancel();
    setFinishing(true);
    setFinishError(false);
    finishState.current = "sending";
    try {
      // An answer still waiting travels together with the completion.
      await save({ stage: 4, completed: true }, FINISH_RETRY_DELAYS_MS);
      finishState.current = "idle";
      settleLeft();
      rememberPractice(null);
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === "LEARNING_INVALID") {
        // The server has no correct prediction and neither do we: go back to the gate rather
        // than leaving a Finish button that can never succeed.
        finishState.current = "idle";
        settleLeft("lost");
        setPractice(null);
        setPractised(false);
        rememberPractice(null);
        goTo(3);
        setPredictionLost(true);
      } else {
        finishState.current = "failed";
        settleLeft("waiting");
        setFinishError(true);
      }
    } finally {
      setFinishing(false);
    }
  };

  const nextPractice = () => {
    if (practice === null) return;
    if (practice + 1 < practiceItems.length) startPractice(practice + 1);
    else void finish();
  };

  if (!def) {
    return (
      <Shell onClose={onExit}>
        <div data-alone className="flex flex-1 flex-col justify-center gap-4">
          <h1 className="text-display text-balance">{t("lesson.error.unsupported.title")}</h1>
          <p className="text-gb-mute">{t("lesson.error.unsupported.body")}</p>
          <PrimaryButton onClick={onExit}>{t("lesson.backToTrack")}</PrimaryButton>
        </div>
      </Shell>
    );
  }

  if (done) {
    return (
      <Shell onClose={onExit} ori={ori}>
        <ParticleLayer />
        <div data-alone className="flex flex-1 flex-col justify-center gap-6">
          <svg ref={doneRef} viewBox="0 0 120 40" className="h-10 w-32" aria-hidden>
            <polyline points="8,32 44,8 80,32 112,8" fill="none" stroke="var(--color-gb-ink)" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
            {[8, 44, 80, 112].map((x, i) => (
              <circle key={x} cx={x} cy={i % 2 ? 8 : 32} r={5} fill="var(--color-gb-ink)" />
            ))}
          </svg>
          {sample?.end ?? (
            <>
              <div className="flex flex-col gap-2">
                <h1 className="text-display text-balance">{t("lesson.done.title")}</h1>
                <p className="text-base text-gb-mute">{t("lesson.done.body", { title: module.title })}</p>
              </div>
              <PrimaryButton onClick={tap(onExit)}>{t("lesson.backToTrack")}</PrimaryButton>
            </>
          )}
        </div>
      </Shell>
    );
  }

  const Board = def.Board;
  const s3 = spec.stage3Prediction;
  const missed = told !== null && !told.correct;
  /** Check, while the board plays the answer: off, but it keeps the focus. */
  const checking = run.running ? { "aria-disabled": true, onClick: ignore } : undefined;
  const lockedPick = run.running ? "[&_[aria-checked=true]:disabled]:opacity-100" : "";

  // ── Practice phase (faded worked examples) ──────────────────────────────
  if (item && practice !== null) {
    const guided = item.fade === "guided";
    const shown = guided ? lerpValues(practiceStart(def, spec, item), def.solve(item.target, spec), guide.t) : values;
    const last = practice + 1 === practiceItems.length;
    const prompt = guided
      ? item.prompt
      : told
        ? told.correct
          ? t("practice.correct")
          : diagnosis(s3.adaptiveFeedback, told)
        : item.prompt;
    const practiceActive = !guided && !told?.correct;
    const practiceControls = def.predictionControls(spec, item.target);
    const practiceSplit = splitControls(def, practiceControls);
    const fixed = run.running ? practiceControls.map((c) => c.variableName) : item.presetControls;

    return (
      <Shell
        onClose={onExit}
        title={module.title}
        ori={ori}
        sound={sound}
        rail={
          <StageRail
            stage={5}
            labels={[...stageLabels.slice(0, 4), `${t("stage.practice")} ${practice + 1}/${practiceItems.length}`]}
          />
        }
      >
        <ScenePrompt
          text={prompt}
          ours={!guided && !!told?.correct}
          scene={`practice ${practice}`}
          lesson={texts}
          swaps={guided ? [] : [item.prompt, t("practice.correct"), ...allDiagnoses(s3.adaptiveFeedback)]}
          miss={missed}
        />

        <ParticleLayer />
        <BoardPanel className="mt-4 short:mt-1 short:p-1">
          <div ref={boardRef} className="mx-auto">
          <Board
            spec={spec}
            stage={3}
            values={shown}
            target={item.target}
            verdict={verdict}
            anchorT={1}
            changed={changed}
            guide={guided ? guide.t : null}
            build={guided ? undefined : buildAnswer}
            input={practiceActive ? { controls: practiceControls, onChange: onControl, onClear, locked: fixed, given: item.presetControls } : undefined}
          />
          </div>
        </BoardPanel>

        <div className={`mt-4 short:mt-2 ${lockedPick}`} ref={controlsRef}>
          {practiceActive && practiceSplit.free.length > 0 && (
            <ControlStack
              controls={practiceSplit.free}
              values={values}
              onChange={onControl}
              onClear={onClear}
              locked={item.presetControls}
              disabled={run.running}
            />
          )}
        </div>
        <StageHeights ref={heightsRef} def={def} spec={spec} />

        {/* One primary button in one slot across states, so it keeps keyboard focus as its label changes */}
        <ActionFooter ref={footerRef} error={finishError ? t("lesson.finishError") : undefined}>
          {guided && replayButton(guide)}
          {guided ? (
            <PrimaryButton disabled={!guide.stepping && !guide.watched} onClick={tap(guide.stepping ? guide.next : nextPractice)}>
              {t(guide.stepping ? "lesson.nextStep" : "lesson.continue")}
            </PrimaryButton>
          ) : told?.correct ? (
            <PrimaryButton onClick={tap(nextPractice)} disabled={finishing}>
              {finishing ? <Spinner /> : !last ? t("practice.next") : finishError ? t("lesson.retryFinish") : t("lesson.finish")}
            </PrimaryButton>
          ) : (
            <PrimaryButton disabled={(told !== null && !touched) || unbuilt || unanswered(practiceControls, values)} onClick={tap(check)} {...checking}>
              {commitLabel}
            </PrimaryButton>
          )}
        </ActionFooter>
      </Shell>
    );
  }

  // ── The 4-stage lesson ──────────────────────────────────────────────────
  const prompt =
    stage === 1
      ? spec.stage1Anchoring.caption
      : stage === 2
        ? ((alone && spec.stage2Exploration.first?.prompt) || spec.stage2Exploration.prompt)
        : stage === 3
          ? told
            ? told.correct
              ? s3.adaptiveFeedback.onSuccess
              : diagnosis(s3.adaptiveFeedback, told)
            : s3.challengePrompt
          : spec.stage4Formalization.caption;

  const controls =
    stage === 2
      ? exploreControls(spec, alone)
      : stage === 3
        ? def.predictionControls(spec, target)
        : [];
  const controlsActive = controls.length > 0 && !(stage === 3 && told?.correct);
  const { free } = splitControls(def, controls);

  const action: { label: React.ReactNode; onClick: () => void; disabled?: boolean } =
    stage === 1
      ? opening.stepping
        ? { label: t("lesson.nextStep"), onClick: opening.next }
        : { label: t("lesson.continue"), onClick: () => goTo(2), disabled: !opening.watched }
      : stage === 2
        ? {
            label: touched || explored ? t("lesson.continue") : t("lesson.tryControls"),
            onClick: alone ? exploreTogether : () => goTo(3),
            disabled: !touched && !explored,
          }
        : stage === 3
          ? told?.correct
            ? { label: t("lesson.continue"), onClick: () => goTo(4) }
            : {
                label: commitLabel,
                onClick: check,
                disabled: (told !== null && !touched) || unbuilt || unanswered(controls, values),
              }
          : practiceItems.length > 0 && !practised
            ? { label: t("practice.start"), onClick: () => startPractice(0) }
            : {
                label: finishing ? <Spinner /> : finishError ? t("lesson.retryFinish") : t("lesson.finish"),
                onClick: () => void finish(),
                disabled: finishing,
              };

  return (
    <Shell onClose={onExit} title={module.title} ori={ori} sound={sound} rail={<StageRail stage={stage} labels={stageLabels} />}>
      <ParticleLayer />
      <ScenePrompt
        text={prompt}
        scene={stage}
        lesson={texts}
        swaps={stage === 3 ? [s3.challengePrompt, s3.adaptiveFeedback.onSuccess, ...allDiagnoses(s3.adaptiveFeedback)] : []}
        miss={stage === 3 && missed}
      />

      <BoardPanel className="mt-4 short:mt-1 short:p-1">
        <div ref={boardRef} className="mx-auto">
        <Board
          spec={spec}
          stage={stage}
          values={values}
          target={target}
          verdict={stage === 3 ? verdict : null}
          anchorT={opening.t}
          changed={changed}
          build={buildAnswer}
          input={controlsActive ? { controls, onChange: onControl, onClear, onExplore: () => setTouched(true), locked: run.running ? controls.map((c) => c.variableName) : undefined } : undefined}
        />
        </div>
      </BoardPanel>

      <div className={`mt-4 flex flex-col gap-4 short:mt-2 ${lockedPick}`} ref={controlsRef}>
        {controlsActive && free.length > 0 && <ControlStack controls={free} values={values} onChange={onControl} onClear={onClear} disabled={run.running} />}
        {stage === 4 && (
          <Formula expression={spec.stage4Formalization.formalExpression} mapping={spec.stage4Formalization.colorMapping} />
        )}
      </div>

      <StageHeights ref={heightsRef} def={def} spec={spec} />

      {/* The action stays pinned to the bottom of the screen (thumb zone), same place on every stage.
          One primary button in one slot, so keyboard focus survives the stage change. */}
      <ActionFooter
        ref={footerRef}
        error={predictionLost ? t("lesson.predictionLost") : finishError ? t("lesson.finishError") : undefined}
      >
        {stage === 1 && replayButton(opening)}
        {stage === 3 && !told?.correct && (
          <SecondaryButton onClick={exploreAgain} aria-label={t("lesson.exploreAgain")} title={t("lesson.exploreAgain")} className="w-[48px] shrink-0 px-0">
            <ArrowLeft className="h-5 w-5" />
          </SecondaryButton>
        )}
        <PrimaryButton disabled={action.disabled} onClick={tap(action.onClick)} {...checking}>
          {action.label}
        </PrimaryButton>
      </ActionFooter>
    </Shell>
  );
}
