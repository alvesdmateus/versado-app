import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button, Card } from "@versado/ui";
import { LastSevenDays } from "@/components/flashcards/LastSevenDays";
import { PageBody, PageHeader } from "@/components/flashcards/PageHeader";
import { SharedDecks } from "@/components/flashcards/SharedDecks";
import { LoadFailed, LoadingRows, StartPanel } from "@/components/flashcards/page-states";
import { DeckRow, LinkRow, Rows } from "@/components/flashcards/rows";
import { useNewDeck } from "@/components/flashcards/useNewDeck";
import { SectionHeading } from "@/components/flashcards/SectionHeading";
import { useOnResume } from "@/hooks/useOnResume";
import { useTrack } from "@/hooks/useTrack";
import { dashboardApi, type DailyActivity } from "@/lib/dashboard-api";
import { byMostDue, summaryFromDashboard, type DeckSummary } from "@/lib/deck-summary";
import { studyApi } from "@/lib/study-api";
import { syncAwareApi } from "@/lib/sync-aware-api";

/** Up to this many decks the tab lists them all; beyond it, the ones that are due and a way to the rest. */
const SHORT_LIBRARY = 5;

interface Loaded {
  decks: DeckSummary[];
  /** Empty when only the activity could not be read: the decks matter more. */
  days: DailyActivity[];
  sessions: number;
}

/** Flashcards tab: what to study now, then the decks, then the last week. */
export function HomePage() {
  const { t } = useTranslation("flashcards");
  const { track } = useTrack();
  const { newDeck, importDeck, dialogs } = useNewDeck();
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const [stats, history, sessions] = await Promise.allSettled([
      syncAwareApi.getStats(),
      dashboardApi.getHistory(),
      studyApi.getSessions(1),
    ]);
    if (stats.status === "rejected") {
      setFailed(true);
      return;
    }
    setData({
      decks: stats.value.decks.map(summaryFromDashboard).sort(byMostDue),
      days: history.status === "fulfilled" ? history.value.days : [],
      sessions: sessions.status === "fulfilled" ? sessions.value.total : 0,
    });
  }, []);

  useEffect(() => void load(), [load]);
  // Cards come due while the app sleeps
  useOnResume(() => void load());

  const hasDecks = data !== null && data.decks.length > 0;

  return (
    <div className="gb-surface">
      <PageHeader
        title={t("title")}
        action={
          hasDecks && (
            <Button variant="ghost" onClick={newDeck}>
              <Plus className="h-4 w-4 shrink-0" aria-hidden />
              {t("newDeck")}
            </Button>
          )
        }
      />
      <PageBody>
        {!data && (failed ? <LoadFailed onRetry={() => void load()} /> : <LoadingRows panel />)}
        {data && !hasDecks && (
          <>
            <StartPanel title={t("empty.title")} body={t("empty.body")}>
              <Button size="lg" fullWidth onClick={newDeck}>
                {t("empty.create")}
              </Button>
              <Button variant="ghost" fullWidth onClick={importDeck}>
                {t("empty.import")}
              </Button>
            </StartPanel>
            <SharedDecks onAdded={() => void load()} />
            <div className="mt-6 border-t border-gb-seam">
              <Rows>
                <LinkRow to="/discover" label={t("sharedDecks")} />
              </Rows>
            </div>
          </>
        )}
        {data && hasDecks && <Library {...data} examEnabled={track?.examMode.enabled ?? false} />}
      </PageBody>
      {dialogs}
    </div>
  );
}

function Library({ decks, days, sessions, examEnabled }: Loaded & { examEnabled: boolean }) {
  const { t } = useTranslation("flashcards");
  const due = decks.filter((deck) => deck.due > 0);
  const isLong = decks.length > SHORT_LIBRARY;
  const listed = isLong ? due.slice(0, SHORT_LIBRARY) : decks;
  const hasStudied = days.some((day) => day.cardsStudied > 0);

  return (
    <>
      {due.length > 0 && <StudyPanel due={due} />}

      <SectionHeading id="decks-heading" className="mt-8" label={isLong && due.length > 0 ? t("dueNow") : t("yourDecks")} />
      <Rows labelledBy="decks-heading">
        {listed.map((deck) => (
          <DeckRow key={deck.id} deck={deck} />
        ))}
        {isLong && <LinkRow to="/decks" label={t("allDecksCount", { count: decks.length })} />}
      </Rows>

      {hasStudied && (
        <section>
          <SectionHeading id="week-heading" className="mt-6" label={t("last7Days")} />
          <LastSevenDays days={days} labelledBy="week-heading" />
        </section>
      )}

      <div className="mt-6 border-t border-gb-seam">
        <Rows>
          <LinkRow
            to="/history"
            label={t("history")}
            meta={sessions > 0 ? t("sessions", { count: sessions }) : undefined}
          />
          <LinkRow to="/stats" label={t("statistics")} />
          {/* Only the certification tracks have an exam; for everyone else the page leads back here */}
          {examEnabled && <LinkRow to="/exam" label={t("exam")} />}
          <LinkRow to="/discover" label={t("sharedDecks")} />
        </Rows>
      </div>
    </>
  );
}

/** Every card that is due behind one button. A session holds one deck; its last screen offers the next. */
function StudyPanel({ due }: { due: DeckSummary[] }) {
  const { t } = useTranslation("flashcards");
  const navigate = useNavigate();
  const first = due[0]!;
  const count = due.reduce((sum, deck) => sum + deck.due, 0);
  return (
    <Card current className="mt-6 p-4">
      <h2 className="line-clamp-2 text-lg font-extrabold wrap-anywhere">
        {due.length === 1 ? t("dueInDeck", { name: first.name }) : t("dueInDecks", { count: due.length })}
      </h2>
      {due.length > 1 && (
        <p className="mt-1 line-clamp-2 text-sm text-gb-mute wrap-anywhere">{t("startsWith", { name: first.name })}</p>
      )}
      <Button size="lg" fullWidth className="mt-4" onClick={() => navigate(`/study/${first.id}`)}>
        {t("study", { count })}
      </Button>
    </Card>
  );
}
