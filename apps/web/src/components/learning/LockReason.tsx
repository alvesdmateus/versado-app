import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import type { WireChapter, WireModule } from "@/lib/learning-api";
import { lessonPath } from "@/lib/learn-routes";
import { listOf } from "./session";

/**
 * Says what opens a locked lesson or chapter, from the lessons it really waits for. Names their
 * chapter when it is another one, and links there when that lesson is open and the page does not
 * already offer it as the next action.
 */
export function LockReason({
  openers,
  chapters,
  chapterId,
  nextId,
}: {
  openers: WireModule[];
  chapters: WireChapter[];
  /** The chapter the locked thing belongs to. */
  chapterId: string;
  /** The lesson the page's main button opens. */
  nextId: string | null;
}) {
  const { t, i18n } = useTranslation("learn");
  const first = openers[0];
  if (!first) return <p className="text-hint text-gb-mute">{t("path.opensLater")}</p>;

  const lessons = listOf(openers.map((m) => t("path.lessonName", { title: m.title })), i18n.language);
  const elsewhere = first.chapterId !== chapterId && openers.every((m) => m.chapterId === first.chapterId);
  const chapter = elsewhere ? chapters.find((c) => c.id === first.chapterId)?.title : undefined;
  const reachable = openers.find((m) => m.progressStatus !== "locked" && m.id !== nextId);

  return (
    <div className="text-hint">
      <p className="font-semibold text-gb-ink">
        {chapter ? t("path.opensAfterIn", { lessons, chapter }) : t("path.opensAfter", { lessons })}
      </p>
      {reachable && (
        <Link
          to={lessonPath(reachable)}
          className="inline-flex min-h-11 items-center font-semibold text-gb-mute underline underline-offset-4 hover:text-gb-ink"
        >
          {t("path.goTo", { title: reachable.title })}
        </Link>
      )}
    </div>
  );
}
