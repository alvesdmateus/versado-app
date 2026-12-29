import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Globe, Volume2, VolumeX } from "lucide-react";
import { cn, IconButton, Logo, Signature } from "@versado/ui";
import { useAuth } from "@/hooks/useAuth";
import { SUPPORTED_LANGUAGES } from "@/i18n/supported-languages";
import { profileApi } from "@/lib/profile-api";
import { cue, useLessonFeedback } from "@/components/learning/feedback";
import { useOri } from "@/components/ori";
import { PrimaryButton } from "@/components/learning/ui";
import { Greeting } from "@/components/onboarding/Greeting";
import { JumpBoard, LANDING, START } from "@/components/onboarding/JumpBoard";
import "@/components/onboarding/guide.css";

const STAGES = ["welcome", "explore", "predict", "reveal"] as const;
type Stage = (typeof STAGES)[number];

/** Where a reload left off. Kept for this tab only; without storage the guide starts over. */
function readStage(key: string): Stage {
  try {
    const saved = sessionStorage.getItem(key);
    return STAGES.find((s) => s === saved) ?? "welcome";
  } catch {
    return "welcome";
  }
}

function writeStage(key: string, stage: Stage | null) {
  try {
    if (stage) sessionStorage.setItem(key, stage);
    else sessionStorage.removeItem(key);
  } catch {
    // storage blocked: nothing to remember
  }
}

/**
 * The first run: Ori, the paper swallow, teaches one prediction on a number line, then hands over to
 * `/select-track`, which saves the track and opens its first lesson. Skippable at any step.
 * `?replay=1` (Profile) runs it again and returns there without touching the learner's track.
 */
export function OnboardingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const replay = params.get("replay") === "1";
  const { t, i18n } = useTranslation("onboarding");
  const { soundOn, toggleSound } = useLessonFeedback();
  const ori = useOri();
  const key = `versado:guide:${user?.id}`;
  const [stage, setStage] = useState<Stage>(() => (replay ? "welcome" : readStage(key)));
  const [position, setPosition] = useState(1);
  const [guess, setGuess] = useState<number | null>(null);
  const [missed, setMissed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const index = STAGES.indexOf(stage);
  const step = t("stepOf", { current: index + 1, total: STAGES.length });
  const atTarget = position === START;

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    if (!replay) writeStage(key, stage);
  }, [key, stage, replay]);

  const go = (next: Stage) => {
    setStage(next);
    setMissed(false);
    setGuess(null);
  };

  const leave = () => {
    if (!replay) writeStage(key, null);
    navigate(replay ? "/profile" : "/select-track", { replace: true });
  };

  const advance = () => {
    if (stage === "welcome") go("explore");
    else if (stage === "explore") go("predict");
    else if (stage === "reveal") leave();
    else if (guess === LANDING) {
      cue("correct");
      go("reveal");
    } else {
      cue("miss");
      setMissed(true);
    }
  };

  const move = (n: number) => {
    if (stage === "explore") {
      setPosition(n);
      // The learner moves Ori, so the way is his wings; the peg he was sent to answers with its own snap.
      const arrived = n === START;
      if (arrived) cue("snap");
      else if (!ori?.speak("travel")) cue("place");
    } else {
      // No cue: Ori stays silent and still while the learner is choosing.
      setGuess(n);
      setMissed(false);
    }
  };

  const changeLanguage = (code: string) => {
    void i18n.changeLanguage(code);
    // The page already speaks it; a save that fails can be repeated from Profile.
    profileApi.updatePreferences({ nativeLanguage: code }).catch(() => {});
  };

  const disabled = (stage === "explore" && !atTarget) || (stage === "predict" && (guess === null || missed));
  const hint =
    missed && guess !== null
      ? t(guess < LANDING ? "guide.short" : "guide.far", { count: Math.abs(LANDING - guess) })
      : stage === "explore" && atTarget
        ? t("guide.arrived")
        : t(`guide.${stage}.body`);

  return (
    <main className="gb-surface" lang={i18n.resolvedLanguage}>
      <div className="ori-shell">
        <header className="@container flex min-h-16 flex-wrap items-center gap-2">
          {index > 0 && (
            <IconButton className="-ml-2" aria-label={t("guide.back")} onClick={() => go(STAGES[index - 1]!)}>
              <ArrowLeft className="h-5 w-5" aria-hidden />
            </IconButton>
          )}
          {/* Beside a Back button the narrowest phones have no room for the name. */}
          <Signature className={cn(index > 0 && "@max-[18.5rem]:hidden")} />
          {index > 0 && <Logo size="nav" className="@min-[18.5rem]:hidden" />}
          <div className="flex-1" />
          {!replay && (
            <label className="ori-language relative flex h-11 items-center gap-1.5 rounded-control px-1 text-sm font-bold uppercase">
              <Globe size={17} aria-hidden />
              {i18n.resolvedLanguage}
              <ChevronDown size={14} aria-hidden />
              <select
                className="absolute inset-0 w-full cursor-pointer text-base opacity-0"
                aria-label={t("guide.language")}
                value={i18n.resolvedLanguage}
                onChange={(event) => changeLanguage(event.target.value)}
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <IconButton
            className="-mr-2"
            aria-label={t("learn:lesson.sound")}
            aria-pressed={soundOn}
            onClick={toggleSound}
          >
            {soundOn ? <Volume2 className="h-5 w-5" aria-hidden /> : <VolumeX className="h-5 w-5" aria-hidden />}
          </IconButton>
        </header>
        <div
          className="flex items-center gap-3"
          role="progressbar"
          aria-label={step}
          aria-valuetext={step}
          aria-valuemin={1}
          aria-valuenow={index + 1}
          aria-valuemax={STAGES.length}
        >
          <div className="flex h-2 flex-1 items-center gap-1">
            {STAGES.map((s, i) => (
              <span
                key={s}
                className={cn("flex-1 rounded-full", i === index ? "h-2" : "h-1", i <= index ? "bg-gb-ink" : "bg-gb-seam")}
              />
            ))}
          </div>
          <span className="text-xs font-semibold text-gb-mute">{step}</span>
        </div>

        <section className="ori-scene">
          {stage === "welcome" && <Greeting />}
          <div className="text-center">
            <h1 ref={heading} tabIndex={-1} className="text-balance font-extrabold">
              {t(`guide.${stage}.title`)}
            </h1>
            <p className={cn("ori-hint", missed ? "text-gb-ink" : "text-gb-mute")} role="status">
              {stage === "explore" && atTarget && <Check className="mr-1 inline" size={18} aria-hidden />}
              {hint}
            </p>
          </div>
          {stage !== "welcome" && (
            <JumpBoard stage={stage} position={position} guess={guess} missed={missed} onMove={move} />
          )}
          {stage === "reveal" && (
            <div className="ori-formula" dir="ltr">
              <span className="text-band-blue">{START}</span> +{" "}
              <span className="text-band-emerald">{LANDING - START}</span> = {LANDING}
            </div>
          )}
        </section>

        <footer className="mx-auto w-full max-w-sm">
          <PrimaryButton disabled={disabled} onClick={advance}>
            {stage === "reveal" && replay ? t("guide.finish") : t(`guide.${stage}.action`)}
            <ArrowRight size={18} aria-hidden />
          </PrimaryButton>
          {stage !== "reveal" && (
            <button
              type="button"
              className="mt-2 min-h-11 w-full text-sm font-semibold text-gb-mute hover:text-gb-ink"
              onClick={leave}
            >
              {t(replay ? "guide.finish" : "guide.skip")}
            </button>
          )}
        </footer>
      </div>
    </main>
  );
}
