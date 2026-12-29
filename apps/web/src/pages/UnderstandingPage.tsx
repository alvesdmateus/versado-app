import { Fragment, useEffect, useId, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@versado/ui";
import type { MasteryLevel } from "@versado/core";
import { CONTENT_LANG } from "@/lib/content-language";
import { relativeDay } from "@/lib/due-date";
import { learningApi, type Subject, type SubjectChapter, type SubjectLesson, type WireGroupMastery } from "@/lib/learning-api";
import { lessonPath } from "@/lib/learn-routes";
import { usePreloadLesson } from "@/components/learning/lesson-file";
import { BackLink, ErrorBlock, LearnPage, LoadingBlock } from "@/components/learning/page-kit";
import { DuePill, PrimaryButton } from "@/components/learning/ui";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; subjects: Subject[] };

/** Shaky lessons named at the top; the others are found in their chapters. */
const NAMED_FIRST = 5;

const opened = (lesson: SubjectLesson) => lesson.mastery.evidence !== "unopened";

/** How well the learner understands each subject, chapter and lesson, with what every score rests on. */
export function UnderstandingPage() {
  const { t } = useTranslation("understanding");
  const [state, setState] = useState<State>({ kind: "loading" });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    setState({ kind: "loading" });
    learningApi.getUnderstanding().then(
      (subjects) => alive && setState({ kind: "ready", subjects }),
      () => alive && setState({ kind: "error" })
    );
    return () => {
      alive = false;
    };
  }, [reload]);

  return (
    <LearnPage>
      {state.kind === "loading" && <LoadingBlock />}
      {state.kind === "error" && <ErrorBlock title={t("error")} onRetry={() => setReload((r) => r + 1)} />}
      {state.kind === "ready" && <Understanding subjects={state.subjects} />}
    </LearnPage>
  );
}

function Understanding({ subjects }: { subjects: Subject[] }) {
  const { t } = useTranslation("understanding");
  const navigate = useNavigate();
  usePreloadLesson();

  const begun = subjects.filter((s) => s.chapters.some((c) => c.lessons.some(opened)));
  const untouched = subjects.filter((s) => !begun.includes(s));
  const title = (text: string) => <h1 className="text-display text-balance wrap-break-word @max-[14rem]:hyphens-auto">{text}</h1>;

  if (begun.length === 0) {
    return (
      <section className="mx-auto flex max-w-xl flex-col gap-3 px-5 pb-28 pt-4">
        <BackLink to="/profile">{t("back")}</BackLink>
        {title(t("empty.title"))}
        <p className="text-gb-mute">{t("empty.body")}</p>
        <PrimaryButton className="mt-2" onClick={() => navigate("/")}>
          {t("empty.action")}
        </PrimaryButton>
      </section>
    );
  }

  const checked = begun.some((s) => s.mastery.checkedLessons > 0);
  const weak = begun
    .flatMap((s) => s.chapters.flatMap((c) => c.lessons.map((lesson) => ({ lesson, chapter: c.title }))))
    .filter(({ lesson }) => lesson.mastery.level === "weak")
    // The ones Review is waiting to ask about come first: that is the quickest way to make them firm.
    .sort((a, b) => Number(b.lesson.mastery.due) - Number(a.lesson.mastery.due) || a.lesson.mastery.score! - b.lesson.mastery.score!);

  return (
    <div className="grid grid-cols-1 gap-x-10 gap-y-8 px-5 pb-28 pt-4 @min-[44rem]:grid-cols-2">
      <div className="min-w-0">
        <BackLink to="/profile">{t("back")}</BackLink>
        {title(t("title"))}
        <p className="mt-2 text-gb-mute">{t("basis")}</p>
        {weak.length > 0 && (
          <section aria-labelledby="understanding-weak" className="mt-6 rounded-panel border border-gb-ink bg-gb-panel px-4 pt-4">
            <h2 id="understanding-weak" className="text-lg font-extrabold leading-tight">
              {t("weak.title")}
            </h2>
            <ul className="mt-1 divide-y divide-gb-seam">
              {weak.slice(0, NAMED_FIRST).map(({ lesson, chapter }) => (
                <li key={lesson.id}>
                  <LessonRow lesson={lesson} chapter={chapter} />
                </li>
              ))}
            </ul>
            {weak.length > NAMED_FIRST && <p className="border-t border-gb-seam py-3 text-sm text-gb-mute">{t("weak.more", { count: weak.length - NAMED_FIRST })}</p>}
          </section>
        )}
        {checked && weak.length === 0 && <p className="mt-4 text-sm text-gb-mute">{t("weak.none")}</p>}
      </div>

      <div className="flex min-w-0 flex-col gap-10">
        {begun.map((subject) => (
          <SubjectSection key={subject.id} subject={subject} />
        ))}
        {untouched.length > 0 && (
          <p className="text-sm text-gb-mute">
            {t("notStarted")} <span lang={CONTENT_LANG}>{untouched.map((s) => s.title).join(", ")}</span>
          </p>
        )}
      </div>
    </div>
  );
}

