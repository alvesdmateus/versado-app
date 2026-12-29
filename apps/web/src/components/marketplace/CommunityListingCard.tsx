import { Star, Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import { GetDeckButton } from "./GetDeckButton";

export interface CommunityListingCardProps {
  title: string;
  creator: string;
  thumbnailUrl: string | null;
  /** 0 when nobody has rated the deck; it is then left out. */
  rating: number;
  reviewCount?: string;
  downloads: string;
  onClick?: () => void;
  /** Answers whether the deck is in the library now. */
  onAdd?: () => Promise<boolean>;
}

export function CommunityListingCard({
  title,
  creator,
  thumbnailUrl,
  rating,
  reviewCount,
  downloads,
  onClick,
  onAdd,
}: CommunityListingCardProps) {
  const { t } = useTranslation("community");

  return (
    // The title's button covers the whole card; Get sits above it as a button of its own.
    <article className="@container relative flex gap-3 rounded-xl bg-neutral-0 p-3 text-left shadow-card transition-all hover:shadow-card-hover active:scale-[0.99]">
      {/* Only a real cover: the same stand-in on every deck tells nobody anything */}
      {thumbnailUrl && (
        <div className="hidden h-20 w-20 flex-shrink-0 overflow-hidden rounded-lg bg-neutral-200 @min-[14rem]:block">
          <img src={thumbnailUrl} alt="" className="h-full w-full object-cover" />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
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

        <p className="mt-0.5 text-xs text-neutral-500">{t("byCreator", { name: creator })}</p>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-3">
          {rating > 0 && (
            <div className="flex items-center gap-1">
              <Star aria-hidden className="h-3.5 w-3.5 fill-warning-500 text-warning-500" />
              <span className="text-xs font-semibold text-neutral-700">{rating}</span>
              {reviewCount && <span className="text-xs text-neutral-400">({reviewCount})</span>}
            </div>
          )}
          <div className="flex items-center gap-1">
            <Download aria-hidden className="h-3.5 w-3.5 text-neutral-400" />
            <span className="text-xs text-neutral-400">{downloads}</span>
          </div>
          {onAdd && <GetDeckButton title={title} onAdd={onAdd} />}
        </div>
      </div>
    </article>
  );
}
