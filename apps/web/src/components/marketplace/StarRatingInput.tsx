import { Star } from "lucide-react";
import { useTranslation } from "react-i18next";

interface StarRatingInputProps {
  value: number;
  onChange: (rating: number) => void;
}

export function StarRatingInput({ value, onChange }: StarRatingInputProps) {
  const { t } = useTranslation("community");
  return (
    <div role="group" aria-label={t("rating.label")} className="flex flex-wrap">
      {Array.from({ length: 5 }, (_, i) => {
        const starValue = i + 1;
        const filled = starValue <= value;
        return (
          <button
            key={i}
            type="button"
            aria-label={t("rating.stars", { count: starValue })}
            aria-pressed={starValue === value}
            onClick={() => onChange(starValue)}
            className="grid size-11 place-items-center transition-transform active:scale-90"
          >
            <Star
              className={`h-7 w-7 ${
                filled
                  ? "fill-warning-500 text-warning-500"
                  : "text-neutral-300"
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}
