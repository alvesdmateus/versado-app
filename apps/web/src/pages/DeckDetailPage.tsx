import { useState, useEffect, useMemo, useCallback } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { MoreVertical, Pencil, Trash2, Share2, Sparkles, Download, FileText, Heart } from "lucide-react";
import type { DeckResponse, FlashcardResponse } from "@/lib/deck-api";
import type { DeckSchedule } from "@/lib/study-api";
import { ApiError } from "@/lib/api-client";
import { syncAwareApi } from "@/lib/sync-aware-api";
import { marketplaceApi } from "@/lib/marketplace-api";
import { profileApi } from "@/lib/profile-api";
import { useToast } from "@/contexts/ToastContext";
import { useErrorNotification } from "@/contexts/ErrorNotificationContext";
import { AddCardModal } from "@/components/decks/AddCardModal";
import { EditDeckModal } from "@/components/decks/EditDeckModal";
import { EditCardModal } from "@/components/decks/EditCardModal";
import { ShareDeckModal } from "@/components/marketplace/ShareDeckModal";
import { AIGenerateModal } from "@/components/decks/AIGenerateModal";
import { TextExtractModal } from "@/components/decks/TextExtractModal";
import { ExportDeckModal } from "@/components/decks/ExportDeckModal";
import { DeckCards } from "@/components/flashcards/DeckCards";
import { DeckStudyPanel } from "@/components/flashcards/DeckStudyPanel";
import { PageBody, PageHeader, useCameFrom } from "@/components/flashcards/PageHeader";
import { LoadingRows, StartPanel } from "@/components/flashcards/page-states";
import { ConfirmDialog, DropdownMenu, GoFluentModal } from "@/components/shared";
import { Button } from "@versado/ui";

