import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronRight, Heart } from "lucide-react";
import { ProgressBar } from "@versado/ui";
import { DuePill } from "@/components/learning/ui";
import type { DeckSummary } from "@/lib/deck-summary";

/** Rows apart by a seam. No panels: a list is not a stack of cards. */
export function Rows({ children, labelledBy }: { children: ReactNode; labelledBy?: string }) {
  return (
    <ul aria-labelledby={labelledBy} className="divide-y divide-gb-seam">
      {children}
    </ul>
  );
}

const ROW = "group -mx-2 flex items-center gap-3 rounded-control px-2 transition-colors active:bg-gb-sunk";

function Chevron() {
  return <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-gb-mute transition-colors group-hover:text-gb-ink" />;
}

export function DeckRow({ deck, favorite = false }: { deck: DeckSummary; favorite?: boolean }) {
  const { t } = useTranslation("flashcards");
  const { pathname } = useLocation();
  return (
    <li>
      <Link to={`/decks/${deck.id}`} state={{ from: pathname }} className={`${ROW} py-4`}>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-base font-bold text-gb-ink wrap-anywhere">{deck.name}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-gb-mute">
            <span>{deck.cards > 0 ? t("masteredOf", { mastered: deck.mastered, total: deck.cards }) : t("noCards")}</span>
            {deck.due > 0 && <DuePill>{t("due", { count: deck.due })}</DuePill>}
            {favorite && (
              <span className="inline-flex items-center">
                <Heart aria-hidden className="h-3.5 w-3.5 fill-current" />
                <span className="sr-only">{t("favorite")}</span>
              </span>
            )}
          </span>
          <ProgressBar className="mt-2" value={deck.mastered} max={deck.cards} />
        </span>
        <Chevron />
      </Link>
    </li>
  );
}

/** A quiet way to another screen. */
export function LinkRow({ to, label, meta }: { to: string; label: string; meta?: string }) {
  const { pathname } = useLocation();
  return (
    <li>
      <Link to={to} state={{ from: pathname }} className={`${ROW} min-h-14 py-2`}>
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-base font-semibold text-gb-ink wrap-break-word">{label}</span>
          {meta && <span className="text-sm text-gb-mute">{meta}</span>}
        </span>
        <Chevron />
      </Link>
    </li>
  );
}
