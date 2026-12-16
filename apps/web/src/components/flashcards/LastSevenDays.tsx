import { useTranslation } from "react-i18next";
import { cn } from "@versado/ui";
import type { DailyActivity } from "@/lib/dashboard-api";
import { dayDate } from "@/lib/study-days";

/** Seven pegs, one per day: filled when the learner studied. The shape of a week, without a score. */
export function LastSevenDays({ days, labelledBy }: { days: DailyActivity[]; labelledBy: string }) {
  const { t, i18n } = useTranslation("flashcards");
  const week = days.slice(-7);
  const name = (date: string, weekday: "narrow" | "long") =>
    new Intl.DateTimeFormat(i18n.language, { weekday }).format(dayDate(date));

  return (
    <ol aria-labelledby={labelledBy} className="mt-4 grid grid-cols-7">
      {week.map((day, i) => {
        const today = i === week.length - 1;
        const count = day.cardsStudied;
        return (
          <li key={day.date} className="flex min-w-0 flex-col items-center gap-1.5 px-0.5">
            <span className="sr-only">
              {t("dayReviews", { day: today ? t("today") : name(day.date, "long"), count })}
            </span>
            <span aria-hidden className="flex aspect-square w-full max-w-9 items-center justify-center">
              {count > 0 ? (
                <span className="flex size-full items-center justify-center rounded-full bg-gb-ink text-xs font-bold text-gb-ground">
                  {count}
                </span>
              ) : (
                <span className="h-2 w-2 rounded-full bg-gb-peg" />
              )}
            </span>
            {/* One letter fits any width and any text size; today is the bold one, underlined */}
            <span
              aria-hidden
              className={cn(
                "text-xs",
                today ? "border-b-2 border-gb-ink font-bold text-gb-ink" : "font-semibold text-gb-mute"
              )}
            >
              {name(day.date, "narrow")}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
