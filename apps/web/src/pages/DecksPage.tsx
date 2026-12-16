import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button, Chip } from "@versado/ui";
import { FilterGroup, ListTools, SortField } from "@/components/flashcards/ListTools";
import { PageBody, PageHeader } from "@/components/flashcards/PageHeader";
import { LoadFailed, LoadingRows, StartPanel } from "@/components/flashcards/page-states";
import { DeckRow, Rows } from "@/components/flashcards/rows";
import { useNewDeck } from "@/components/flashcards/useNewDeck";
import { SectionHeading } from "@/components/flashcards/SectionHeading";
import { summaryFromDeck, type DeckSummary } from "@/lib/deck-summary";
import { profileApi } from "@/lib/profile-api";
import { syncAwareApi } from "@/lib/sync-aware-api";

/** With fewer decks than this, the list itself is the quickest way to find one. */
const TOOLS_FROM = 6;

const SORTS = ["newest", "name", "cards", "progress"] as const;
type Sort = (typeof SORTS)[number];
const FILTERS = ["all", "studied", "favorites"] as const;
type Filter = (typeof FILTERS)[number];

type Listed = DeckSummary & { createdAt: string; favorite: boolean };

const progress = (deck: DeckSummary) => (deck.cards > 0 ? deck.mastered / deck.cards : 0);

const COMPARE: Record<Sort, (a: Listed, b: Listed) => number> = {
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  name: (a, b) => a.name.localeCompare(b.name),
  cards: (a, b) => b.cards - a.cards,
  progress: (a, b) => progress(b) - progress(a),
};

/** Every deck, the ones that are due on top. */
export function DecksPage() {
  const { t } = useTranslation("flashcards");
  const { newDeck, importDeck, dialogs } = useNewDeck();
  const [decks, setDecks] = useState<Listed[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("newest");

  const load = useCallback(async () => {
    setFailed(false);
    const [list, stats, prefs] = await Promise.allSettled([
      syncAwareApi.listDecks(),
      syncAwareApi.getStats(),
      profileApi.getPreferences(),
    ]);
    if (list.status === "rejected") {
      setFailed(true);
      return;
    }
    const dashboard = stats.status === "fulfilled" ? stats.value : null;
    const favorites = new Set(prefs.status === "fulfilled" ? prefs.value.favoriteDeckIds : []);
    setDecks(
      list.value.map((deck) => ({
        ...summaryFromDeck(deck, dashboard),
        createdAt: deck.createdAt,
        favorite: favorites.has(deck.id),
      }))
    );
  }, []);

  useEffect(() => void load(), [load]);

  const query = search.trim().toLowerCase();
  const shown = useMemo(
    () =>
      (decks ?? [])
        .filter((deck) => deck.name.toLowerCase().includes(query))
        .filter((deck) => filter === "all" || (filter === "favorites" ? deck.favorite : deck.studied))
        .sort(COMPARE[sort]),
    [decks, query, filter, sort]
  );
  const groups = [
    { key: "dueNow", decks: shown.filter((deck) => deck.due > 0) },
    { key: "upToDate", decks: shown.filter((deck) => deck.due === 0) },
  ] as const;
  const narrowed = query !== "" || filter !== "all";

  return (
    <div className="gb-surface">
      <PageHeader
        title={t("allDecks")}
        backTo="/flashcards"
        action={
          <Button variant="ghost" onClick={newDeck}>
            <Plus className="h-4 w-4 shrink-0" aria-hidden />
            {t("newDeck")}
          </Button>
        }
      />
      <PageBody>
        {!decks && (failed ? <LoadFailed onRetry={() => void load()} /> : <LoadingRows rows={6} />)}

        {decks?.length === 0 && (
          <StartPanel title={t("empty.title")} body={t("empty.body")}>
            <Button size="lg" fullWidth onClick={newDeck}>
              {t("empty.create")}
            </Button>
            <Button variant="ghost" fullWidth onClick={importDeck}>
              {t("empty.import")}
            </Button>
          </StartPanel>
        )}

        {decks && decks.length >= TOOLS_FROM && (
          <div className="mt-4">
            <ListTools
              searchLabel={t("list.searchDecks")}
              search={search}
              onSearch={setSearch}
              filterOn={filter !== "all"}
              options={
                <>
                  <SortField
                    value={sort}
                    onChange={setSort}
                    options={SORTS.map((value) => ({ value, label: t(`sort.${value}`) }))}
                  />
                  <FilterGroup label={t("list.show")}>
                    {FILTERS.map((value) => (
                      <Chip key={value} selected={filter === value} onClick={() => setFilter(value)}>
                        {t(`filter.${value}`)}
                      </Chip>
                    ))}
                  </FilterGroup>
                </>
              }
            />
            <p role="status" className="sr-only">
              {narrowed && t("list.decksFound", { count: shown.length })}
            </p>
          </div>
        )}

        {groups.map(
          (group) =>
            group.decks.length > 0 && (
              <section key={group.key}>
                <SectionHeading id={group.key} className="mt-6" label={t(group.key)} count={group.decks.length} />
                <Rows labelledBy={group.key}>
                  {group.decks.map((deck) => (
                    <DeckRow key={deck.id} deck={deck} favorite={deck.favorite} />
                  ))}
                </Rows>
              </section>
            )
        )}

        {decks && decks.length > 0 && shown.length === 0 && (
          <div className="flex flex-col items-start gap-3 py-8">
            <p className="text-base text-gb-mute">
              {filter === "favorites" && !decks.some((deck) => deck.favorite) ? t("list.noFavorites") : t("list.noDecks")}
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                setSearch("");
                setFilter("all");
              }}
            >
              {t("list.showAll")}
            </Button>
          </div>
        )}
      </PageBody>
      {dialogs}
    </div>
  );
}
