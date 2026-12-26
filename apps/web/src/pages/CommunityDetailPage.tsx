import { useCallback, useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Download, Layers, MoreVertical, Flag, Ban } from "lucide-react";
import { Button } from "@versado/ui";
import {
  marketplaceApi,
  type MarketplaceDetail,
  type MarketplaceReview,
} from "@/lib/marketplace-api";
import { blocksApi } from "@/lib/blocks-api";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/contexts/ToastContext";
import { useErrorNotification } from "@/contexts/ErrorNotificationContext";
import { DropdownMenu, ConfirmDialog, ReportModal } from "@/components/shared";
import { PageBody, PageHeader } from "@/components/flashcards/PageHeader";
import { LoadFailed, LoadingRows } from "@/components/flashcards/page-states";
import { StarRating } from "@/components/marketplace/StarRating";
import { SampleCardList } from "@/components/marketplace/SampleCardList";
import { ReviewList } from "@/components/marketplace/ReviewList";
import { ReviewForm } from "@/components/marketplace/ReviewForm";

export function CommunityDetailPage() {
  const { deckId } = useParams<{ deckId: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation(["community", "common"]);
  const { user } = useAuth();
  const { showToast } = useToast();
  const { showErrorNotification } = useErrorNotification();

  const [detail, setDetail] = useState<MarketplaceDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [allSamples, setAllSamples] = useState(false);
  const [isAdding, setIsAdding] = useState(false);

  // Report & block state
  const [reportTarget, setReportTarget] = useState<{
    type: "deck" | "review" | "user";
    id: string;
    name: string;
  } | null>(null);
  const [blockTarget, setBlockTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [isBlocking, setIsBlocking] = useState(false);

  const load = useCallback(() => {
    if (!deckId) return;
    let left = false;
    setDetail(null);
    setFailed(false);
    setAllSamples(false);
    marketplaceApi
      .getDetail(deckId)
      .then((loaded) => !left && setDetail(loaded))
      .catch((err) => {
        if (left) return;
        if (err instanceof ApiError && err.status === 404) navigate("/not-found", { replace: true });
        else setFailed(true);
      });
    return () => {
      left = true;
    };
  }, [deckId, navigate]);

  useEffect(() => load(), [load]);

  async function handleAddToLibrary() {
    if (!deckId) return;
    setIsAdding(true);
    try {
      const { clonedDeckId } = await marketplaceApi.addToLibrary(deckId);
      showToast(t("community:addedToLibrary"));
      navigate(`/decks/${clonedDeckId}`);
    } catch (err) {
      if (err instanceof ApiError && err.code === "ALREADY_PURCHASED") {
        showToast(t("community:alreadyInLibraryToast"), "info");
      } else {
        showErrorNotification(err, { onRetry: handleAddToLibrary });
      }
    } finally {
      setIsAdding(false);
    }
  }

  function handleReviewSubmitted(review: MarketplaceReview) {
    if (!detail) return;
    const filtered = detail.reviews.filter((r) => r.userId !== review.userId);
    const isUpdate = detail.reviews.length !== filtered.length;
    setDetail({
      ...detail,
      reviews: [review, ...filtered],
      reviewCount: isUpdate ? detail.reviewCount : detail.reviewCount + 1,
    });
  }

  async function handleReviewDeleted(reviewId: string) {
    if (!detail || !deckId) return;
    try {
      await marketplaceApi.deleteReview(deckId);
      setDetail({
        ...detail,
        reviews: detail.reviews.filter((r) => r.id !== reviewId),
        reviewCount: Math.max(0, detail.reviewCount - 1),
      });
      showToast(t("community:reviewDeleted"));
    } catch (err) {
      showErrorNotification(err);
    }
  }

  async function handleBlock() {
    if (!blockTarget) return;
    setIsBlocking(true);
    try {
      await blocksApi.blockUser(blockTarget.id);
      showToast(t("common:block.success", { name: blockTarget.name }));
      setBlockTarget(null);
      navigate("/community", { replace: true });
    } catch {
      showToast(t("common:block.error"), "error");
    } finally {
      setIsBlocking(false);
    }
  }

  if (!detail)
    return (
      <div className="gb-surface">
        <PageHeader title={t("community:heading")} backTo="/community" />
        <PageBody>{failed ? <LoadFailed onRetry={() => void load()} /> : <LoadingRows panel />}</PageBody>
      </div>
    );

  const existingReview = user ? detail.reviews.find((r) => r.userId === user.id) : null;
  // One card says what the deck is like before the button; the rest open on request.
  const samples = allSamples ? detail.sampleCards : detail.sampleCards.slice(0, 1);
  const moreSamples = detail.sampleCards.length - samples.length;

  return (
    <div className="gb-surface">
      <PageHeader title={t("community:heading")} backTo="/community" />
      <div className="mx-auto max-w-xl pb-10">
        {detail.coverImageUrl && (
          <img src={detail.coverImageUrl} alt="" className="mx-5 mt-4 h-40 w-[calc(100%-2.5rem)] rounded-panel object-cover" />
        )}

        {/* Info card */}
        <div className="mx-5 mt-4 rounded-xl bg-neutral-0 p-4 shadow-card">
          <div className="flex flex-wrap items-start justify-between">
            <div className="min-w-0 flex-1 basis-32">
              <h2 className="text-xl font-extrabold text-gb-ink wrap-anywhere">
                {detail.name}
              </h2>
              <p className="mt-0.5 text-sm text-neutral-500">
                {t("community:byCreator", { name: detail.creator.displayName })}
              </p>
            </div>
            {!detail.isOwner && (
              <DropdownMenu
                label={t("common:menu.more")}
                triggerClassName="grid size-11 place-items-center"
                trigger={
                  <span className="rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-neutral-100">
                    <MoreVertical className="h-5 w-5" />
                  </span>
                }
                items={[
                  {
                    label: t("common:menu.reportDeck"),
                    icon: <Flag className="h-4 w-4" />,
                    onClick: () =>
                      setReportTarget({ type: "deck", id: detail.id, name: detail.name }),
                  },
                  {
                    label: t("common:menu.reportUser"),
                    icon: <Flag className="h-4 w-4" />,
                    onClick: () =>
                      setReportTarget({
                        type: "user",
                        id: detail.creator.id,
                        name: detail.creator.displayName,
                      }),
                  },
                  {
                    label: t("common:menu.blockUser"),
                    icon: <Ban className="h-4 w-4" />,
                    onClick: () =>
                      setBlockTarget({
                        id: detail.creator.id,
                        name: detail.creator.displayName,
                      }),
                    variant: "danger",
                  },
                ]}
              />
            )}
            <span className="flex-shrink-0 rounded-full bg-success-100 px-3 py-1 text-sm font-bold text-success-700">
              {t("free")}
            </span>
          </div>

          {detail.description && (
            <p className="mt-3 text-sm text-neutral-600">{detail.description}</p>
          )}

          {/* Stats row */}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
            <div className="flex items-center gap-1">
              {detail.reviewCount > 0 ? (
                <>
                  <StarRating rating={detail.rating} size="sm" showValue />
                  <span className="text-xs text-neutral-400">({detail.reviewCount})</span>
                </>
              ) : (
                <span className="text-xs text-neutral-500">{t("noReviews")}</span>
              )}
            </div>
            <div className="flex items-center gap-1 text-xs text-neutral-500">
              <Download aria-hidden className="h-3.5 w-3.5" />
              <span>{t("downloads", { count: detail.purchaseCount })}</span>
            </div>
            <div className="flex items-center gap-1 text-xs text-neutral-500">
              <Layers aria-hidden className="h-3.5 w-3.5" />
              <span>{t("cards", { count: detail.cardCount })}</span>
            </div>
          </div>

          {/* Tags */}
          {detail.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {detail.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs text-neutral-600"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {samples.length > 0 && (
          <section aria-labelledby="samples" className="mx-5 mt-6">
            <h3 id="samples" className="mb-3 text-sm font-semibold text-neutral-700">
              {t("sampleCards")}
            </h3>
            <SampleCardList cards={samples} />
            {moreSamples > 0 && (
              <Button variant="ghost" fullWidth className="mt-1" onClick={() => setAllSamples(true)}>
                {t("moreSamples", { count: moreSamples })}
              </Button>
            )}
          </section>
        )}

        <div className="mx-5 mt-4">
          {detail.isOwner ? (
            <Button variant="secondary" fullWidth disabled>
              {t("yourDeck")}
            </Button>
          ) : detail.isPurchased ? (
            <Button variant="secondary" fullWidth disabled>
              {t("alreadyInLibrary")}
            </Button>
          ) : (
            <Button fullWidth onClick={handleAddToLibrary} disabled={isAdding}>
              {isAdding ? t("adding") : t("addToLibrary")}
            </Button>
          )}
        </div>

        {/* Reviews */}
        <div className="mx-5 mt-6">
          <h3 className="mb-3 text-sm font-semibold text-neutral-700">
            {t("reviews", { count: detail.reviewCount })}
          </h3>

          {!detail.isOwner && !detail.isPurchased && (
            <p className="mb-4 text-sm text-gb-mute">{t("reviewAfterAdding")}</p>
          )}
          {!detail.isOwner && detail.isPurchased && (
            <div className="mb-4">
              <ReviewForm
                deckId={deckId!}
                existingReview={existingReview}
                onSubmitted={handleReviewSubmitted}
              />
            </div>
          )}

          <ReviewList
            reviews={detail.reviews}
            currentUserId={user?.id}
            onDelete={handleReviewDeleted}
            onReportReview={(reviewId, userName) =>
              setReportTarget({ type: "review", id: reviewId, name: userName })
            }
            onBlockUser={(userId, userName) =>
              setBlockTarget({ id: userId, name: userName })
            }
          />
        </div>

        {/* Report modal */}
        {reportTarget && (
          <ReportModal
            isOpen
            onClose={() => setReportTarget(null)}
            targetType={reportTarget.type}
            targetId={reportTarget.id}
            displayName={reportTarget.name}
          />
        )}

        {/* Block confirm dialog */}
        <ConfirmDialog
          isOpen={!!blockTarget}
          onClose={() => setBlockTarget(null)}
          onConfirm={handleBlock}
          title={t("common:block.title", { name: blockTarget?.name })}
          message={t("common:block.message")}
          confirmLabel={t("common:block.confirm")}
          variant="danger"
          isLoading={isBlocking}
        />
      </div>
    </div>
  );
}
