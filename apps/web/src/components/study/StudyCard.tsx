import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { scheduleReview, type ReviewRating } from "@versado/algorithms";
import { usePrefersReducedMotion } from "@/components/learning/controls";
import { CardLabelBadges } from "@/components/shared/CardLabelBadges";
import type { CardTheme } from "@/lib/card-themes";
import type { DueCard } from "@/lib/study-api";
import { RATING_CHOICES, type StudyMode } from "./RatingButtons";

export type SwipeDirection = "left" | "right" | "up";

export interface SwipeRating {
  rating: ReviewRating;
  master: boolean;
}

/** Swipes are shortcuts: left and right press one of the buttons, up marks the card as mastered. */
const SWIPES: Record<StudyMode, Partial<Record<SwipeDirection, SwipeRating>>> = {
  due: {
    left: { rating: 2, master: false },
    right: { rating: 4, master: false },
    up: { rating: 4, master: true },
  },
  practice: {
    left: { rating: 1, master: false },
    right: { rating: 3, master: false },
  },
};

/** Movement before a press counts as a drag, in px. */
const DRAG_START = 10;
const SWIPE_DISTANCE = 60;
/** A flick counts from a shorter distance: px, and px per ms. */
const FLICK_DISTANCE = 30;
const FLICK_SPEED = 0.4;

interface Drag {
  direction: SwipeDirection;
  distance: number;
}

interface StudyCardProps {
  card: DueCard;
  mode: StudyMode;
  theme: CardTheme;
  revealed: boolean;
  /** Put the focus on the visible side, so it is read out and the keyboard continues from there. */
  takeFocus: boolean;
  onFlip: () => void;
  /** Settles once the rating is saved or has failed. After a failure the card comes back. */
  onSwipe: (direction: SwipeDirection, swipe: SwipeRating) => Promise<void>;
  /** The button a swipe would press if the finger let go now. */
  onAim: (rating: ReviewRating | null) => void;
}