export function DeckDetailPage() {
  const { deckId } = useParams<{ deckId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useTranslation(["decks", "flashcards"]);
  const cameFrom = useCameFrom();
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
  const [isGoFluentOpen, setIsGoFluentOpen] = useState(false);

  /** What is due here. Null while unknown: the page still works, its button just names no number. */
  const [schedule, setSchedule] = useState<DeckSchedule | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<string[] | null>(null);
  const isFavorite = favoriteIds?.includes(deckId ?? "") ?? false;
  const dueIds = useMemo(() => new Set(schedule?.dueCardIds), [schedule]);

  const loadSchedule = useCallback(async () => {
    if (!deckId) return;
    setSchedule(await syncAwareApi.getDeckSchedule(deckId).catch(() => null));
  }, [deckId]);

  useEffect(() => {
    if (!deckId) return;
    profileApi
      .getPreferences()
      .then((prefs) => setFavoriteIds(prefs.favoriteDeckIds ?? []))
      .catch(() => {});
    Promise.all([syncAwareApi.getDeck(deckId), syncAwareApi.getCards(deckId), loadSchedule()])
      .then(([d, c]) => {
        setDeck(d);
        setCards(c);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) {
          navigate("/not-found", { replace: true });
        } else {
          navigate("/flashcards", { replace: true });
        }
      })
      .finally(() => setIsLoading(false));
  }, [deckId, navigate, loadSchedule]);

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
      navigate("/flashcards", { replace: true });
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
      setEditingCard(null);
      void loadSchedule();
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

  async function toggleFavorite() {
    if (!deckId || !favoriteIds) return;
    const next = isFavorite ? favoriteIds.filter((id) => id !== deckId) : [...favoriteIds, deckId];
    setFavoriteIds(next);
    try {
      await profileApi.updatePreferences({ favoriteDeckIds: next });
    } catch {
      setFavoriteIds(favoriteIds);
      showToast(t("flashcards:deck.favoriteFailed"), "error");
    }
  }

  function handleCardsAdded(added: FlashcardResponse[]) {
    setCards((prev) => [...prev, ...added]);
    void loadSchedule(); // new cards are due at once
  }

  const isShared = deck?.visibility === "marketplace";

  if (isLoading) {
    return (
      <div className="gb-surface">
        <PageHeader backTo={cameFrom} />
        <PageBody>
          <LoadingRows panel rows={5} />
        </PageBody>
      </div>
    );
  }

  if (!deck) return null;

  const addItems = [
    { label: t("flashcards:deck.write"), icon: <Pencil className="h-4 w-4" />, onClick: () => setIsAddCardOpen(true) },
    {
      label: t("flashcards:deck.generate"),
      icon: <Sparkles className="h-4 w-4" />,
      onClick: () => setIsAIGenerateOpen(true),
    },
    {
      label: t("flashcards:deck.extract"),
      icon: <FileText className="h-4 w-4" />,
      onClick: () => setIsTextExtractOpen(true),
    },
  ];

  const favoriteItem = {
    label: t(isFavorite ? "grid.removeFavorite" : "grid.addFavorite"),
    icon: <Heart className={isFavorite ? "h-4 w-4 fill-current" : "h-4 w-4"} />,
    onClick: () => void toggleFavorite(),
  };

  return (
    <div className="gb-surface">
      <PageHeader
        backTo={cameFrom}
        action={
          <DropdownMenu
            label={t("flashcards:deck.menu")}
            triggerClassName="flex h-11 w-11 items-center justify-center rounded-control text-gb-ink transition-colors hover:bg-gb-sunk active:bg-gb-seam"
            trigger={<MoreVertical className="h-5 w-5" aria-hidden />}
            items={[
              { label: t("detail.edit"), icon: <Pencil className="h-4 w-4" />, onClick: () => setIsEditDeckOpen(true) },
              ...(favoriteIds ? [favoriteItem] : []),
              {
                label: t(isShared ? "detail.unshareCommunity" : "detail.shareCommunity"),
                icon: <Share2 className="h-4 w-4" />,
                onClick: () => (isShared ? void handleUnshare() : setIsListModalOpen(true)),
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
        }
      />

      <PageBody>
        <h1 className="mt-6 text-display font-extrabold text-balance wrap-anywhere">{deck.name}</h1>
        {deck.description && <p className="mt-2 text-sm text-gb-mute wrap-anywhere">{deck.description}</p>}

        {cards.length === 0 ? (
          <StartPanel title={t("flashcards:deck.emptyTitle")} body={t("flashcards:deck.emptyBody")}>
            <Button size="lg" fullWidth onClick={() => setIsAddCardOpen(true)}>
              {t("flashcards:deck.write")}
            </Button>
            {addItems.slice(1).map((item) => (
              <Button key={item.label} variant="ghost" fullWidth onClick={item.onClick}>
                {item.label}
              </Button>
            ))}
          </StartPanel>
        ) : (
          <>
            <DeckStudyPanel
              deckId={deck.id}
              total={cards.length}
              mastered={schedule?.mastered ?? deck.stats.masteredCards}
              schedule={schedule}
            />
            <DeckCards
              cards={cards}
              dueIds={dueIds}
              onOpen={setEditingCard}
              addItems={addItems}
            />
          </>
        )}
      </PageBody>

      {/* Add Card Modal */}
      <AddCardModal
        isOpen={isAddCardOpen}
        onClose={() => setIsAddCardOpen(false)}
        deckId={deckId!}
        onAdded={handleCardsAdded}
        onLimitReached={() => setIsGoFluentOpen(true)}
      />

      {/* AI Generate Modal */}
      <AIGenerateModal
        isOpen={isAIGenerateOpen}
        onClose={() => setIsAIGenerateOpen(false)}
        deckId={deckId!}
        onGenerated={(newCards) => {
          handleCardsAdded(newCards);
          setIsAIGenerateOpen(false);
        }}
      />

      {/* Text Extract Modal */}
      <TextExtractModal
        isOpen={isTextExtractOpen}
        onClose={() => setIsTextExtractOpen(false)}
        deckId={deckId!}
        onGenerated={(newCards) => {
          handleCardsAdded(newCards);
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
          onDelete={() => setDeleteCardId(editingCard.id)}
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
