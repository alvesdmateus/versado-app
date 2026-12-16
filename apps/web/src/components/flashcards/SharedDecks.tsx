import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@versado/ui";
import { SectionHeading } from "./SectionHeading";
import { useErrorNotification } from "@/contexts/ErrorNotificationContext";
import { useToast } from "@/contexts/ToastContext";
import { marketplaceApi } from "@/lib/marketplace-api";
import { socialApi, type PopularDeck } from "@/lib/social-api";
import { Rows } from "./rows";

const SHOWN = 3;

/** A few free decks to start with, for a learner who has none. Nothing is drawn when there are none. */
export function SharedDecks({ onAdded }: { onAdded: () => void }) {
  const { t } = useTranslation("flashcards");
  const { showToast } = useToast();
  const { showErrorNotification } = useErrorNotification();
  const [decks, setDecks] = useState<PopularDeck[]>([]);
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    socialApi
      .getPopularDecks({ limit: 10 })
      .then((result) => alive && setDecks(result.decks.filter((deck) => deck.price === 0).slice(0, SHOWN)))
      .catch(() => {}); // an extra: the panel above still works
    return () => {
      alive = false;
    };
  }, []);

  async function add(deck: PopularDeck) {
    setAdding(deck.id);
    try {
      await marketplaceApi.addToLibrary(deck.id);
      showToast(t("empty.added", { name: deck.name }));
      onAdded();
    } catch (err) {
      showErrorNotification(err);
    } finally {
      setAdding(null);
    }
  }

  if (decks.length === 0) return null;
  return (
    <section>
      <SectionHeading id="shared-heading" className="mt-8" label={t("empty.shared")} />
      <Rows labelledBy="shared-heading">
        {decks.map((deck) => (
          <li key={deck.id} className="flex min-h-16 items-center gap-3 py-3">
            <span className="min-w-0 flex-1">
              <span className="block text-base font-bold wrap-anywhere">{deck.name}</span>
              {deck.cardCount !== undefined && (
                <span className="text-xs font-semibold text-gb-mute">{t("cardCount", { count: deck.cardCount })}</span>
              )}
            </span>
            <Button
              variant="secondary"
              aria-label={t("empty.addNamed", { name: deck.name })}
              disabled={adding !== null}
              onClick={() => void add(deck)}
            >
              {t("empty.add")}
            </Button>
          </li>
        ))}
      </Rows>
    </section>
  );
}