function SubjectSection({ subject }: { subject: Subject }) {
  const { t } = useTranslation("understanding");
  const id = useId();
  const begun = subject.chapters.filter((c) => c.lessons.some(opened));
  const rest = subject.chapters.length - begun.length;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} lang={CONTENT_LANG} className="mb-1 text-lg font-extrabold leading-tight wrap-break-word">
        {subject.title}
      </h2>
      <span className="flex flex-col gap-1">
        <Level level={subject.mastery.level} />
        <GroupEvidence mastery={subject.mastery} />
      </span>
      <ul className="mt-3 divide-y divide-gb-seam border-y border-gb-seam">
        {begun.map((chapter) => (
          <li key={chapter.id}>
            <ChapterRow chapter={chapter} />
          </li>
        ))}
      </ul>
      {rest > 0 && <p className="mt-3 text-sm text-gb-mute">{t("chaptersLeft", { count: rest })}</p>}
    </section>
  );
}

/** A chapter with its score; pressed, it shows the lessons the score comes from. */
function ChapterRow({ chapter }: { chapter: SubjectChapter }) {
  const { t } = useTranslation("understanding");
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();
  const lessons = chapter.lessons.filter(opened);
  const rest = chapter.lessons.length - lessons.length;
  return (
    <>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((o) => !o)}
        className="group flex w-full items-start gap-3 py-4 text-left"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span lang={CONTENT_LANG} className="text-base font-bold leading-tight wrap-break-word group-hover:underline group-hover:underline-offset-4">
            {chapter.title}
          </span>
          <Level level={chapter.mastery.level} />
          <GroupEvidence mastery={chapter.mastery} />
        </span>
        <ChevronDown className={cn("h-5 w-5 shrink-0 text-gb-mute transition-transform duration-200 ease-out motion-reduce:transition-none", isOpen && "rotate-180")} aria-hidden />
      </button>
      <div id={panelId} hidden={!isOpen} className="pb-4 pl-4 @max-[14rem]:pl-0">
        <ul className="divide-y divide-gb-seam border-t border-gb-seam">
          {lessons.map((lesson) => (
            <li key={lesson.id}>
              <LessonRow lesson={lesson} />
            </li>
          ))}
        </ul>
        {rest > 0 && <p className="border-t border-gb-seam pt-3 text-sm text-gb-mute">{t("lessonsLeft", { count: rest })}</p>}
      </div>
    </>
  );
}

/**
 * A lesson, what its score rests on, and the way to work on it: Review when a check is waiting, else the lesson.
 * Among the shaky ones (`chapter` given) it also says where it belongs and where the link leads.
 */
