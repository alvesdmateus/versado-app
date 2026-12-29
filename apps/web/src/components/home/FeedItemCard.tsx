import { useTranslation } from "react-i18next";
import type { FeedItem } from "@/lib/social-api";
import { GetDeckButton } from "@/components/marketplace/GetDeckButton";

interface FeedItemCardProps {
  item: FeedItem;
  onDeckClick: (deckId: string) => void;
  /** Answers whether the deck is in the library now. */
  onAdd?: () => Promise<boolean>;
}

export function FeedItemCard({ item, onDeckClick, onAdd }: FeedItemCardProps) {
  const { t } = useTranslation(["home", "community"]);
  const initial = item.creator.displayName.charAt(0).toUpperCase();
  function timeAgo(date: string): string {
    const seconds = Math.floor(
      (Date.now() - new Date(date).getTime()) / 1000
    );
    if (seconds < 60) return t("time.justNow");
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return t("time.minutesAgo", { minutes });
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return t("time.hoursAgo", { hours });
    const days = Math.floor(hours / 24);
    if (days < 7) return t("time.daysAgo", { days });
    const weeks = Math.floor(days / 7);
    return t("time.weeksAgo", { weeks });
  }

  return (
    // As on CommunityListingCard, the deck's button covers the card and Get is a button of its own.
    <article
      className="relative flex gap-3 rounded-xl bg-neutral-0 p-4 text-left shadow-card transition-all hover:shadow-card-hover active:scale-[0.99]"
    >
      {/* Avatar */}
      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-bold text-primary-600">
        {item.creator.avatarUrl ? (
          <img
            src={item.creator.avatarUrl}
            alt=""
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          initial
        )}
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <p className="text-sm text-neutral-900">
          <span className="font-semibold">{item.creator.displayName}</span>
          {t("feed.published")}
          <button
            type="button"
            onClick={() => onDeckClick(item.deck.id)}
            className="text-left font-semibold wrap-anywhere after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-band-blue"
          >
            {item.deck.name}
          </button>
        </p>
        <p className="mt-0.5 text-xs text-neutral-400">
          {timeAgo(item.deck.updatedAt)}
          {item.matchReason === "followed_tag" && item.matchedTag && (
            <span>
              {" "}
              &middot;{t("feed.via")}
              <span className="text-primary-500">#{item.matchedTag}</span>
            </span>
          )}
        </p>

        {/* Mini deck preview */}
        <div className="mt-2 flex items-center gap-2 rounded-lg bg-neutral-50 p-2">
          {item.deck.coverImageUrl && (
            <img src={item.deck.coverImageUrl} alt="" className="h-10 w-10 flex-shrink-0 rounded-md bg-neutral-200 object-cover" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-neutral-700">
              {t("community:cards", { count: item.deck.cardCount })}
            </p>
            {item.deck.tags.length > 0 && (
              <div className="mt-0.5 flex gap-1 overflow-hidden">
                {item.deck.tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="flex-shrink-0 rounded-full bg-neutral-100 px-1.5 py-0.5 text-[10px] text-neutral-500"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>
          {onAdd && <GetDeckButton title={item.deck.name} onAdd={onAdd} />}
        </div>
      </div>
    </article>
  );
}
