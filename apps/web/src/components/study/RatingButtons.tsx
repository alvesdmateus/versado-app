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
  disabled: boolean;
  onRate: (rating: ReviewRating) => void;
}

/** Each button says when the card comes back, from the same calculation the server stores. */
export function RatingButtons({ mode, card, disabled, onRate }: RatingButtonsProps) {
  const { t } = useTranslation("study");

  return (
    <div
      role="group"
      aria-labelledby="rating-question"
      className={`grid w-full max-w-md gap-2 ${mode === "due" ? "grid-cols-4" : "grid-cols-2"}`}
    >
      {RATING_CHOICES[mode].map(({ rating, labelKey }) => (
        <button
          key={rating}
          type="button"
          onClick={() => onRate(rating)}
          disabled={disabled}
          className="flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-[5px] border border-gb-seam bg-gb-panel px-1 text-gb-ink transition-colors hover:border-gb-ink active:bg-gb-seam focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-band-blue disabled:opacity-60"
        >
          <span className="text-sm font-semibold">{t(`ratings.${labelKey}`)}</span>
          {mode === "due" && (
            <span className="text-[13px] tabular-nums text-gb-mute">
              {t("ratings.days", { count: scheduleReview(card, rating).interval })}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
