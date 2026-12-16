import { useState, useEffect, useMemo, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Plus, X, BookOpen, Layers, Pencil, Trash2, Share2, Sparkles, Download, FileText } from "lucide-react";
import type { DeckResponse, FlashcardResponse } from "@/lib/deck-api";
import { ApiError } from "@/lib/api-client";
import { syncAwareApi } from "@/lib/sync-aware-api";
import { marketplaceApi } from "@/lib/marketplace-api";
import { useToast } from "@/contexts/ToastContext";
import { useErrorNotification } from "@/contexts/ErrorNotificationContext";
import { DeckDetailHeader } from "@/components/decks/DeckDetailHeader";
import { CardListItem } from "@/components/decks/CardListItem";
import { AddCardModal } from "@/components/decks/AddCardModal";
import { EditDeckModal } from "@/components/decks/EditDeckModal";
import { EditCardModal } from "@/components/decks/EditCardModal";
import { ShareDeckModal } from "@/components/marketplace/ShareDeckModal";
import { AIGenerateModal } from "@/components/decks/AIGenerateModal";
import { TextExtractModal } from "@/components/decks/TextExtractModal";
import { ExportDeckModal } from "@/components/decks/ExportDeckModal";
import { CardFilters } from "@/components/decks/CardFilters";
import { EmptyState, ConfirmDialog, CardListSkeleton, GoFluentModal } from "@/components/shared";
import { Button } from "@versado/ui";

