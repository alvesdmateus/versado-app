import { Link, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronRight } from "lucide-react";
import { cn } from "@versado/ui";
import { CONTENT_LANG } from "@/lib/content-language";
import type { WireChapter, WireModule } from "@/lib/learning-api";
import { chapterPath } from "@/lib/learn-routes";
import { chapterOpeners } from "@/lib/unlocks";
import { useContinueLesson } from "@/hooks/useOpenLesson";
import { useTrackData } from "@/hooks/useTrackData";
import { usePreloadLesson } from "@/components/learning/lesson-file";
import { lessonTime, startLabel } from "@/components/learning/session";
import { BackLink, ErrorBlock, LearnPage, LoadingBlock, MetaLine, MissingBlock } from "@/components/learning/page-kit";
import { LockReason } from "@/components/learning/LockReason";
import { hasThumbnail } from "@/components/learning/thumbnails";
import { LessonThumbnail } from "@/components/learning/LessonThumbnail";
import { PegDivider, PrimaryButton, ProgressCaption, ProgressRail } from "@/components/learning/ui";

/** A course: its chapters in order, each under its own divider; the current one opens into Continue. */
export function TrackPage() {
  const { trackId } = useParams();
  const { t } = useTranslation("learn");
  const { state, retry } = useTrackData(trackId);

  return (
    <LearnPage>
      {state.kind === "loading" && <LoadingBlock />}
      {state.kind === "error" && <ErrorBlock title={t("home.error.title")} onRetry={retry} />}
      {state.kind === "missing" && (
        <MissingBlock title={t("track.missing.title")} body={t("track.missing.body")} back="/" backLabel={t("hub.allTracks")} />
      )}

      {state.kind === "ready" && (
        <>
          <section className="px-5 pb-6 pt-4">
            <BackLink to="/">{t("hub.allTracks")}</BackLink>
            <h1 lang={CONTENT_LANG} className="text-display text-balance wrap-break-word @max-[14rem]:hyphens-auto">{state.track.title}</h1>
            <MetaLine
              parts={[t(`domain.${state.track.domain}`), t("home.progress", { done: state.track.completedCount, total: state.track.moduleCount })]}
              dueUnknown={state.dueUnknown}
            />
          </section>

          {/* Side by side, chapters still read in course order: across, then down. */}
          <div className="grid grid-cols-1 gap-8 px-5 pb-28 @min-[44rem]:grid-cols-2">
            {state.chapters.map((chapter, i) => {
              const current = chapter.modules.some((m) => m.id === state.track.nextModuleId);
              const due = chapter.modules.filter((m) => state.dueIds.has(m.id)).length;
              return (
                <section key={chapter.id} className="flex min-w-0 flex-col gap-2" aria-labelledby={`chapter-${chapter.id}`}>
                  <PegDivider id={`chapter-${chapter.id}`} label={t("track.chapter", { n: i + 1 })} />
                  {current ? (
                    <ChapterContinue chapter={chapter} nextId={state.track.nextModuleId} due={due} readAt={state.readAt} />
                  ) : (
                    <ChapterRow chapter={chapter} due={due} course={state.modules} chapters={state.chapters} nextId={state.track.nextModuleId} />
                  )}
                </section>
              );
            })}
            {state.track.moduleCount > 0 && state.track.completedCount >= state.track.moduleCount && <p className="col-span-full text-sm text-gb-mute">{t("home.trackDone")}</p>}
          </div>
        </>
      )}
    </LearnPage>
  );
}

