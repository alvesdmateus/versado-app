import { useId, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronDown } from "lucide-react";
import { nextModule } from "@versado/core";
import { cn } from "@versado/ui";
import { CONTENT_LANG } from "@/lib/content-language";
import type { WireChapter, WireModule } from "@/lib/learning-api";
import { lessonOpeners } from "@/lib/unlocks";
import { bandColor, GROUND, INK, PEG } from "./bands";
import { LessonThumbnail } from "./LessonThumbnail";
import { usePreloadLesson } from "./lesson-file";
import { LockReason } from "./LockReason";
import { lessonTime, startLabel } from "./session";
import { hasThumbnail } from "./thumbnails";
import { DuePill, PrimaryButton, SecondaryButton } from "./ui";

/**
 * A chapter as one elastic band hooked peg to peg down a geoboard, with each lesson
 * as a card beside its peg. Cards set the rhythm; minutes are written on the card.
 * The current lesson has the large solid peg, finished ones carry a tick, and only one card is open at a time.
 */

/**
 * Peg centre from the top of a row: level with the card's first title line
 * (1px border + 16px padding + half of the 24px line box). Titles that wrap grow downward.
 */
const PEG_Y = 29;

type Segment = "done" | "current" | "ahead" | null;

export function PegPath({
  modules,
  dueIds,
  onOpen,
  course,
  chapters,
  returnTo = null,
}: {
  modules: WireModule[];
  dueIds: Set<string>;
  onOpen: (module: WireModule) => void;
  /** Every module of the course in order, and its chapters, to say what opens a locked lesson. */
  course: WireModule[];
  chapters: WireChapter[];
  /** The lesson just closed: its row is brought back into view, with focus. */
  returnTo?: string | null;
}) {
  const list = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const row = list.current?.children[modules.findIndex((m) => m.id === returnTo)];
    row?.querySelector("button")?.focus({ preventScroll: true });
    row?.scrollIntoView?.({ block: "center" });
    // Once, when the path appears: later progress must not move the page.
  }, []);

  usePreloadLesson();
  // The same rule as the course's Continue, asked of this chapter alone.
  const currentId = nextModule(modules)?.id ?? null;
  const currentIndex = modules.findIndex((m) => m.id === currentId);
  const [openId, setOpenId] = useState<string | null>(currentId);
  // The one tile that grows into its lesson's board, or that the board shrinks back into.
  const [moving, setMoving] = useState(returnTo);
  // A chapter nobody has drawn yet shows no tiles, rather than a column of blanks.
  const pictures = modules.some((m) => hasThumbnail(m.id));

  /** Style of the band from module i to module i + 1. */
  const segment = (i: number): Segment => {
    if (i < 0 || i >= modules.length - 1) return null;
    if (i + 1 === currentIndex) return "current";
    if (modules[i]!.progressStatus === "completed" && (currentIndex < 0 || i + 1 < currentIndex)) return "done";
    return "ahead";
  };

  return (
    // pl-2 puts the peg column (centre of the 40px rail) at x = 28, on the lattice.
    <ol ref={list} className="gb-lattice relative w-full py-4 pl-2 pr-3">
      {modules.map((m, i) => (
        <li key={m.id} className="relative grid grid-cols-[40px_minmax(0,1fr)] gap-x-2 pb-2 last:pb-0">
          <Rail above={segment(i - 1)} below={segment(i)} module={m} current={i === currentIndex} due={dueIds.has(m.id)} />
          <LessonCard
            module={m}
            current={i === currentIndex}
            due={dueIds.has(m.id)}
            open={openId === m.id}
            onToggle={() => setOpenId((id) => (id === m.id ? null : m.id))}
            onOpen={() => {
              flushSync(() => setMoving(m.id));
              onOpen(m);
            }}
            course={course}
            chapters={chapters}
            currentId={currentId}
            picture={pictures}
            moving={moving === m.id}
          />
        </li>
      ))}
    </ol>
  );
}

function bandStyle(s: Exclude<Segment, null>) {
  return {
    width: s === "ahead" ? 2 : 5,
    background: INK,
    opacity: s === "ahead" ? 0.3 : 1,
  };
}

