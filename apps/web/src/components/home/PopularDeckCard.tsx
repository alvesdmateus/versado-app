import { Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PopularDeck } from "@/lib/social-api";
import { GetDeckButton } from "@/components/marketplace/GetDeckButton";

interface PopularDeckCardProps {
  deck: PopularDeck;
  onClick: () => void;
  /** Answers whether the deck is in the library now. */
  onAdd?: () => Promise<boolean>;
}

export function PopularDeckCard({ deck, onClick, onAdd }: PopularDeckCardProps) {
  const { t } = useTranslation("community");
  return (
    // As on CommunityListingCard, the title's button covers the card and Get is a button of its own.
    <article className="relative flex h-full w-44 flex-shrink-0 flex-col overflow-hidden rounded-xl bg-neutral-0 text-left shadow-card transition-shadow hover:shadow-card-hover">
      {deck.coverImageUrl && <img src={deck.coverImageUrl} alt="" className="h-24 w-full bg-neutral-200 object-cover" />}
      <div className="flex flex-1 flex-col p-3">
        <h3 className="text-sm font-semibold text-neutral-900">
          <button type="button" onClick={onClick} className="line-clamp-2 min-h-6 text-left wrap-anywhere after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-band-blue">
            {deck.name}
          </button>
        </h3>
        <p className="mt-0.5 truncate text-xs text-neutral-500">{t("byCreator", { name: deck.creator.displayName })}</p>
        <div className="mt-auto flex items-center justify-between pt-2">
          {deck.rating > 0 && (
            <div className="flex items-center gap-1">
              <Star aria-hidden className="h-3 w-3 fill-warning-500 text-warning-500" />
              <span className="text-xs font-medium text-neutral-700">{deck.rating.toFixed(1)}</span>
            </div>
          )}
          {onAdd && <GetDeckButton title={deck.name} onAdd={onAdd} />}
        </div>
      </div>
    </article>
  );
}