/** One flashcard. Mount it anew for every card: each starts on its question, without turning back. */
export function StudyCard({ card, mode, theme, revealed, takeFocus, onFlip, onSwipe, onAim }: StudyCardProps) {
  const { t } = useTranslation("study");
  const reducedMotion = usePrefersReducedMotion();
  const questionRef = useRef<HTMLParagraphElement>(null);
  const answerRef = useRef<HTMLParagraphElement>(null);
  const press = useRef<{ x: number; y: number; at: number } | null>(null);
  /** The click that ends a drag is not a tap. */
  const dragged = useRef(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [exit, setExit] = useState<SwipeDirection | null>(null);
  const [scrolls, setScrolls] = useState(false);

  useEffect(() => {
    if (takeFocus) (revealed ? answerRef : questionRef).current?.focus({ preventScroll: true });
  }, [revealed, takeFocus]);

  useLayoutEffect(() => {
    const answer = answerRef.current;
    if (!answer) return;
    const measure = () => setScrolls(answer.scrollHeight > answer.clientHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    // Turning the phone changes the room: an answer that fitted may have to scroll now, and the reverse
    const seen = new ResizeObserver(measure);
    seen.observe(answer);
    return () => seen.disconnect();
  }, []);

  function dragAt(e: PointerEvent): Drag | null {
    const start = press.current;
    if (!start) return null;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const direction = horizontal ? (dx > 0 ? "right" : "left") : "up";
    const distance = horizontal ? Math.abs(dx) : Math.max(0, -dy);
    return SWIPES[mode][direction] ? { direction, distance } : null;
  }

  function handlePointerDown(e: PointerEvent<HTMLDivElement>) {
    dragged.current = false;
    if (!revealed || exit) return;
    press.current = { x: e.clientX, y: e.clientY, at: Date.now() };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function handlePointerMove(e: PointerEvent) {
    const start = press.current;
    if (!start) return;
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y) > DRAG_START;
    if (!moved && !dragged.current) return;
    // Also in a direction that means nothing: that is not a tap either
    dragged.current = true;
    const next = dragAt(e);
    setDrag(next);
    onAim(next && next.distance > SWIPE_DISTANCE ? SWIPES[mode][next.direction]!.rating : null);
  }

  function handlePointerUp(e: PointerEvent) {
    const start = press.current;
    const final = dragAt(e);
    press.current = null;
    onAim(null);
    const swipe = final && SWIPES[mode][final.direction];
    const flicked =
      start && final && final.distance > FLICK_DISTANCE && final.distance / Math.max(1, Date.now() - start.at) > FLICK_SPEED;
    if (!final || !swipe || !(final.distance > SWIPE_DISTANCE || flicked)) {
      setDrag(null);
      return;
    }
    dragged.current = true;
    setDrag(null);
    if (!reducedMotion) setExit(final.direction);
    void onSwipe(final.direction, swipe).then(() => setExit(null));
  }

  function handlePointerCancel() {
    press.current = null;
    setDrag(null);
    onAim(null);
  }

  const aim = drag && SWIPES[mode][drag.direction];
  const face = `flip-card-face flex min-h-[280px] low:min-h-[50dvh] w-full flex-col items-center gap-4 p-6 max-h-[60dvh] low:gap-2 low:p-4 ${theme.cardClassName}`;
  const label = `shrink-0 text-sm font-semibold ${theme.textClassName}`;

  return (
    <div
      className={`flip-card relative w-full max-w-md cursor-pointer select-none ${exit ? `swipe-exit-${exit}` : ""}`}
      style={{
        touchAction: revealed ? "none" : "auto",
        ...(!exit && {
          transform: drag ? dragTransform(drag) : undefined,
          transition: drag || reducedMotion ? "none" : "transform 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
        }),
      }}
      onClick={() => {
        if (!dragged.current) onFlip();
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      <div className={`flip-card-inner w-full motion-reduce:transition-none! ${revealed ? "flipped" : ""}`}>
        <section className={face} aria-label={t("card.question")} {...hiddenWhen(revealed)}>
          <span className={label} aria-hidden="true">
            {t("card.question")}
          </span>
          {card.flashcard.tags && <CardLabelBadges tags={card.flashcard.tags} />}
          <p
            ref={questionRef}
            tabIndex={-1}
            className={`flex w-full flex-1 flex-col justify-center-safe overflow-y-auto break-words text-center text-xl font-bold outline-none ${theme.textClassName}`}
          >
            {card.flashcard.front}
          </p>
        </section>

        <section className={`${face} flip-card-back`} aria-label={t("card.answer")} {...hiddenWhen(!revealed)}>
          <span className={label} aria-hidden="true">
            {t("card.answer")}
          </span>
          <p
            ref={answerRef}
            tabIndex={-1}
            // A long answer scrolls under the finger, and only sideways swipes rate it. Any other answer
            // must say "none" itself: a scroll area does not inherit the limit set on the card
            style={{ touchAction: scrolls ? "pan-y" : "none" }}
            className={`flex w-full flex-1 flex-col justify-center-safe overflow-y-auto break-words text-center text-lg outline-none ${theme.textClassName}`}
          >
            {card.flashcard.back}
          </p>
        </section>
      </div>

      {aim && (
        <p
          aria-hidden="true"
          className={`absolute inset-x-0 top-4 mx-auto w-fit rounded-[5px] border px-3 py-1.5 text-sm font-semibold tabular-nums ${
            drag.distance > SWIPE_DISTANCE
              ? "border-gb-ink bg-gb-ink text-gb-ground"
              : "border-gb-seam bg-gb-panel text-gb-ink"
          }`}
        >
          {aim.master
            ? t("status.mastered")
            : t(`ratings.${RATING_CHOICES[mode].find((c) => c.rating === aim.rating)!.labelKey}`)}
          {mode === "due" &&
            ` · ${t("ratings.days", {
              count: scheduleReview(card.progress, aim.rating, { forceMaster: aim.master }).interval,
            })}`}
        </p>
      )}
    </div>
  );
}

function dragTransform({ direction, distance }: Drag): string {
  if (direction === "up") return `translateY(${-distance}px)`;
  const x = direction === "left" ? -distance : distance;
  return `translateX(${x}px) rotate(${x * 0.04}deg)`;
}

/** The side facing away stays in the page for the turn, but nobody can read or reach it. */
function hiddenWhen(hidden: boolean): Record<string, unknown> {
  return hidden ? { "aria-hidden": true, inert: "" } : {};
}
