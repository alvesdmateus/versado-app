import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronRight } from "lucide-react";
import { cn } from "@versado/ui";
import type { LearningDomain, TrackSummary } from "@versado/core";
import { CONTENT_LANG } from "@/lib/content-language";
import { learningApi, type WireChapter, type WireModule } from "@/lib/learning-api";
import { profileApi } from "@/lib/profile-api";
import { useFirstRun } from "@/lib/first-run";
import { useAuth } from "@/hooks/useAuth";
import { bandColor } from "@/components/learning/bands";
import { LessonThumbnail } from "@/components/learning/LessonThumbnail";
import { usePreloadLesson } from "@/components/learning/lesson-file";
import { ErrorBlock, LearnPage, LoadingBlock } from "@/components/learning/page-kit";
import { lessonTime, listOf, minutesToday, startLabel, TodayMeter } from "@/components/learning/session";
import { hasThumbnail } from "@/components/learning/thumbnails";
import { PegDivider, PrimaryButton, ProgressCaption, ProgressRail, TrackGlyph } from "@/components/learning/ui";
import { lessonPath, trackPath } from "@/lib/learn-routes";

/** Domains in the order the product introduces them; the ones without a track are named once, at the end. */
const DOMAINS: LearningDomain[] = ["mathematics", "software", "science", "engineering"];

type Detail = { modules: WireModule[]; chapters: WireChapter[] };
/** `due` is null, and a track is missing from `details`, when that part could not be loaded. */
type Loaded = { tracks: TrackSummary[]; details: Map<string, Detail>; activeId: string | null; due: number | null };
type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; data: Loaded };

/** Learn tab: the next lesson and its one action, the checks due, then the other tracks by domain. */
export function LearnHubPage() {
  const { t } = useTranslation("learn");
  const [state, setState] = useState<State>({ kind: "loading" });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    setState({ kind: "loading" });
    (async () => {
      const [tracks, prefs, due] = await Promise.all([
        learningApi.listTracks(),
        profileApi.getPreferences().catch(() => null),
        learningApi.listDueReviews().catch(() => null),
      ]);
      const loaded = await Promise.all(tracks.map((tr) => learningApi.getTrack(tr.id).catch(() => null)));
      const details = new Map<string, Detail>();
      loaded.forEach((d, i) => d && details.set(tracks[i]!.id, d));
      const activeId = tracks.find((tr) => tr.id === prefs?.activeLearningTrackId)?.id ?? null;
      if (alive) setState({ kind: "ready", data: { tracks, details, activeId, due: due?.length ?? null } });
    })().catch(() => alive && setState({ kind: "error" }));
    return () => {
      alive = false;
    };
  }, [reload]);

  return (
    <LearnPage ori={state.kind === "ready" ? t("ori.hub") : ""}>
      {state.kind === "loading" && <LoadingBlock />}
      {state.kind === "error" && <ErrorBlock title={t("hub.error.title")} onRetry={() => setReload((r) => r + 1)} />}
      {state.kind === "ready" && <HubContent data={state.data} />}
    </LearnPage>
  );
}

/** Opening a track makes it the one "Continue" returns to. */
const rememberTrack = (trackId: string) => {
  profileApi.updatePreferences({ activeLearningTrackId: trackId }).catch(() => {});
};

function HubContent({ data }: { data: Loaded }) {
  const { t, i18n } = useTranslation("learn");
  const { tracks, details, activeId, due } = data;
  const { user } = useAuth();
  const firstRun = useFirstRun(user?.id);
  usePreloadLesson();

  if (tracks.length === 0) {
    return (
      <section className="flex flex-col gap-3 px-5 py-10">
        <h1 className="text-display text-balance wrap-break-word @max-[14rem]:hyphens-auto">{t("home.empty.title")}</h1>
        <p className="text-gb-mute">{t("home.empty.body")}</p>
      </section>
    );
  }

  // The track to continue: the chosen one, else the first one already started.
  const current =
    tracks.find((tr) => tr.id === activeId) ?? tracks.find((tr) => tr.completedCount > 0 && tr.completedCount < tr.moduleCount) ?? null;
  // With no lesson left to open, the checks take the panel's button; otherwise they wait in a row under it.
  const reviewNext = !!due && !!current && !current.nextModuleId;
  const coming = DOMAINS.filter((domain) => !tracks.some((tr) => tr.domain === domain)).map((domain) => t(`domain.${domain}`));

  return (
    // Two columns read as one: what to do now, then everything else.
    <div className="grid grid-cols-1 gap-x-10 gap-y-8 px-5 pb-28 pt-6 @min-[44rem]:grid-cols-2">
      <div>
        <h1 className="text-display text-balance wrap-break-word @max-[14rem]:hyphens-auto">{t("hub.title")}</h1>
        {/* Minutes add up over every course, so one that did not load leaves the total unknown */}
        <TodayMeter minutes={details.size === tracks.length ? minutesToday([...details.values()].flatMap((d) => d.modules)) : null} />

        {current && <ContinuePanel track={current} detail={details.get(current.id)} due={reviewNext ? due : 0} />}
        {due === null ? (
          <p className="mt-4 text-sm text-gb-mute first-letter:uppercase">{t("home.dueUnknown")}</p>
        ) : (
          due > 0 && !reviewNext && <DueRow count={due} />
        )}
      </div>

      <div className="space-y-6">
        {DOMAINS.map((domain) => {
          const others = tracks.filter((tr) => tr.domain === domain && tr.id !== current?.id);
          return (
            others.length > 0 && (
              <section key={domain} aria-labelledby={`domain-${domain}`}>
                <PegDivider id={`domain-${domain}`} label={t(`domain.${domain}`)} />
                <ul className="mt-1 divide-y divide-gb-seam">
                  {others.map((track) => (
                    <li key={track.id}>
                      <TrackRow track={track} />
                    </li>
                  ))}
                </ul>
              </section>
            )
          );
        })}
        {coming.length > 0 && <p className="text-sm text-gb-mute">{t("hub.soon", { domains: listOf(coming, i18n.language) })}</p>}
        {/* During the first run the Flashcards tab is hidden, so this link is the way there. */}
        {firstRun && (
          <Link
            to="/flashcards"
            className="flex min-h-11 items-center text-sm font-semibold text-gb-mute underline-offset-4 hover:text-gb-ink hover:underline"
          >
            {t("select.flashcards")}
          </Link>
        )}
      </div>
    </div>
  );
}