function LessonRow({ lesson, chapter }: { lesson: SubjectLesson; chapter?: string }) {
  const { t } = useTranslation(["understanding", "learn"]);
  const { due, level } = lesson.mastery;
  return (
    <Link to={due ? "/review" : lessonPath(lesson)} className="group flex items-center gap-3 py-3">
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span lang={CONTENT_LANG} className="text-base font-semibold leading-tight wrap-break-word group-hover:underline group-hover:underline-offset-4">
          {lesson.title}
        </span>
        {chapter ? <span lang={CONTENT_LANG} className="text-sm text-gb-mute">{chapter}</span> : <Level level={level} />}
        <LessonEvidence lesson={lesson} />
        {chapter ? (
          <span className="text-sm font-semibold">{t(due ? "action.review" : "action.replay")}</span>
        ) : (
          due && (
            <span>
              <DuePill>{t("learn:path.checkDue")}</DuePill>
            </span>
          )
        )}
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-gb-mute transition-colors group-hover:text-gb-ink @max-[14rem]:hidden" aria-hidden />
    </Link>
  );
}

function LessonEvidence({ lesson }: { lesson: SubjectLesson }) {
  const { t, i18n } = useTranslation("understanding");
  const { evidence, checks, missed, due, lastCheckAt, nextCheckAt } = lesson.mastery;
  const day = (iso: string) => relativeDay(iso, i18n.language);
  const text =
    evidence === "started"
      ? t("lesson.started")
      : evidence === "unchecked"
        ? due || !nextCheckAt
          ? t("lesson.firstCheckWaiting")
          : t("lesson.firstCheck", { when: day(nextCheckAt) })
        : missed
          ? t("lesson.missed", { when: day(lastCheckAt!) })
          : t("lesson.right", { count: checks, when: day(lastCheckAt!) });
  return <span className="text-sm tabular-nums text-gb-mute">{text}</span>;
}

/** What a chapter's or a subject's score rests on; without one, what is still missing for it. */
function GroupEvidence({ mastery }: { mastery: WireGroupMastery }) {
  const { t, i18n } = useTranslation("understanding");
  const { checks, checkedLessons, lessonCount, lastCheckAt, lessonsNeeded, weakLessons, level } = mastery;
  const parts = [
    ...(lastCheckAt
      ? [
          t("group.checks", { count: checks }),
          t("group.lessons", { done: checkedLessons, total: lessonCount }),
          t("group.last", { when: relativeDay(lastCheckAt, i18n.language) }),
        ]
      : []),
    ...(lessonsNeeded > 0 ? [t("group.needed", { count: lessonsNeeded })] : []),
    // Said only when the average hides it.
    ...(weakLessons > 0 && level !== "weak" ? [t("group.weak", { count: weakLessons })] : []),
  ];
  return (
    <span className="text-sm tabular-nums text-gb-mute">
      {/* Each fact stays in one piece while there is room for it on a line. */}
      {parts.map((part, i) => (
        <Fragment key={part}>
          <span className="inline-block">{i < parts.length - 1 ? `${part} ·` : part}</span>{" "}
        </Fragment>
      ))}
    </span>
  );
}

const LEVELS: MasteryLevel[] = ["weak", "growing", "solid"];
const PEGS = [6, 20, 34];

/** The score in a word, beside a band stretched over one, two or three pegs; bare pegs mean there is none yet. */
function Level({ level }: { level: MasteryLevel | null }) {
  const { t } = useTranslation("understanding");
  const reached = level ? LEVELS.indexOf(level) : -1;
  return (
    <span data-level={level ?? "none"} className={cn("flex items-center gap-2 text-sm @max-[14rem]:flex-wrap font-semibold", level ? "text-gb-ink" : "text-gb-mute")}>
      <svg viewBox="0 0 40 12" className="h-3 w-10 shrink-0" aria-hidden>
        {PEGS.map((x) => (
          <circle key={x} cx={x} cy={6} r={2.5} fill="var(--color-gb-peg)" />
        ))}
        {reached >= 0 && <line x1={PEGS[0]} x2={PEGS[reached]! + 0.01} y1={6} y2={6} stroke="var(--color-gb-ink)" strokeWidth={8} strokeLinecap="round" />}
      </svg>
      {t(`level.${level ?? "none"}`)}
    </span>
  );
}
