import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronRight } from "lucide-react";
import { lessonJustLeft } from "@/lib/last-lesson";
import { chapterPath, lessonPath, trackPath } from "@/lib/learn-routes";
import { useTrackData } from "@/hooks/useTrackData";
import { BackLink, ErrorBlock, LearnPage, LoadingBlock, MetaLine, MissingBlock } from "@/components/learning/page-kit";
import { PegPath } from "@/components/learning/PegPath";

/** One chapter of a course, drawn as a band across a peg board. */
export function ChapterPage() {
  const { trackId, chapterId } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation("learn");
  const { state, retry } = useTrackData(trackId);
  const [cameFrom, setCameFrom] = useState<string | null>(null);
  // Asked after the first render: the lesson being closed says so only then, still before the path has loaded.
  useEffect(() => setCameFrom(lessonJustLeft()), []);

  const index = state.kind === "ready" ? state.chapters.findIndex((c) => c.id === chapterId) : -1;
  const chapter = state.kind === "ready" ? state.chapters[index] : undefined;
  const nextChapter = state.kind === "ready" ? state.chapters[index + 1] : undefined;

  return (
    <LearnPage ori={state.kind === "ready" ? t("ori.chapter") : ""}>
      {state.kind === "loading" && <LoadingBlock />}
      {state.kind === "error" && <ErrorBlock title={t("home.error.title")} onRetry={retry} />}
      {state.kind === "missing" && (
        <MissingBlock title={t("track.missing.title")} body={t("track.missing.body")} back="/" backLabel={t("hub.allTracks")} />
      )}
      {state.kind === "ready" && !chapter && (
        <MissingBlock
          title={t("chapter.missing.title")}
          body={t("chapter.missing.body")}
          back={trackPath(state.track.id)}
          backLabel={state.track.title}
        />
      )}

      {state.kind === "ready" && chapter && (
        // With room for both, the chapter's name stays in view beside its path.
        <div className="grid grid-cols-1 gap-x-10 gap-y-4 px-5 pb-28 pt-4 @min-[44rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section className="@min-[44rem]:sticky @min-[44rem]:top-4 @min-[44rem]:self-start">
            <BackLink to={trackPath(state.track.id)}>{state.track.title}</BackLink>
            <h1 className="text-[28px] font-extrabold leading-[1.08] tracking-tight text-balance">{chapter.title}</h1>
            <MetaLine
              parts={[t("track.chapter", { n: index + 1 }), t("home.progress", { done: chapter.completedCount, total: chapter.moduleCount })]}
              dueUnknown={state.dueUnknown}
            />
            {chapter.subtitle && <p className="mt-3 text-sm text-gb-mute">{chapter.subtitle}</p>}
          </section>
          <section>
            <div className="overflow-hidden rounded-[6px] border border-gb-seam">
              <PegPath
                modules={chapter.modules}
                dueIds={state.dueIds}
                course={state.modules}
                chapters={state.chapters}
                returnTo={cameFrom}
                onContinue={(id) => {
                  const m = chapter.modules.find((x) => x.id === id);
                  if (m) navigate(lessonPath(m));
                }}
              />
            </div>
            {nextChapter && chapter.completedCount >= chapter.moduleCount && (
              <Link
                to={chapterPath(state.track.id, nextChapter.id)}
                className="group mt-5 flex items-center justify-between gap-4 border-y border-gb-seam py-4"
              >
                <span className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-gb-mute">{t("chapter.next")}</span>
                  <span className="text-base font-extrabold leading-tight group-hover:underline group-hover:underline-offset-4">
                    {nextChapter.title}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-gb-mute transition-colors group-hover:text-gb-ink" aria-hidden />
              </Link>
            )}
          </section>
        </div>
      )}
    </LearnPage>
  );
}