/** The next lesson, where it sits, and the page's one action. `due` is set when that action is a review. */
function ContinuePanel({ track, detail, due }: { track: TrackSummary; detail: Detail | undefined; due: number }) {
  const { t } = useTranslation("learn");
  const navigate = useNavigate();
  const next = detail?.modules.find((m) => m.id === track.nextModuleId);
  const chapter = detail?.chapters.find((c) => c.id === next?.chapterId);
  return (
    <section aria-labelledby="hub-next" className="@container mt-6 rounded-panel border border-gb-ink bg-gb-panel px-4 pb-1 pt-4">
      <div className="flex items-start gap-3">
        {next && hasThumbnail(next.id) ? (
          <LessonThumbnail moduleId={next.id} className="size-16 hidden shrink-0 @min-[13rem]:block" />
        ) : (
          <TrackGlyph color={bandColor(track.colorToken)} className="h-10 w-10" />
        )}
        <div className="min-w-0 flex-1">
          <h2 id="hub-next" lang={CONTENT_LANG} className="text-lg font-extrabold leading-tight text-balance">
            {next?.title ?? track.title}
          </h2>
          {next && <p lang={CONTENT_LANG} className="mt-1 text-sm text-gb-mute">{[track.title, chapter?.title].filter(Boolean).join(" · ")}</p>}
          <p className="mt-1 text-sm text-gb-mute">
            {next ? lessonTime(next, t) : t(track.nextModuleId ? "hub.nextUnknown" : "home.trackDone")}
          </p>
        </div>
      </div>
      <TrackProgress track={track} className="mt-4" />
      {due > 0 ? (
        <PrimaryButton className="mt-4" onClick={() => navigate("/review")}>
          {t("path.reviewNow")} · {t("home.due", { count: due })}
        </PrimaryButton>
      ) : (
        <PrimaryButton
          className="mt-4"
          onClick={() => {
            rememberTrack(track.id);
            navigate(next ? lessonPath(next) : trackPath(track.id));
          }}
        >
          {next ? startLabel(next, t) : t("hub.openTrack")}
        </PrimaryButton>
      )}
      {next || due > 0 ? (
        <Link
          to={trackPath(track.id)}
          className="mt-1 flex min-h-11 items-center justify-center text-sm font-semibold text-gb-mute underline-offset-4 hover:text-gb-ink hover:underline"
        >
          {t("hub.seePath")}
        </Link>
      ) : (
        <div className="h-3" /> // The button already opens the track.
      )}
    </section>
  );
}

/** Checks due in every track, as Review mixes them: the path's dashed blue ring, and the way there. */
function DueRow({ count }: { count: number }) {
  const { t } = useTranslation("learn");
  return (
    <Link
      to="/review"
      className="group mt-4 flex items-center gap-3 rounded-panel border border-gb-seam px-4 py-3 transition-colors duration-150 hover:border-gb-mute"
    >
      <svg viewBox="0 0 40 40" className="h-10 w-10 shrink-0" aria-hidden>
        <circle cx={20} cy={20} r={15} fill="none" stroke={bandColor("blue")} strokeWidth={2} strokeDasharray="4 3" />
        <circle cx={20} cy={20} r={7} fill="var(--color-gb-ink)" />
      </svg>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-base font-bold text-band-blue group-hover:underline group-hover:underline-offset-4">{t("home.due", { count })}</span>
        <span className="text-hint text-gb-mute">{t("hub.dueHint")}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-gb-mute transition-colors group-hover:text-gb-ink" aria-hidden />
    </Link>
  );
}

function TrackRow({ track }: { track: TrackSummary }) {
  return (
    <Link to={trackPath(track.id)} onClick={() => rememberTrack(track.id)} className="group flex items-center gap-4 py-4">
      <TrackGlyph color={bandColor(track.colorToken)} className="h-10 w-10" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 lang={CONTENT_LANG} className="text-base font-extrabold leading-tight group-hover:underline group-hover:underline-offset-4">{track.title}</h3>
        <span lang={CONTENT_LANG} className="text-sm text-gb-mute">{track.subtitle}</span>
        <TrackProgress track={track} />
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-gb-mute transition-colors group-hover:text-gb-ink" aria-hidden />
    </Link>
  );
}

/** "3 of 39 modules" over its rail: the rail is never the only cue. */
function TrackProgress({ track, className }: { track: TrackSummary; className?: string }) {
  const { t } = useTranslation("learn");
  return (
    <span className={cn("block", className)}>
      <ProgressCaption label={t("home.progress", { done: track.completedCount, total: track.moduleCount })} />
      <ProgressRail done={track.completedCount} total={track.moduleCount} className="mt-2" />
    </span>
  );
}