export function DeckDetailPage() {
  const { deckId } = useParams<{ deckId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useTranslation("decks");
  const { showToast } = useToast();
  const { showErrorNotification } = useErrorNotification();

  const [deck, setDeck] = useState<DeckResponse | null>(null);
  const [cards, setCards] = useState<FlashcardResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [isAddCardOpen, setIsAddCardOpen] = useState(false);
  const [isEditDeckOpen, setIsEditDeckOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<FlashcardResponse | null>(null);
  const [deleteCardId, setDeleteCardId] = useState<string | null>(null);
  const [isDeletingDeck, setIsDeletingDeck] = useState(false);
  const [isDeleteDeckOpen, setIsDeleteDeckOpen] = useState(false);
  const [isListModalOpen, setIsListModalOpen] = useState(false);
  const [isAIGenerateOpen, setIsAIGenerateOpen] = useState(false);
  const [isTextExtractOpen, setIsTextExtractOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isFabOpen, setIsFabOpen] = useState(false);
  const fabRef = useRef<HTMLButtonElement>(null);
  const [isGoFluentOpen, setIsGoFluentOpen] = useState(false);

  // Card filter state
  const [cardSearch, setCardSearch] = useState("");
  const [cardDifficulty, setCardDifficulty] = useState("all");
  const [cardSort, setCardSort] = useState("newest");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    cards.forEach((c) => c.tags.forEach((t) => tagSet.add(t)));
    return Array.from(tagSet).sort();
  }, [cards]);

  const filteredCards = useMemo(() => {
    let result = cards;

    if (cardSearch.trim()) {
      const q = cardSearch.toLowerCase();
      result = result.filter(
        (c) => c.front.toLowerCase().includes(q) || c.back.toLowerCase().includes(q)
      );
    }

    if (cardDifficulty !== "all") {
      result = result.filter((c) => c.difficulty === cardDifficulty);
    }

    if (selectedTags.length > 0) {
      result = result.filter((c) =>
        selectedTags.some((tag) => c.tags.includes(tag))
      );
    }

    result = [...result].sort((a, b) => {
      if (cardSort === "oldest") return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (cardSort === "a-z") return a.front.localeCompare(b.front);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return result;
  }, [cards, cardSearch, cardDifficulty, cardSort, selectedTags]);

  function handleTagToggle(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  useEffect(() => {
    if (!deckId) return;
    Promise.all([syncAwareApi.getDeck(deckId), syncAwareApi.getCards(deckId)])
      .then(([d, c]) => {
        setDeck(d);
        setCards(c);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) {
          navigate("/not-found", { replace: true });
        } else {
          navigate("/decks", { replace: true });
        }
      })
      .finally(() => setIsLoading(false));
  }, [deckId, navigate]);

  useEffect(() => {
    if (searchParams.get("addCards") === "true") {
      setIsAddCardOpen(true);
      searchParams.delete("addCards");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  async function handleDeleteDeck() {
    if (!deckId) return;
    setIsDeletingDeck(true);
    try {
      await syncAwareApi.deleteDeck(deckId);
      showToast(t("detail.deckDeleted"));
      navigate("/decks", { replace: true });
    } catch (err) {
      showErrorNotification(err, { onRetry: handleDeleteDeck });
    } finally {
      setIsDeletingDeck(false);
      setIsDeleteDeckOpen(false);
    }
  }

  async function handleDeleteCard() {
    if (!deleteCardId) return;
    try {
      await syncAwareApi.deleteCard(deleteCardId);
      setCards((prev) => prev.filter((c) => c.id !== deleteCardId));
      showToast(t("detail.cardDeleted"));
    } catch (err) {
      showErrorNotification(err);
    } finally {
      setDeleteCardId(null);
    }
  }

  async function handleUnshare() {
    if (!deckId) return;
    try {
      await marketplaceApi.unlistDeck(deckId);
      setDeck((prev) => (prev ? { ...prev, visibility: "private" } : prev));
      showToast(t("detail.removedFromCommunity"));
    } catch (err) {
      showErrorNotification(err, { onRetry: handleUnshare });
    }
  }

  const isShared = deck?.visibility === "marketplace";

  if (isLoading) {
    return (
      <div className="pb-4">
        <div className="px-5 pt-4 pb-2">
          <div className="h-6 w-40 animate-pulse rounded bg-neutral-200" />
        </div>
        <CardListSkeleton />
      </div>
    );
  }

  if (!deck) return null;

  const total = deck.stats.totalCards;
  const mastered = deck.stats.masteredCards;
  const progress = total > 0 ? Math.round((mastered / total) * 100) : 0;

  return (
    <div className="pb-32">
      <DeckDetailHeader
        title={deck.name}
        onBack={() => navigate("/decks")}
        menuItems={[
          {
            label: t("detail.edit"),
            icon: <Pencil className="h-4 w-4" />,
            onClick: () => setIsEditDeckOpen(true),
          },
          isShared
            ? {
                label: t("detail.unshareCommunity"),
                icon: <Share2 className="h-4 w-4" />,
                onClick: handleUnshare,
              }
            : {
                label: t("detail.shareCommunity"),
                icon: <Share2 className="h-4 w-4" />,
                onClick: () => setIsListModalOpen(true),
              },
          {
            label: t("detail.exportDeck"),
            icon: <Download className="h-4 w-4" />,
            onClick: () => setIsExportOpen(true),
          },
          {
            label: t("detail.delete"),
            icon: <Trash2 className="h-4 w-4" />,
            onClick: () => setIsDeleteDeckOpen(true),
            variant: "danger",
          },
        ]}
      />

      {/* Deck info */}
      <div className="mx-5 rounded-xl bg-neutral-0 p-4 shadow-card">
        {deck.description && (
          <p className="mb-3 text-sm text-neutral-600">{deck.description}</p>
        )}
        <div className="flex items-center justify-between text-xs text-neutral-500">
          <div className="flex items-center gap-1.5">
            <Layers className="h-4 w-4" />
            <span>{total} {t("detail.cards")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span>{mastered} {t("detail.mastered")}</span>
            <span className="text-neutral-300">|</span>
            <span>{progress}% {t("detail.complete")}</span>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-100">
          <div
            className="h-full rounded-full bg-primary-500 transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Fixed Study Now bar */}
      <div className="fixed bottom-16 left-0 right-0 z-30 border-t border-neutral-100 bg-neutral-0/95 px-5 py-3 backdrop-blur-sm">
        <Button
          fullWidth
          onClick={() => navigate(`/study/${deckId}`)}
          disabled={total === 0}
        >
          <BookOpen className="h-4 w-4" />
          {t("detail.studyNow")}
        </Button>
      </div>

      {/* FAB overlay */}
      {isFabOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]"
          onClick={() => setIsFabOpen(false)}
        />
      )}

      {/* FAB menu items */}
      <div
        className={`fixed bottom-52 right-5 z-50 flex flex-col gap-3 transition-all duration-200 ${
          isFabOpen
            ? "pointer-events-auto visible translate-y-0 opacity-100"
            : "pointer-events-none invisible translate-y-4 opacity-0"
        }`}
      >
        {[
          { label: t("detail.addCards"), icon: <Plus className="h-5 w-5" />, onClick: () => { setIsFabOpen(false); setIsAddCardOpen(true); } },
          { label: t("detail.aiGenerate"), icon: <Sparkles className="h-5 w-5" />, onClick: () => { setIsFabOpen(false); setIsAIGenerateOpen(true); } },
          { label: t("detail.textExtract"), icon: <FileText className="h-5 w-5" />, onClick: () => { setIsFabOpen(false); setIsTextExtractOpen(true); } },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              fabRef.current?.focus(); // this menu hides, so dialogs give focus back to its button
              item.onClick();
            }}
            className="flex items-center gap-3 self-end"
          >
            <span className="rounded-lg bg-neutral-0 px-3 py-1.5 text-sm font-medium text-neutral-700 shadow-card">
              {item.label}
            </span>
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-0 text-primary-500 shadow-card">
              {item.icon}
            </span>
          </button>
        ))}
      </div>

      {/* FAB button */}
      <button
        ref={fabRef}
        type="button"
        aria-label={t("detail.addMenu")}
        aria-expanded={isFabOpen}
        onClick={() => setIsFabOpen((prev) => !prev)}
        className={`fixed bottom-36 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full shadow-card-lg transition-all active:scale-90 ${
          isFabOpen
            ? "bg-neutral-700 text-white rotate-0"
            : "bg-primary-500 text-white"
        }`}
      >
        {isFabOpen ? <X className="h-6 w-6" /> : <Plus className="h-6 w-6" />}
      </button>

      {/* Card list */}
      <div className="mt-6 px-5">
        <h2 className="mb-3 text-sm font-semibold text-neutral-700">
          {t("detail.cardsHeading")}{" "}
          {filteredCards.length !== cards.length
            ? `(${filteredCards.length} of ${cards.length})`
            : `(${cards.length})`}
        </h2>

        {cards.length === 0 ? (
          <EmptyState
            icon={<Layers className="h-10 w-10" />}
            title={t("detail.noCards")}
            description={t("detail.noCardsDesc")}
            action={{
              label: t("detail.addCards"),
              onClick: () => setIsAddCardOpen(true),
            }}
          />
        ) : (
          <>
            <CardFilters
              search={cardSearch}
              onSearchChange={setCardSearch}
              difficulty={cardDifficulty}
              onDifficultyChange={setCardDifficulty}
              sort={cardSort}
              onSortChange={setCardSort}
              allTags={allTags}
              selectedTags={selectedTags}
              onTagToggle={handleTagToggle}
            />
            <div className="mt-3 flex flex-col gap-2">
              {filteredCards.length === 0 ? (
                <p className="py-6 text-center text-sm text-neutral-400">
                  {t("detail.noCardsMatch")}
                </p>
              ) : (
                filteredCards.map((card) => (
                  <CardListItem
                    key={card.id}
                    card={card}
                    onEdit={(card) => setEditingCard(card)}
                    onDelete={(id) => setDeleteCardId(id)}
                  />
                ))
              )}
            </div>
          </>
        )}
      </div>

      {/* Add Card Modal */}
      <AddCardModal
        isOpen={isAddCardOpen}
        onClose={() => setIsAddCardOpen(false)}
        deckId={deckId!}
        onAdded={(newCards) => {
          setCards((prev) => [...prev, ...newCards]);
          setDeck((prev) =>
            prev
              ? {
                  ...prev,
                  stats: {
                    ...prev.stats,
                    totalCards: prev.stats.totalCards + newCards.length,
                    newCards: prev.stats.newCards + newCards.length,
                  },
                }
              : prev
          );
        }}
        onLimitReached={() => setIsGoFluentOpen(true)}
      />

      {/* AI Generate Modal */}
      <AIGenerateModal
        isOpen={isAIGenerateOpen}
        onClose={() => setIsAIGenerateOpen(false)}
        deckId={deckId!}
        onGenerated={(newCards) => {
          setCards((prev) => [...prev, ...newCards]);
          setDeck((prev) =>
            prev
              ? {
                  ...prev,
                  stats: {
                    ...prev.stats,
                    totalCards: prev.stats.totalCards + newCards.length,
                    newCards: prev.stats.newCards + newCards.length,
                  },
                }
              : prev
          );
          setIsAIGenerateOpen(false);
        }}
      />

      {/* Text Extract Modal */}
      <TextExtractModal
        isOpen={isTextExtractOpen}
        onClose={() => setIsTextExtractOpen(false)}
        deckId={deckId!}
        onGenerated={(newCards) => {
          setCards((prev) => [...prev, ...newCards]);
          setDeck((prev) =>
            prev
              ? {
                  ...prev,
                  stats: {
                    ...prev.stats,
                    totalCards: prev.stats.totalCards + newCards.length,
                    newCards: prev.stats.newCards + newCards.length,
                  },
                }
              : prev
          );
          setIsTextExtractOpen(false);
        }}
      />

      {/* Edit Deck Modal */}
      {deck && (
        <EditDeckModal
          isOpen={isEditDeckOpen}
          onClose={() => setIsEditDeckOpen(false)}
          deck={deck}
          onUpdated={(updated) => {
            setDeck(updated);
            setIsEditDeckOpen(false);
          }}
        />
      )}

      {/* Edit Card Modal */}
      {editingCard && (
        <EditCardModal
          isOpen={true}
          onClose={() => setEditingCard(null)}
          card={editingCard}
          onUpdated={(updated) => {
            setCards((prev) =>
              prev.map((c) => (c.id === updated.id ? updated : c))
            );
            setEditingCard(null);
          }}
        />
      )}

      {/* Delete Deck Confirm */}
      <ConfirmDialog
        isOpen={isDeleteDeckOpen}
        onClose={() => setIsDeleteDeckOpen(false)}
        onConfirm={handleDeleteDeck}
        title={t("deleteDeck.title")}
        message={t("deleteDeck.message")}
        confirmLabel={t("deleteDeck.confirm")}
        variant="danger"
        isLoading={isDeletingDeck}
      />

      {/* Delete Card Confirm */}
      <ConfirmDialog
        isOpen={deleteCardId !== null}
        onClose={() => setDeleteCardId(null)}
        onConfirm={handleDeleteCard}
        title={t("deleteCard.title")}
        message={t("deleteCard.message")}
        confirmLabel={t("deleteCard.confirm")}
        variant="danger"
      />

      {/* Export Deck Modal */}
      <ExportDeckModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        deck={deck}
        cards={cards}
      />

      {/* Share to Community Modal */}
      <ShareDeckModal
        isOpen={isListModalOpen}
        onClose={() => setIsListModalOpen(false)}
        deckId={deckId!}
        onShared={() => {
          setDeck((prev) =>
            prev ? { ...prev, visibility: "marketplace" } : prev
          );
          setIsListModalOpen(false);
        }}
      />

      <GoFluentModal
        isOpen={isGoFluentOpen}
        onClose={() => {
          setIsGoFluentOpen(false);
          setIsAddCardOpen(true); // back to the cards the limit turned away
        }}
        trigger="feature"
        limit="card"
      />
    </div>
  );
}
