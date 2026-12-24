import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Trash2, MoreVertical, Flag, Ban } from "lucide-react";
import type { MarketplaceReview } from "@/lib/marketplace-api";
import { ConfirmDialog, DropdownMenu } from "@/components/shared";
import { StarRating } from "./StarRating";

interface ReviewListProps {
  reviews: MarketplaceReview[];
  currentUserId?: string;
  onDelete?: (reviewId: string) => void;
  onReportReview?: (reviewId: string, userName: string) => void;
  onBlockUser?: (userId: string, userName: string) => void;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getInitial(name: string): string {
  return name.charAt(0).toUpperCase();
}

export function ReviewList({ reviews, currentUserId, onDelete, onReportReview, onBlockUser }: ReviewListProps) {
  const { t } = useTranslation(["community", "common"]);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  if (reviews.length === 0) {
    return (
      <p className="text-center text-sm text-neutral-400">{t("community:noReviews")}</p>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        {reviews.map((review) => (
          <div key={review.id} className="rounded-lg bg-neutral-0 p-3 shadow-card">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-100 text-sm font-bold text-primary-600">
                {getInitial(review.userName)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-neutral-900">
                  {review.userName}
                </p>
                <div className="flex flex-wrap items-center gap-x-2">
                  <StarRating rating={review.rating} size="sm" />
                  <span className="text-xs text-neutral-400">
                    {formatDate(review.createdAt)}
                  </span>
                </div>
              </div>
              {currentUserId && review.userId === currentUserId && onDelete && (
                <button
                  onClick={() => setDeleteTarget(review.id)}
                  className="rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-error-50 hover:text-error-500"
                  aria-label={t("community:deleteReviewLabel")}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              {currentUserId && review.userId !== currentUserId && (onReportReview || onBlockUser) && (
                <DropdownMenu
                  label={t("common:menu.more")}
                  triggerClassName="grid size-11 place-items-center"
                  trigger={
                    <span className="rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-neutral-100">
                      <MoreVertical className="h-4 w-4" />
                    </span>
                  }
                  items={[
                    ...(onReportReview
                      ? [{
                          label: t("common:menu.reportReview"),
                          icon: <Flag className="h-4 w-4" />,
                          onClick: () => onReportReview(review.id, review.userName),
                        }]
                      : []),
                    ...(onBlockUser
                      ? [{
                          label: t("common:menu.blockUser"),
                          icon: <Ban className="h-4 w-4" />,
                          onClick: () => onBlockUser(review.userId, review.userName),
                          variant: "danger" as const,
                        }]
                      : []),
                  ]}
                />
              )}
            </div>
            {review.comment && (
              <p className="mt-2 text-sm text-neutral-600">{review.comment}</p>
            )}
          </div>
        ))}
      </div>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget && onDelete) {
            onDelete(deleteTarget);
            setDeleteTarget(null);
          }
        }}
        title={t("community:deleteReviewTitle")}
        message={t("community:deleteReviewMessage")}
        confirmLabel={t("common:actions.delete")}
        variant="danger"
      />
    </>
  );
}
