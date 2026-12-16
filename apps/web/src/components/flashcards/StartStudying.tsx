import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@versado/ui";
import type { DashboardStats } from "@/lib/dashboard-api";
import { studyTarget } from "@/lib/study-target";
import { StartPanel } from "./page-states";

/** Statistics and history before the first review: one sentence and the button that starts a deck. */
export function StartStudying({ title, body, decks }: { title: string; body: string; decks: DashboardStats["decks"] }) {
  const { t } = useTranslation("flashcards");
  const navigate = useNavigate();
  const deck = studyTarget(decks);
  return (
    <StartPanel title={title} body={body}>
      {deck ? (
        <Button size="lg" fullWidth className="wrap-anywhere" onClick={() => navigate(`/study/${deck.id}`)}>
          {t("studyDeck", { name: deck.name })}
        </Button>
      ) : (
        <Button size="lg" fullWidth onClick={() => navigate("/flashcards")}>
          {t("empty.create")}
        </Button>
      )}
    </StartPanel>
  );
}