/** The chapter you are in: the next lesson and one action to carry on. */
function ChapterContinue({ chapter, nextId, due, readAt }: { chapter: WireChapter; nextId: string | null; due: number; readAt: number }) {
  const { t } = useTranslation("learn");
  const next = chapter.modules.find((m) => m.id === nextId);
  const { panel, moving, open } = useContinueLesson<HTMLDivElement>(next, readAt);
  usePreloadLesson();
  return (
    <div ref={panel} className="@container flex-1 rounded-[6px] border border-gb-ink bg-gb-panel px-4 pb-1 pt-4">
      <h3 className="text-lg font-extrabold leading-tight">
        <span lang={CONTENT_LANG}>{chapter.title}</span>
        <span className="sr-only"> {t("track.current")}</span>
      </h3>
      {next && (
        <div className="mt-2 flex items-center gap-3">
          {hasThumbnail(next.id) && <LessonThumbnail moduleId={next.id} className={cn("size-16 hidden shrink-0 @min-[13rem]:block", moving && "gb-lesson-board")} />}
          <div className="min-w-0 flex-1">
            <p lang={CONTENT_LANG} className="text-sm font-semibold">{next.title}</p>
            <p className="text-sm text-gb-mute">{lessonTime(next, t)}</p>
          </div>
        </div>
      )}
      {/* Same caption as the other chapter cards, so the rail is never the only cue (and screen readers get it) */}
      <ProgressCaption label={t("home.progress", { done: chapter.completedCount, total: chapter.moduleCount })} due={due} dueLabel={t("home.due", { count: due })} className="mt-4" />
      <ProgressRail done={chapter.completedCount} total={chapter.moduleCount} className="mt-2" />
      {next && (
        <PrimaryButton className="mt-4" onClick={open}>
          {startLabel(next, t)}
        </PrimaryButton>
      )}
      <Link
        to={chapterPath(chapter.trackId, chapter.id)}
        className="mt-1 flex min-h-11 items-center justify-center text-sm font-semibold text-gb-mute underline-offset-4 hover:text-gb-ink hover:underline"
      >
        {t("track.seeChapter")}
      </Link>
    </div>
  );
}

function ChapterRow({
  chapter,
  due,
  course,
  chapters,
  nextId,
}: {
  chapter: WireChapter;
  due: number;
  course: WireModule[];
  chapters: WireChapter[];
  nextId: string | null;
}) {
  const { t } = useTranslation("learn");
  const locked = chapter.modules.every((m) => m.progressStatus === "locked");
  const done = chapter.moduleCount > 0 && chapter.completedCount >= chapter.moduleCount;

  if (locked) {
    return (
      <div className="flex flex-1 flex-col gap-1 rounded-[6px] border border-gb-seam px-4 py-4">
        <h3 className="text-base font-extrabold leading-tight text-gb-mute">
          <span lang={CONTENT_LANG}>{chapter.title}</span>
          <span className="sr-only"> ({t("path.locked")})</span>
        </h3>
        {chapter.subtitle && <p lang={CONTENT_LANG} className="text-sm text-gb-mute">{chapter.subtitle}</p>}
        <LockReason openers={chapterOpeners(chapter, course)} chapters={chapters} chapterId={chapter.id} nextId={nextId} />
      </div>
    );
  }
  return (
    <Link
      to={chapterPath(chapter.trackId, chapter.id)}
      className="group flex flex-1 items-center gap-4 rounded-[6px] border border-gb-seam bg-gb-panel px-4 py-4 transition-colors duration-150 hover:border-gb-mute"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1 self-start">
        <h3 lang={CONTENT_LANG} className="text-base font-extrabold leading-tight group-hover:underline group-hover:underline-offset-4">{chapter.title}</h3>
        {chapter.subtitle && <span lang={CONTENT_LANG} className="text-sm text-gb-mute">{chapter.subtitle}</span>}
        <ProgressCaption
          label={done ? t("path.done") : t("home.progress", { done: chapter.completedCount, total: chapter.moduleCount })}
          due={due}
          dueLabel={t("home.due", { count: due })}
        />
        <ProgressRail done={chapter.completedCount} total={chapter.moduleCount} className="mt-1" />
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-gb-mute transition-colors group-hover:text-gb-ink" aria-hidden />
    </Link>
  );
}

