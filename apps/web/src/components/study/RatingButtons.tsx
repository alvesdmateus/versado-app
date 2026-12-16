import { useTranslation } from "react-i18next";
import { scheduleReview, type ReviewRating, type SM2Card } from "@versado/algorithms";

/** Due study moves the card's next date; practice never does. */
export type StudyMode = "due" | "practice";

interface RatingChoice {
  rating: ReviewRating;
  labelKey: "again" | "hard" | "good" | "easy" | "missed" | "gotIt";
}

/** The answers offered in each mode, in button and number-key order. */
export const RATING_CHOICES: Record<StudyMode, RatingChoice[]> = {
  due: [
    { rating: 1, labelKey: "again" },
    { rating: 2, labelKey: "hard" },
    { rating: 3, labelKey: "good" },
    { rating: 4, labelKey: "easy" },
  ],
  practice: [
    { rating: 1, labelKey: "missed" },
    { rating: 3, labelKey: "gotIt" },
  ],
};

interface RatingButtonsProps {
  mode: StudyMode;
  card: SM2Card;
  /** Pressing does nothing while a rating is being saved. The buttons keep their focus. */
  busy: boolean;
  /** The rating a swipe is about to give, or one that could not be saved. */
  marked: ReviewRating | null;
  onRate: (rating: ReviewRating) => void;
}

/** Each button says when the card comes back, from the same calculation the server stores. */
export function RatingButtons({ mode, card, busy, marked, onRate }: RatingButtonsProps) {
  const { t } = useTranslation("study");

  return (
    <div
      role="group"
      aria-labelledby="rating-question"
      className="flex w-full max-w-md gap-1.5"
    >
      {RATING_CHOICES[mode].map(({ rating, labelKey }) => (
        <button
          key={rating}
          type="button"
          onClick={() => {
            if (!busy) onRate(rating);
          }}
          aria-disabled={busy}
          // Forgotten on one side, remembered on the other: the gap says it without a colour
          className={`flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[5px] border px-0.5 transition-colors first:mr-1.5 active:bg-gb-seam focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-band-blue aria-disabled:opacity-60 ${
            marked === rating
              ? "border-gb-ink bg-gb-ink text-gb-ground"
              : "border-gb-seam bg-gb-panel text-gb-ink hover:border-gb-ink"
          }`}
        >
          <span className="text-sm font-semibold">{t(`ratings.${labelKey}`)}</span>
          {mode === "due" && (
            <span className={`text-[13px] tabular-nums ${marked === rating ? "" : "text-gb-mute"}`}>
              {t("ratings.days", { count: scheduleReview(card, rating).interval })}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
