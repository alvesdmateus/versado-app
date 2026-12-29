import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Button, Chip } from "@versado/ui";
import { FilterGroup, ListTools, SortField } from "@/components/flashcards/ListTools";
import { PageBody, PageHeader } from "@/components/flashcards/PageHeader";
import { LoadFailed, LoadingRows } from "@/components/flashcards/page-states";
import { CommunityListingCard } from "@/components/marketplace/CommunityListingCard";
import { useErrorNotification } from "@/contexts/ErrorNotificationContext";
import { useAddSharedDeck } from "@/hooks/useAddSharedDeck";
import { marketplaceApi, type MarketplaceListing } from "@/lib/marketplace-api";

const CATEGORIES = ["all", "languages", "science", "history"] as const;
const SORTS = [
  { value: "popular", label: "popular" },
  { value: "newest", label: "newest" },
  { value: "rating", label: "highestRated" },
] as const;
const RATINGS = [
  { value: 0, label: "any" },
  { value: 2, label: "2plus" },
  { value: 3, label: "3plus" },
  { value: 4, label: "4plus" },
] as const;

const PAGE_SIZE = 20;
/** A word is typed in one go; ask the server once it pauses. */
const TYPING_MS = 300;

function formatCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

/** Every shared deck, to search and narrow down. Discover is the short, personal way in. */
export function CommunityPage() {
  const navigate = useNavigate();
  const { t } = useTranslation(["community", "flashcards", "common"]);
  const { showErrorNotification } = useErrorNotification();
  const addDeck = useAddSharedDeck();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("all");
  const [sort, setSort] = useState<(typeof SORTS)[number]["value"]>("popular");
  const [minRating, setMinRating] = useState(0);
  const [found, setFound] = useState<{ listings: MarketplaceListing[]; total: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  /** The newest request: an older one that answers later must not replace its list. */
  const latest = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), TYPING_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const browse = useCallback(
    (offset: number) =>
      marketplaceApi.browse({
        search: query || undefined,
        tag: category === "all" ? undefined : category,
        sortBy: sort,
        limit: PAGE_SIZE,
        offset,
        minRating: minRating || undefined,
      }),
    [query, category, sort, minRating]
  );

  const load = useCallback(async () => {
    const request = ++latest.current;
    setFound(null);
    setFailed(false);
    setLoadingMore(false);
    try {
      const result = await browse(0);
      if (request === latest.current) setFound(result);
    } catch {
      if (request === latest.current) setFailed(true);
    }
  }, [browse]);

  useEffect(() => {
    void load();
    return () => void latest.current++;
  }, [load]);

  async function loadMore() {
    if (!found) return;
    const request = latest.current;
    setLoadingMore(true);
    try {
      const next = await browse(found.listings.length);
      if (request !== latest.current) return;
      // A deck added or removed meanwhile shifts the pages, so one can come twice.
      const known = new Set(found.listings.map((deck) => deck.id));
      const fresh = next.listings.filter((deck) => !known.has(deck.id));
      const listings = [...found.listings, ...fresh];
      setFound({ listings, total: fresh.length ? next.total : listings.length });
    } catch (err) {
      if (request === latest.current) showErrorNotification(err);
    } finally {
      if (request === latest.current) setLoadingMore(false);
    }
  }

  const filterOn = category !== "all" || minRating > 0;

  return (
    <div className="gb-surface">
      <PageHeader title={t("community:heading")} backTo="/discover" />
      <PageBody>
        <p className="mt-4 text-base text-gb-mute">{t("community:intro")}</p>
        <div className="mt-4">
          <ListTools
            searchLabel={t("community:searchPlaceholder")}
            search={search}
            onSearch={setSearch}
            filterOn={filterOn}
            options={
              <>
                <SortField
                  value={sort}
                  onChange={setSort}
                  options={SORTS.map(({ value, label }) => ({ value, label: t(`community:sort.${label}`) }))}
                />
                <FilterGroup label={t("community:topic")}>
                  {CATEGORIES.map((value) => (
                    <Chip key={value} selected={category === value} onClick={() => setCategory(value)}>
                      {t(`community:categories.${value}`)}
                    </Chip>
                  ))}
                </FilterGroup>
                <FilterGroup label={t("community:rating.label")}>
                  {RATINGS.map(({ value, label }) => (
                    <Chip key={value} selected={minRating === value} onClick={() => setMinRating(value)}>
                      {t(`community:rating.${label}`)}
                    </Chip>
                  ))}
                </FilterGroup>
              </>
            }
          />
        </div>

        <p role="status" className="mt-4 text-sm font-semibold text-gb-mute empty:hidden">
          {found && found.total > 0 && t("flashcards:list.decksFound", { count: found.total })}
        </p>

        {!found && (failed ? <LoadFailed onRetry={() => void load()} /> : <LoadingRows />)}

        {found && found.listings.length > 0 && (
          <div className="mt-3 flex flex-col gap-3">
            {found.listings.map((deck) => (
              <CommunityListingCard
                key={deck.id}
                title={deck.name}
                creator={deck.creator.displayName}
                thumbnailUrl={deck.coverImageUrl}
                rating={deck.rating}
                reviewCount={formatCount(deck.reviewCount)}
                downloads={t("community:downloads", { count: deck.purchaseCount })}
                onClick={() => navigate(`/community/${deck.id}`)}
                onAdd={() => addDeck(deck.id)}
              />
            ))}
            {found.listings.length < found.total && (
              <Button variant="secondary" fullWidth onClick={() => void loadMore()} disabled={loadingMore}>
                {loadingMore ? t("common:loading") : t("community:loadMore")}
              </Button>
            )}
          </div>
        )}

        {found?.listings.length === 0 && (
          <div role="status" className="flex flex-col items-start gap-3 py-8">
            <p className="text-base text-gb-mute">{t("community:noDecksFound")}</p>
            {(filterOn || query !== "") && (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch("");
                  setQuery("");
                  setCategory("all");
                  setMinRating(0);
                }}
              >
                {t("flashcards:list.showAll")}
              </Button>
            )}
          </div>
        )}
      </PageBody>
    </div>
  );
}
