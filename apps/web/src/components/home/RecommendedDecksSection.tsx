import { Hash } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PopularDeck } from "@/lib/social-api";
import { CommunityListingCard } from "@/components/marketplace/CommunityListingCard";
import { SectionHeader } from "./SectionHeader";
import { EmptyState } from "@/components/shared";

interface RecommendedDecksSectionProps {
  decks: PopularDeck[];
  hasFollowedTags: boolean;
  onDeckClick: (deckId: string) => void;
  onAddDeck?: (deckId: string) => Promise<boolean>;
}

export function RecommendedDecksSection({
  decks,
  hasFollowedTags,
  onDeckClick,
  onAddDeck,
}: RecommendedDecksSectionProps) {
  const { t } = useTranslation(["home", "community"]);

  return (
    <section className="mt-6">
      <SectionHeader title={t("recommendedForYou")} />
      <div className="mt-3 flex flex-col gap-2 px-5">
        {decks.length === 0 ? (
          !hasFollowedTags ? (
            <EmptyState
              icon={<Hash className="h-10 w-10" />}
              title={t("followTopicsTitle")}
              description={t("followTopicsDesc")}
            />
          ) : (
            <p className="py-6 text-center text-sm text-neutral-400">
              {t("noRecommendations")}
            </p>
          )
        ) : (
          decks.map((deck) => (
            <CommunityListingCard
              key={deck.id}
              title={deck.name}
              creator={deck.creator.displayName}
              thumbnailUrl={deck.coverImageUrl}
              rating={deck.rating}
              downloads={t("community:downloads", { count: deck.purchaseCount })}
              onClick={() => onDeckClick(deck.id)}
              onAdd={onAddDeck ? () => onAddDeck(deck.id) : undefined}
            />
          ))
        )}
      </div>
    </section>
  );
}
