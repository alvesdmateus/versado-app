import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import type { DeckResponse } from "@/lib/deck-api";
import { CreateDeckModal } from "@/components/decks/CreateDeckModal";
import { DeckCreatedModal } from "@/components/decks/DeckCreatedModal";
import { ImportDeckModal } from "@/components/decks/ImportDeckModal";
import { GoFluentModal } from "@/components/shared/GoFluentModal";
import { DeckOnboardOverlay, useDeckOnboard } from "@/components/shared/DeckOnboardOverlay";

type Step = "intro" | "create" | "import" | "limit" | null;

/** The way to a new deck, written or imported, shared by the Flashcards tab and the deck list. */
export function useNewDeck(): { newDeck: () => void; importDeck: () => void; dialogs: ReactNode } {
  const navigate = useNavigate();
  const { seen, markSeen } = useDeckOnboard();
  const [step, setStep] = useState<Step>(null);
  const [created, setCreated] = useState<DeckResponse | null>(null);

  const dialogs = (
    <>
      {step === "intro" && (
        <DeckOnboardOverlay
          onComplete={() => {
            markSeen();
            setStep("create");
          }}
        />
      )}
      <CreateDeckModal
        isOpen={step === "create"}
        onClose={() => setStep(null)}
        onCreated={(deck) => {
          setStep(null);
          setCreated(deck);
        }}
        onImport={() => setStep("import")}
        onLimitReached={() => setStep("limit")}
      />
      <ImportDeckModal
        isOpen={step === "import"}
        onClose={() => setStep(null)}
        onImported={(deck) => navigate(`/decks/${deck.id}`)}
      />
      <DeckCreatedModal
        isOpen={created !== null}
        deck={created}
        onAddCards={() => navigate(`/decks/${created!.id}?addCards=true`)}
        onViewDeck={() => navigate(`/decks/${created!.id}`)}
      />
      {/* Closing the notice goes back to the deck it turned away, with what was typed */}
      <GoFluentModal isOpen={step === "limit"} onClose={() => setStep("create")} trigger="feature" limit="deck" />
    </>
  );

  return {
    newDeck: () => setStep(seen ? "create" : "intro"),
    importDeck: () => setStep("import"),
    dialogs,
  };
}
