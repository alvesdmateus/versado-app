import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { Button, Chip } from "@versado/ui";
import { DuePill } from "@/components/learning/ui";
import { DropdownMenu, type DropdownMenuItem } from "@/components/shared/DropdownMenu";
import type { FlashcardResponse } from "@/lib/deck-api";
import { FilterGroup, ListTools, SortField } from "./ListTools";
import { Rows } from "./rows";
import { SectionHeading } from "./SectionHeading";

/** Fewer cards than this are read faster than searched. */
const SEARCH_FROM = 10;
const OPTIONS_FROM = 20;

const SORTS = ["due", "newest", "oldest", "front"] as const;
type Sort = (typeof SORTS)[number];
const LEVELS = ["easy", "medium", "hard"] as const;
type Level = (typeof LEVELS)[number];

interface DeckCardsProps {
  cards: FlashcardResponse[];
  dueIds: ReadonlySet<string>;
  onOpen: (card: FlashcardResponse) => void;
  /** The ways to add cards. */
  addItems: DropdownMenuItem[];
}

/** The cards of one deck, the ones that are due on top. A row opens its card. */
export function DeckCards({ cards, dueIds, onOpen, addItems }: DeckCardsProps) {
  const { t } = useTranslation(["flashcards", "decks"]);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("due");
  const [level, setLevel] = useState<Level | null>(null);
  const [tags, setTags] = useState<string[]>([]);

  const allTags = useMemo(() => [...new Set(cards.flatMap((card) => card.tags))].sort(), [cards]);
  const query = search.trim().toLowerCase();

  const shown = useMemo(() => {
    const newest = (a: FlashcardResponse, b: FlashcardResponse) => b.createdAt.localeCompare(a.createdAt);
    const compare: Record<Sort, typeof newest> = {
      due: (a, b) => Number(dueIds.has(b.id)) - Number(dueIds.has(a.id)) || newest(a, b),
      newest,
      oldest: (a, b) => newest(b, a),
      front: (a, b) => a.front.localeCompare(b.front),
    };
    return cards
      .filter((card) => card.front.toLowerCase().includes(query) || card.back.toLowerCase().includes(query))
      .filter((card) => level === null || card.difficulty === level)
      .filter((card) => tags.length === 0 || tags.some((tag) => card.tags.includes(tag)))
      .sort(compare[sort]);
  }, [cards, dueIds, query, level, tags, sort]);

  const hasOptions = cards.length >= OPTIONS_FROM;
  const addMenu = (
    <DropdownMenu
      label={t("deck.add")}
      triggerClassName="flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-control border border-gb-seam px-3 text-base font-semibold text-gb-ink transition-colors hover:border-gb-mute active:bg-gb-sunk"
      trigger={
        <>
          <Plus className="h-5 w-5 shrink-0" aria-hidden />
          {/* Beside search and the filter button a phone has no room for the word */}
          {!hasOptions && t("deck.add")}
        </>
      }
      items={addItems}
    />
  );

  const filterOn = level !== null || tags.length > 0;
  // A mark on every row says nothing: it is there to tell due cards from the rest
  const markDue = dueIds.size > 0 && dueIds.size < cards.length;

  return (
    <section>
      <SectionHeading id="cards-heading" className="mt-8" label={t("deck.cards")} count={cards.length} />
      <div className="mb-1 mt-3">
        {cards.length >= SEARCH_FROM ? (
          <ListTools
            searchLabel={t("list.searchCards")}
            search={search}
            onSearch={setSearch}
            filterOn={filterOn}
            action={addMenu}
            options={
              hasOptions && (
                <>
                  <SortField
                    value={sort}
                    onChange={setSort}
                    options={SORTS.map((value) => ({ value, label: t(`sort.${value}`) }))}
                  />
                  <FilterGroup label={t("list.difficulty")}>
                    {LEVELS.map((value) => (
                      <Chip key={value} selected={level === value} onClick={() => setLevel(level === value ? null : value)}>
                        {t(`decks:cardFilters.${value}`)}
                      </Chip>
                    ))}
                  </FilterGroup>
                  {allTags.length > 0 && (
                    <FilterGroup label={t("list.tags")}>
                      {allTags.map((tag) => (
                        <Chip
                          key={tag}
                          selected={tags.includes(tag)}
                          onClick={() => setTags(tags.includes(tag) ? tags.filter((x) => x !== tag) : [...tags, tag])}
                        >
                          #{tag}
                        </Chip>
                      ))}
                    </FilterGroup>
                  )}
                </>
              )
            }
          />
        ) : (
          <div className="flex justify-end">{addMenu}</div>
        )}
        <p role="status" className="sr-only">
          {(query || filterOn) && t("list.cardsFound", { count: shown.length })}
        </p>
      </div>

      {shown.length === 0 ? (
        <div className="flex flex-col items-start gap-3 py-8">
          <p className="text-base text-gb-mute">{t("list.noCards")}</p>
          <Button
            variant="secondary"
            onClick={() => {
              setSearch("");
              setLevel(null);
              setTags([]);
            }}
          >
            {t("list.showAll")}
          </Button>
        </div>
      ) : (
        <Rows labelledBy="cards-heading">
          {shown.map((card) => (
            <li key={card.id}>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => onOpen(card)}
                className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-control px-2 py-3.5 text-left transition-colors hover:bg-gb-sunk active:bg-gb-sunk"
              >
                <span className="min-w-0 flex-1 wrap-anywhere">
                  <span className="line-clamp-2 text-base font-semibold text-gb-ink">{card.front}</span>
                  <span className="mt-0.5 line-clamp-2 text-sm text-gb-mute">{card.back}</span>
                </span>
                {markDue && dueIds.has(card.id) && <DuePill>{t("deck.cardDue")}</DuePill>}
              </button>
            </li>
          ))}
        </Rows>
      )}
    </section>
  );
}
