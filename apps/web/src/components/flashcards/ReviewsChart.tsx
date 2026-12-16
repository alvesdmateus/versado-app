import { useTranslation } from "react-i18next";
import type { DailyActivity } from "@/lib/dashboard-api";
import { dayDate } from "@/lib/study-days";

const HEIGHT = 96;

/**
 * Reviews per day as ink bars. Only the fullest day and today carry their number; a day off is an
 * empty place, not a zero. HTML rather than SVG, so the labels grow with the reader's text size.
 */
export function ReviewsChart({ days }: { days: DailyActivity[] }) {
  const { t, i18n } = useTranslation("flashcards");
  const most = days.reduce((a, b) => (b.cardsStudied > a.cardsStudied ? b : a));
  const format = (options: Intl.DateTimeFormatOptions, day: DailyActivity) =>
    new Intl.DateTimeFormat(i18n.language, options).format(dayDate(day.date));

  return (
    <figure
      role="img"
      aria-label={t("statsPage.chart", {
        most: most.cardsStudied,
        day: format({ weekday: "long", day: "numeric", month: "long" }, most),
      })}
      className="mt-3"
    >
      <div aria-hidden className="flex items-end gap-[2%] border-b border-gb-seam">
        {days.map((day, i) => {
          const today = i === days.length - 1;
          const count = day.cardsStudied;
          return (
            <span key={day.date} className="flex min-w-0 flex-1 flex-col items-center">
              {count > 0 && (today || day === most) && (
                <span className="mb-1 whitespace-nowrap text-xs font-bold leading-none">{count}</span>
              )}
              <span
                className={today ? "w-full rounded-t-[3px] bg-gb-ink" : "w-full rounded-t-[3px] bg-gb-mute"}
                style={{ height: count > 0 ? Math.max(3, (count / most.cardsStudied) * HEIGHT) : 0 }}
              />
            </span>
          );
        })}
      </div>
      <div aria-hidden className="mt-1.5 flex justify-between text-xs text-gb-mute">
        <span>{format({ day: "numeric", month: "short" }, days[0]!)}</span>
        <span>{t("today")}</span>
      </div>
    </figure>
  );
}
