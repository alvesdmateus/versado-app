import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Textarea } from "@/components/shared/Textarea";
import { useToast } from "@/contexts/ToastContext";
import type { DeckResponse } from "@/lib/deck-api";
import { syncAwareApi } from "@/lib/sync-aware-api";
import { Input, Button } from "@versado/ui";
import { DraftModal } from "./DraftModal";

interface EditDeckModalProps {
  isOpen: boolean;
  onClose: () => void;
  deck: DeckResponse;
  onUpdated: (deck: DeckResponse) => void;
}

export function EditDeckModal({
  isOpen,
  onClose,
  deck,
  onUpdated,
}: EditDeckModalProps) {
  const { t } = useTranslation("decks");
  const { showToast } = useToast();
  const [name, setName] = useState(deck.name);
  const [description, setDescription] = useState(deck.description);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setName(deck.name);
      setDescription(deck.description);
      setError("");
    }
    // Only on opening: a deck that refreshes meanwhile must not overwrite what is being typed.
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError(t("editModal.nameRequired"));
      return;
    }

    setIsSubmitting(true);
    setError("");
    try {
      const updated = await syncAwareApi.updateDeck(deck.id, {
        name: trimmedName,
        description: description.trim(),
      });
      showToast(t("editModal.updated"));
      onUpdated(updated);
    } catch {
      setError(t("editModal.failed"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <DraftModal
      isOpen={isOpen}
      isDirty={isOpen && (name !== deck.name || description !== deck.description)}
      onClose={onClose}
      title={t("editModal.title")}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label={t("editModal.nameLabel")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={error}
          readOnly={isSubmitting}
          autoFocus
        />
        <Textarea
          label={t("editModal.descriptionLabel")}
          placeholder={t("editModal.descriptionPlaceholder")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          readOnly={isSubmitting}
        />
        <Button type="submit" fullWidth disabled={isSubmitting}>
          {isSubmitting ? t("editModal.saving") : t("editModal.save")}
        </Button>
      </form>
    </DraftModal>
  );
}
