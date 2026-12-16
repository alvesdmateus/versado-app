import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Button, cn } from "@versado/ui";
import { PageBody, PageHeader, useCameFrom } from "@/components/flashcards/PageHeader";
import { ReviewsChart } from "@/components/flashcards/ReviewsChart";
import { StartStudying } from "@/components/flashcards/StartStudying";
import { LoadFailed, LoadingRows } from "@/components/flashcards/page-states";
import { LinkRow, Rows } from "@/components/flashcards/rows";
import { SectionHeading } from "@/components/flashcards/SectionHeading";
import { dashboardApi, type DailyActivity, type DashboardStats } from "@/lib/dashboard-api";
import { summaryFromDashboard } from "@/lib/deck-summary";
import { recallTrend, sumDays } from "@/lib/study-days";
import { studyTarget } from "@/lib/study-target";
import { syncAwareApi } from "@/lib/sync-aware-api";

const WINDOW = 14;
/** Recall means something once it was measured on a few different days. */
const DAYS_FOR_RECALL = 3;

interface Loaded {
  stats: DashboardStats;
  days: DailyActivity[];
}

/** Is the learner remembering more? What is mastered, then recall, then the work behind it. */
export function StudyStatsPage() {
  const { t } = useTranslation("flashcards");
  const cameFrom = useCameFrom();
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [stats, history] = await Promise.all([syncAwareApi.getStats(), dashboardApi.getHistory()]);
      setData({ stats, days: history.days });
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => void load(), [load]);

  const studied =
    data !== null &&
    (data.days.some((day) => day.cardsStudied > 0) || data.stats.decks.some((deck) => summaryFromDashboard(deck).studied));

  return (
    <div className="gb-surface">
      <PageHeader title={t("statistics")} backTo={cameFrom} />
      <PageBody>
        {!data && (failed ? <LoadFailed onRetry={() => void load()} /> : <LoadingRows panel />)}
        {data && !studied && (
          <StartStudying title={t("statsPage.emptyTitle")} body={t("statsPage.emptyBody")} decks={data.stats.decks} />
        )}
        {data && studied && (
          <>
            <Mastery decks={data.stats.decks} />
            <Recall days={data.days} decks={data.stats.decks} />
            <Activity days={data.days.slice(-WINDOW)} />
            <div className="mt-6 border-t border-gb-seam">
              <Rows>
                <LinkRow to="/history" label={t("history")} />
              </Rows>
            </div>
          </>
        )}
      </PageBody>
    </div>
  );
}

function Mastery({ decks }: { decks: DashboardStats["decks"] }) {
  const { t } = useTranslation("flashcards");
  const total = decks.reduce((sum, deck) => sum + deck.cardCount, 0);
  if (total === 0) return null;
  const mastered = decks.reduce((sum, deck) => sum + summaryFromDashboard(deck).mastered, 0);
  const unseen = decks.reduce((sum, deck) => sum + (deck.newCount ?? 0), 0);
  const groups = [
    { label: t("statsPage.groupMastered"), count: mastered, fill: "bg-gb-ink" },
    { label: t("statsPage.groupLearning"), count: Math.max(0, total - mastered - unseen), fill: "bg-gb-mute" },
    { label: t("statsPage.groupNew"), count: unseen, fill: "bg-gb-peg" },
  ];
  return (
    <section className="mt-6">
      <h2 className="text-display font-extrabold text-balance">{t("statsPage.mastered", { mastered, count: total })}</h2>
      <div className="mt-5 flex h-3 gap-1" aria-hidden>
        {groups.map(
          (group) =>
            group.count > 0 && (
              <span
                key={group.label}
                className={cn("min-w-3 rounded-full", group.fill)}
                style={{ flexGrow: group.count }}
              />
            )
        )}
      </div>
      <ul className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-1">
        {groups.map((group) => (
          <li key={group.label} className="flex items-center gap-1.5 text-sm text-gb-mute">
            <span aria-hidden className={cn("h-2.5 w-2.5 shrink-0 rounded-full", group.fill)} />
            <span>
              <b className="text-gb-ink">{group.count}</b> {group.label}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Recall({ days, decks }: { days: DailyActivity[]; decks: DashboardStats["decks"] }) {
  const { t } = useTranslation("flashcards");
  const navigate = useNavigate();
  const now = sumDays(days.slice(-WINDOW));
  const before = sumDays(days.slice(-2 * WINDOW, -WINDOW));

  if (sumDays(days).days < DAYS_FOR_RECALL) {
    const next = studyTarget(decks);
    return (
      <section>
        <SectionHeading className="mt-8" label={t("statsPage.recall")} />
        <p className="mt-4 text-base text-pretty">{t("statsPage.needDays")}</p>
        {next && (
          <Button fullWidth size="lg" className="mt-4 wrap-anywhere" onClick={() => navigate(`/study/${next.id}`)}>
            {t("studyDeck", { name: next.name })}
          </Button>
        )}
      </section>
    );
  }
  // Nothing in two weeks: there is no recall to report, and the line below says so
  if (now.reviews === 0) return null;
  const trend = recallTrend(now, before);
  return (
    <section>
      <SectionHeading className="mt-8" label={t("statsPage.recall")} />
      <p className="mt-4 text-xl font-extrabold">
        {t("statsPage.recalled", { correct: now.recalled, count: now.reviews })}
      </p>
      {trend && <p className="mt-1 text-sm text-gb-mute">{t(`statsPage.${trend.trend}`, { ...trend })}</p>}
    </section>
  );
}

function Activity({ days }: { days: DailyActivity[] }) {
  const { t } = useTranslation("flashcards");
  const { reviews, days: studied } = sumDays(days);
  return (
    <section>
      <SectionHeading className="mt-8" label={t("statsPage.activity")} />
      <p className="mt-4 text-xl font-extrabold">
        {t("statsPage.reviews", { count: reviews })}
        {reviews > 0 && (
          <span className="text-sm font-normal text-gb-mute"> {t("statsPage.onDays", { count: studied })}</span>
        )}
      </p>
      {reviews > 0 && <ReviewsChart days={days} />}
    </section>
  );
}
