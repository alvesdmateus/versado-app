import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Textarea } from "@/components/shared/Textarea";
import { useToast } from "@/contexts/ToastContext";
import { ApiError } from "@/lib/api-client";
import type { DeckResponse } from "@/lib/deck-api";
import { syncAwareApi } from "@/lib/sync-aware-api";
import { Input, Button } from "@versado/ui";
import { DraftModal } from "./DraftModal";

interface CreateDeckModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (deck: DeckResponse) => void;
  /** Runs after the dialog closes. What was typed is kept for the next time it opens. */
  onLimitReached?: () => void;
  /** Offers a file as the other way to a deck, until the learner starts typing. */
  onImport?: () => void;
}

export function CreateDeckModal({
  isOpen,
  onClose,
  onCreated,
  onLimitReached,
  onImport,
}: CreateDeckModalProps) {
  const { t } = useTranslation(["decks", "flashcards"]);
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  function resetForm() {
    setName("");
    setDescription("");
    setError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError(t("createModal.nameRequired"));
      return;
    }

    setIsSubmitting(true);
    setError("");
    try {
      const deck = await syncAwareApi.createDeck({
        name: trimmedName,
        description: description.trim() || undefined,
      });
      showToast(t("createModal.created"));
      resetForm();
      onCreated(deck);
    } catch (err) {
      if (err instanceof ApiError && err.code === "DECK_LIMIT_REACHED") {
        setError(t("createModal.limitReached"));
        onClose();
        onLimitReached?.();
        return;
      }
      setError(t("createModal.failed"));
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleClose() {
    resetForm();
    onClose();
  }

  const isDirty = Boolean(name.trim() || description.trim());

  return (
    <DraftModal
      isOpen={isOpen}
      isDirty={isDirty}
      onClose={handleClose}
      title={t("createModal.title")}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label={t("createModal.nameLabel")}
          placeholder={t("createModal.namePlaceholder")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={error}
          readOnly={isSubmitting}
          autoFocus
        />
        <Textarea
          label={t("createModal.descriptionLabel")}
          placeholder={t("createModal.descriptionPlaceholder")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          readOnly={isSubmitting}
        />
        <Button type="submit" fullWidth disabled={isSubmitting}>
          {isSubmitting ? t("createModal.creating") : t("createModal.create")}
        </Button>
        {onImport && !isDirty && (
          <Button type="button" variant="ghost" fullWidth className="-mt-3" onClick={onImport}>
            {t("flashcards:empty.import")}
          </Button>
        )}
      </form>
    </DraftModal>
  );
}
