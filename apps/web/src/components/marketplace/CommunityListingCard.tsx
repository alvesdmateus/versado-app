import { useState } from "react";
import { Star, Download, Layers, Plus, Check, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";

export interface CommunityListingCardProps {
  title: string;
  creator: string;
  thumbnailUrl: string | null;
  gradient?: string;
  rating: number;
  reviewCount: string;
  downloads: string;
  onClick?: () => void;
  onAdd?: () => Promise<void>;
}

export function CommunityListingCard({
  title,
  creator,
  thumbnailUrl,
  gradient = "from-primary-100 to-primary-200",
  rating,
  reviewCount,
  downloads,
  onClick,
  onAdd,
}: CommunityListingCardProps) {
  const { t } = useTranslation("community");
  const [isAdding, setIsAdding] = useState(false);
  const [isAdded, setIsAdded] = useState(false);

  async function handleAdd() {
    if (!onAdd || isAdding || isAdded) return;
    setIsAdding(true);
    try {
      await onAdd();
      setIsAdded(true);
    } finally {
      setIsAdding(false);
    }
  }

  return (
    // The title's button covers the whole card; Get sits above it as a button of its own.
    <article
      className="@container relative flex gap-3 rounded-xl bg-neutral-0 p-3 text-left shadow-card transition-all hover:shadow-card-hover active:scale-[0.99]"
    >
      {/* Thumbnail */}
      <div className="hidden h-20 w-20 flex-shrink-0 @min-[14rem]:block overflow-hidden rounded-lg bg-neutral-200">
        {thumbnailUrl ? (
          <img src={thumbnailUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${gradient}`}>
            <Layers className="h-6 w-6 text-white/40" />
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Title + Free badge */}
        <div className="flex flex-wrap items-start gap-2">
          <h3 className="min-w-0 flex-1 basis-24 text-sm font-bold text-neutral-900">
            <button type="button" onClick={onClick} className="line-clamp-2 min-h-6 text-left wrap-anywhere after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-band-blue">
              {title}
            </button>
          </h3>
          <span className="flex-shrink-0 rounded-full bg-success-100 px-2 py-0.5 text-xs font-bold text-success-700">
            {t("free")}
          </span>
        </div>

        {/* Creator */}
        <p className="mt-0.5 text-xs text-neutral-500">{t("byCreator", { name: creator })}</p>

        {/* Stats + Add button */}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3">
          <div className="flex items-center gap-1">
            <Star className="h-3.5 w-3.5 fill-warning-500 text-warning-500" />
            <span className="text-xs font-semibold text-neutral-700">{rating}</span>
            <span className="text-xs text-neutral-400">({reviewCount})</span>
          </div>
          <div className="flex items-center gap-1">
            <Download className="h-3.5 w-3.5 text-neutral-400" />
            <span className="text-xs text-neutral-400">{downloads}</span>
          </div>
          {onAdd && (
            <button
              type="button"
              onClick={handleAdd}
              aria-label={`${t(isAdded ? "added" : "get")}: ${title}`}
              aria-busy={isAdding}
              // The ::before box grows the touch target to 44px without growing the pill.
              className={`relative z-10 ml-auto flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors before:absolute before:-inset-x-1 before:-inset-y-2.5 ${
                isAdded
                  ? "bg-success-100 text-success-700"
                  : "bg-primary-500 text-white hover:bg-primary-600 active:bg-primary-700"
              }`}
            >
              {isAdding ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : isAdded ? (
                <>
                  <Check className="h-3 w-3" />
                  {t("added")}
                </>
              ) : (
                <>
                  <Plus className="h-3 w-3" />
                  {t("get")}
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
