import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Logo } from "@versado/ui";
import type { WireModule } from "@/lib/learning-api";
import { ProgressRail } from "./ui";

/** One short Learn session. Not the flashcard goal in Profile, which counts cards and is the learner's to set. */
export const SESSION_MINUTES = 15;

const isToday = (iso: string | null | undefined) => !!iso && new Date(iso).toDateString() === new Date().toDateString();

/** Estimated minutes spent today: finished lessons at their length, and one minute per review check. */
export function minutesToday(modules: WireModule[]) {
  return {
    lessons: modules.filter((m) => isToday(m.progress?.completedAt)).reduce((sum, m) => sum + m.estimatedMinutes, 0),
    checks: modules.filter((m) => isToday(m.progress?.lastReviewedAt)).length,
  };
}

/** Today's estimate against one session, and what it is made of. `minutes` is null when a course could not be read. */
export function TodayMeter({ minutes }: { minutes: ReturnType<typeof minutesToday> | null }) {
  const { t } = useTranslation("learn");
  if (!minutes) return <p className="mt-2 text-sm text-gb-mute">{t("hub.todayUnknown")}</p>;
  const total = minutes.lessons + minutes.checks;
  return (
    <div className="mt-2">
      <p className="flex items-center gap-3 text-sm font-semibold">
        {t("hub.today", { minutes: total, total: SESSION_MINUTES })}
        <ProgressRail done={Math.min(total, SESSION_MINUTES)} total={SESSION_MINUTES} className="w-16 shrink-0" />
      </p>
      <p className="mt-1 text-xs text-gb-mute">{total > 0 ? t("hub.todaySplit", minutes) : t("hub.todayHow")}</p>
    </div>
  );
}

/** "Stage 2 of 4 · about 3 min": where a started lesson stands and its length, always worded as an estimate. */
export function lessonTime(lesson: WireModule, t: TFunction<"learn">) {
  const minutes = lesson.estimatedMinutes;
  return lesson.progressStatus === "in_progress" && lesson.progress
    ? t("path.stageOf", { stage: lesson.progress.stage, minutes })
    : t("path.minutes", { minutes });
}

/** The one word that opens an unfinished lesson, on every Learn page. A finished one says Replay. */
export const startLabel = (lesson: WireModule, t: TFunction<"learn">) =>
  lesson.progressStatus === "in_progress" ? t("path.continue") : t("path.start");

/** "A, B and C" in the UI language. */
export const listOf = (items: string[], lang: string) => new Intl.ListFormat(lang, { type: "conjunction" }).format(items);

/** The skill-track header: the wordmark over a seam. */
export function LearnHeader() {
  return (
    <header className="mx-auto flex h-14 max-w-xl items-center border-b border-gb-seam px-5">
      <span className="flex items-center gap-2 text-[19px] font-extrabold tracking-tight">
        <Logo size="xs" />
        Versado
      </span>
    </header>
  );
}