/** The peg and the two halves of the band that meet at it. */
function Rail({ above, below, module, current, due }: { above: Segment; below: Segment; module: WireModule; current: boolean; due: boolean }) {
  const status = module.progressStatus;
  return (
    <div className="relative" aria-hidden>
      {above && (
        <span className="absolute left-1/2 -translate-x-1/2 rounded-full" style={{ top: -2, height: PEG_Y + 2, ...bandStyle(above) }} />
      )}
      {below && (
        // Runs past the row's 8px bottom gap so the band reaches the next peg unbroken.
        <span className="absolute left-1/2 -translate-x-1/2 rounded-full" style={{ top: PEG_Y, bottom: -10, ...bandStyle(below) }} />
      )}
      <svg className="absolute left-0 overflow-visible" width={40} height={40} style={{ top: PEG_Y - 20 }}>
        {due && <circle cx={20} cy={20} r={15} fill="none" stroke={bandColor("blue")} strokeWidth={2} strokeDasharray="4 3" />}
        {current && <circle cx={20} cy={20} r={14} fill={INK} opacity={0.18} />}
        <circle
          cx={20}
          cy={20}
          r={current || status === "completed" ? 9 : 7}
          fill={current ? INK : GROUND}
          stroke={status === "locked" ? PEG : INK}
          strokeWidth={2}
        />
        {!current && status === "completed" && (
          <path d="M16 20.5l3 3 5.5-6.5" fill="none" stroke={INK} strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
    </div>
  );
}

function LessonCard({
  module: m,
  current,
  due,
  open,
  onToggle,
  onOpen,
  course,
  chapters,
  currentId,
  picture,
  moving,
}: {
  module: WireModule;
  current: boolean;
  due: boolean;
  open: boolean;
  onToggle: () => void;
  onOpen: () => void;
  course: WireModule[];
  chapters: WireChapter[];
  currentId: string | null;
  /** Show the lesson's still board before its title. */
  picture: boolean;
  /** Its picture is the lesson's board on the way in or out. */
  moving: boolean;
}) {
  const { t, i18n } = useTranslation("learn");
  const navigate = useNavigate();
  const panelId = useId();
  const locked = m.progressStatus === "locked";
  const completed = m.progressStatus === "completed";
  const p = m.progress;

  // Where the lesson stands, in words, so no state rests on the peg alone.
  const status = completed ? "done" : current ? "current" : locked ? "locked" : m.progressStatus === "available" ? "upcoming" : null;

  // One line of facts about its reviews; never its takeaway (that would spoil the prediction).
  const facts: string[] = [];
  if (completed && p) {
    const last = p.lastReviewedAt ?? p.completedAt;
    if (last) facts.push(t("path.lastCheck", { when: relative(last, i18n.language) }));
    if (!due && p.nextReviewAt) facts.push(t("path.nextCheck", { when: relative(p.nextReviewAt, i18n.language) }));
  }

  return (
    <div
      className={cn(
        "@container rounded-[6px] border bg-gb-panel transition-colors duration-150",
        current ? "border-gb-ink" : open ? "border-gb-mute" : "border-gb-seam hover:border-gb-mute"
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        aria-current={current ? "step" : undefined}
        // The title takes all the width beside the picture and its status sits on the line below, so a narrow screen never
        // squeezes the title into three lines (with much enlarged text the chevron moves below them); the chevron stays on the first title line (level with the peg).
        className={cn("flex w-full items-start text-left @max-[9rem]:flex-wrap", picture ? "gap-2 py-2 pl-2 pr-4" : "gap-3 px-4 py-4")}
      >
        {picture && <LessonThumbnail moduleId={m.id} className={cn("size-12 hidden shrink-0 @min-[13rem]:block min-[400px]:size-16", moving && "gb-lesson-board")} />}
        <span className={cn("flex min-w-0 flex-1 flex-col items-start gap-1 @max-[9rem]:basis-full", picture && "pt-2")}>
          <span
            lang={CONTENT_LANG}
            className={cn(
              "leading-6 wrap-anywhere @max-[9rem]:hyphens-auto",
              current ? "text-lg font-extrabold tracking-tight" : "text-base font-bold",
              locked ? "text-gb-mute" : "text-gb-ink"
            )}
          >
            {m.title}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold tabular-nums text-gb-mute">
            {due ? (
              <DuePill>{t("path.checkDue")}</DuePill>
            ) : status ? (
              <span className={cn("inline-block first-letter:uppercase", current && "text-gb-ink")}>{t(`path.${status}`)}</span>
            ) : null}
            <span>{lessonTime(m, t)}</span>
          </span>
        </span>
        <span className={cn("flex h-6 shrink-0 items-center @max-[9rem]:ml-auto", picture && "mt-2")}>
          <ChevronDown
            className={cn(
              "h-5 w-5 text-gb-mute transition-transform duration-200 ease-out motion-reduce:transition-none",
              open && "rotate-180"
            )}
            aria-hidden
          />
        </span>
      </button>

      {/* Disclosure: the row height eases open from 0fr to 1fr; reduced motion snaps. */}
      <div
        id={panelId}
        // React 18 has no typed `inert`; the empty string sets the attribute so closed content leaves the tab order.
        {...(open ? {} : { inert: "" })}
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="overflow-hidden">
          <div className="flex flex-col gap-2 px-4 pb-4">
            {facts.length > 0 && <p className="text-xs font-semibold tabular-nums text-gb-mute">{facts.join(" · ")}</p>}
            {locked ? (
              <LockReason openers={lessonOpeners(m, course)} chapters={chapters} chapterId={m.chapterId} nextId={currentId} />
            ) : due ? (
              <PrimaryButton onClick={() => navigate("/review")}>{t("path.reviewNow")}</PrimaryButton>
            ) : completed ? (
              <SecondaryButton className="w-full" onClick={onOpen}>
                {t("path.replay")}
              </SecondaryButton>
            ) : (
              <PrimaryButton onClick={onOpen}>{startLabel(m, t)}</PrimaryButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** "4 days ago", "tomorrow", "in 3 days" in the UI language, by whole days. */
function relative(iso: string, lang: string) {
  const days = Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
  return new Intl.RelativeTimeFormat(lang, { numeric: "auto" }).format(days, "day");
}
