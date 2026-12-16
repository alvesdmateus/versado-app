import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Button, ProgressBar } from "@versado/ui";
import { PageBody, PageHeader, useCameFrom } from "@/components/flashcards/PageHeader";
import { StartStudying } from "@/components/flashcards/StartStudying";
import { LoadFailed, LoadingRows } from "@/components/flashcards/page-states";
import { Rows } from "@/components/flashcards/rows";
import { SectionHeading } from "@/components/flashcards/SectionHeading";
import { useErrorNotification } from "@/contexts/ErrorNotificationContext";
import type { DashboardStats } from "@/lib/dashboard-api";
import { studyApi, type SessionHistoryItem } from "@/lib/study-api";
import { groupByDay } from "@/lib/study-days";
import { syncAwareApi } from "@/lib/sync-aware-api";

const PAGE_SIZE = 20;

/** Study sessions by day, newest first. */
export function StudyHistoryPage() {
  const { t, i18n } = useTranslation("flashcards");
  const cameFrom = useCameFrom();
  const { showErrorNotification } = useErrorNotification();
  const [sessions, setSessions] = useState<SessionHistoryItem[] | null>(null);
  const [total, setTotal] = useState(0);
  /** Only read when there is no session: the empty page offers a deck to start with. */
  const [decks, setDecks] = useState<DashboardStats["decks"]>([]);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const page = await studyApi.getSessions(PAGE_SIZE);
      if (page.sessions.length === 0) {
        setDecks(await syncAwareApi.getStats().then((stats) => stats.decks, () => []));
      }
      setTotal(page.total);
      setSessions(page.sessions);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => void load(), [load]);

  async function loadMore() {
    if (!sessions) return;
    setLoadingMore(true);
    try {
      const page = await studyApi.getSessions(PAGE_SIZE, sessions.length);
      // A session finished elsewhere since the first page shifts the list by one
      const known = new Set(sessions.map((session) => session.id));
      setSessions([...sessions, ...page.sessions.filter((session) => !known.has(session.id))]);
      setTotal(page.sessions.length === 0 ? sessions.length : page.total);
    } catch (err) {
      showErrorNotification(err);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="gb-surface">
      <PageHeader title={t("history")} backTo={cameFrom} />
      <PageBody>
        {!sessions && (failed ? <LoadFailed onRetry={() => void load()} /> : <LoadingRows rows={6} />)}
        {sessions?.length === 0 && (
          <StartStudying title={t("sessionsPage.emptyTitle")} body={t("sessionsPage.emptyBody")} decks={decks} />
        )}
        {sessions &&
          groupByDay(sessions, (session) => session.startedAt).map(({ day, items }) => {
            const headingId = `day-${day.getTime()}`;
            return (
              <section key={headingId}>
                <SectionHeading id={headingId} className="mt-6" label={dayName(day, i18n.language)} />
                <Rows labelledBy={headingId}>
                  {items.map((session) => (
                    <SessionRow key={session.id} session={session} />
                  ))}
                </Rows>
              </section>
            );
          })}
        {sessions && sessions.length < total && (
          <Button
            variant="secondary"
            size="lg"
            fullWidth
            className="mt-6"
            disabled={loadingMore}
            onClick={() => void loadMore()}
          >
            {loadingMore ? t("loading") : t("sessionsPage.more")}
          </Button>
        )}
      </PageBody>
    </div>
  );
}

function SessionRow({ session }: { session: SessionHistoryItem }) {
  const { t } = useTranslation(["flashcards", "home"]);
  const total = session.stats?.cardsStudied ?? 0;
  const correct = session.stats?.correctCount ?? 0;
  const minutes = minutesOf(session);

  const content = (
    <>
      <span className="flex items-baseline justify-between gap-3">
        <span className="line-clamp-2 min-w-0 text-base font-semibold text-gb-ink wrap-anywhere">
          {session.deckName ?? t("home:history.deletedDeck")}
        </span>
        {minutes !== null && (
          <span className="shrink-0 text-sm text-gb-mute">
            {minutes === 0 ? t("sessionsPage.underMinute") : t("sessionsPage.minutes", { minutes })}
          </span>
        )}
      </span>
      <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <ProgressBar value={correct} max={total} className="w-28" />
        <span className="text-sm text-gb-mute">{t("sessionsPage.recalled", { correct, total })}</span>
      </span>
    </>
  );

  return (
    <li>
      {session.deckDeleted ? (
        <div className="py-3.5">{content}</div>
      ) : (
        <Link
          to={`/decks/${session.deckId}`}
          state={{ from: "/history" }}
          className="-mx-2 block rounded-control px-2 py-3.5 transition-colors hover:bg-gb-sunk active:bg-gb-sunk"
        >
          {content}
        </Link>
      )}
    </li>
  );
}

/** Whole minutes, from start to end or, for a session that was never closed, to its last rating. */
function minutesOf(session: SessionHistoryItem): number | null {
  const end = session.endedAt ?? session.reviews?.[session.reviews.length - 1]?.reviewedAt;
  if (!end) return null;
  return Math.max(0, Math.round((Date.parse(end) - Date.parse(session.startedAt)) / 60_000));
}

/** "Today", "Yesterday", then the date. */
function dayName(day: Date, locale: string): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const ago = Math.round((today.getTime() - day.getTime()) / 86_400_000);
  const name =
    ago <= 1
      ? new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-Math.max(ago, 0), "day")
      : new Intl.DateTimeFormat(locale, {
          weekday: "long",
          day: "numeric",
          month: "long",
          ...(day.getFullYear() !== now.getFullYear() && { year: "numeric" }),
        }).format(day);
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}
