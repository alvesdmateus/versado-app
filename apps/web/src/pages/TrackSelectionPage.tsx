import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronRight } from "lucide-react";
import { cn } from "@versado/ui";
import type { TrackSummary } from "@versado/core";
import { CONTENT_LANG } from "@/lib/content-language";
import { learningApi } from "@/lib/learning-api";
import { profileApi } from "@/lib/profile-api";
import { lessonPath, trackPath } from "@/lib/learn-routes";
import { beginFirstRun, endFirstRun } from "@/lib/first-run";
import { withRetry } from "@/lib/retry";
import { useAuth } from "@/hooks/useAuth";
import { useOnReconnect } from "@/hooks/useOnReconnect";
import { useTrack } from "@/hooks/useTrack";
import { bandColor } from "@/components/learning/bands";
import { PrimaryButton, Spinner, TrackGlyph } from "@/components/learning/ui";

type Choice = TrackSummary | "flashcards";

/** Where a chosen track starts: its next lesson, opened directly. */
async function firstLessonPath(track: TrackSummary): Promise<string> {
  if (!track.nextModuleId) return trackPath(track.id);
  const detail = await learningApi.getTrack(track.id).catch(() => null);
  const lesson = detail?.modules.find((m) => m.id === track.nextModuleId);
  // Without its chapter the lesson still opens through the short URL, which redirects.
  return lesson ? lessonPath(lesson) : `/learn/${encodeURIComponent(track.nextModuleId)}`;
}

/**
 * The only stop between sign-up and the first lesson: one tap on a track saves it and opens its first
 * lesson. Flashcards stay reachable as a quiet link (the "custom" legacy mode).
 */
export function TrackSelectionPage() {
  const navigate = useNavigate();
  const { t } = useTranslation("learn");
  const { user } = useAuth();
  const { initFromPreferences } = useTrack();
  const [tracks, setTracks] = useState<TrackSummary[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  /** The learner's choice; it survives a failed save so they can retry it. */
  const [choice, setChoice] = useState<Choice | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoadFailed(false);
    learningApi
      .listTracks()
      .then((list) => alive && setTracks(list))
      .catch(() => alive && setLoadFailed(true));
    return () => {
      alive = false;
    };
  }, [reload]);
  useOnReconnect(() => setReload((n) => n + 1), loadFailed);

  const choose = async (next: Choice) => {
    if (saving) return;
    setChoice(next);
    setSaving(true);
    try {
      // One request: the track and the onboarding state are stored together or not at all.
      const save = withRetry(
        () =>
          profileApi.updatePreferences({
            activeTrackId: "custom",
            onboardingCompleted: true,
            ...(next === "flashcards" ? {} : { activeLearningTrackId: next.id }),
          }),
        [600]
      );
      const [, path] = await Promise.all([save, next === "flashcards" ? "/flashcards" : firstLessonPath(next)]);
      initFromPreferences("custom");
      if (next === "flashcards") {
        endFirstRun();
        navigate(path, { replace: true });
        return;
      }
      if (user) beginFirstRun(user.id);
      // Back from the lesson should reach the Learn hub, not this page or the sign-up form behind it.
      window.history.replaceState(window.history.state, "", "/");
      navigate(path);
    } catch {
      setSaving(false);
    }
  };

  const failed = choice !== null && !saving;
  const saveError = (name: string) => (
    <div className="flex flex-col gap-3 pb-4">
      <p role="alert" className="text-sm font-semibold text-band-red">
        {t("select.saveError", { name })}
      </p>
      <PrimaryButton onClick={() => choice && choose(choice)}>{t("home.error.retry")}</PrimaryButton>
    </div>
  );

  return (
    <main className="gb-surface min-h-dvh">
      {/* Gutters and glyphs are in px so a large text size gives its room to the words. */}
      <div className="mx-auto flex max-w-md flex-col px-[20px] pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))]">
        <h1 className="text-[28px] font-extrabold leading-[1.08] tracking-tight text-balance">{t("select.title")}</h1>
        <p className="mt-2 text-gb-mute">{t("select.body")}</p>

        {loadFailed ? (
          <section className="mt-6 flex flex-col gap-4 border-y border-gb-seam py-6" role="alert">
            <div>
              <h2 className="text-lg font-extrabold leading-tight">{t("hub.error.title")}</h2>
              <p className="mt-1 text-gb-mute">{t("home.error.body")}</p>
            </div>
            <PrimaryButton onClick={() => setReload((r) => r + 1)}>{t("home.error.retry")}</PrimaryButton>
          </section>
        ) : (
          <ul className="mt-6 flex flex-col divide-y divide-gb-seam border-y border-gb-seam">
            {tracks === null && (
              <li className="flex h-28 items-center justify-center">
                <Spinner />
              </li>
            )}
            {tracks?.map((track) => {
              const chosen = choice !== null && choice !== "flashcards" && choice.id === track.id;
              const open = chosen && failed;
              return (
                <li key={track.id} className={cn(open && "py-3")}>
                  <div className={cn(open && "rounded-[6px] border border-gb-ink bg-gb-panel px-[16px]")}>
                    <button
                      type="button"
                      aria-disabled={saving}
                      aria-busy={chosen && saving}
                      onClick={() => choose(track)}
                      className={cn(
                        "group flex w-full items-center gap-[16px] py-5 text-left transition-opacity",
                        saving && !chosen && "opacity-50"
                      )}
                    >
                      <TrackGlyph color={bandColor(track.colorToken)} className="h-[48px] w-[48px]" />
                      <span className="flex min-w-0 flex-1 flex-col gap-1 break-words">
                        <span lang={CONTENT_LANG} className="text-lg font-extrabold leading-tight group-hover:underline group-hover:underline-offset-4">
                          {track.title}
                        </span>
                        <span lang={CONTENT_LANG} className="text-sm text-gb-mute">{track.subtitle}</span>
                        <span className="text-xs font-semibold text-gb-mute">
                          {t("select.chapters", { count: track.chapterCount })} · {t("select.modules", { count: track.moduleCount })}
                        </span>
                      </span>
                      <span className="flex w-[20px] shrink-0 justify-center">
                        {chosen && saving ? (
                          <Spinner />
                        ) : (
                          <ChevronRight className="h-[20px] w-[20px] text-gb-mute transition-colors group-hover:text-gb-ink" aria-hidden />
                        )}
                      </span>
                    </button>
                    {open && saveError(track.title)}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-4 text-sm text-gb-mute">{t("select.language")}</p>

        <button
          type="button"
          aria-disabled={saving}
          aria-busy={choice === "flashcards" && saving}
          onClick={() => choose("flashcards")}
          className="mt-2 flex min-h-11 items-center gap-2 self-start text-left text-sm font-semibold text-gb-mute underline-offset-4 hover:text-gb-ink hover:underline"
        >
          {t("select.flashcards")}
          {choice === "flashcards" && saving && <Spinner />}
        </button>
        {choice === "flashcards" && failed && saveError(t("nav.flashcards"))}
      </div>
    </main>
  );
}
