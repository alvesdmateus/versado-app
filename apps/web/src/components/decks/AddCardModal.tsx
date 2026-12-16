import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, X } from "lucide-react";
import { Textarea } from "@/components/shared/Textarea";
import { useToast } from "@/contexts/ToastContext";
import { ApiError } from "@/lib/api-client";
import type { FlashcardResponse } from "@/lib/deck-api";
import { syncAwareApi } from "@/lib/sync-aware-api";
import { Button } from "@versado/ui";
import { DraftModal } from "./DraftModal";

interface CardRow {
  id: number;
  front: string;
  back: string;
  /** Left out of a save because one side was empty. */
  wasSkipped?: boolean;
}

interface AddCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  deckId: string;
  /** Runs for every save. The dialog closes itself once no unfinished card is left. */
  onAdded: (cards: FlashcardResponse[]) => void;
  /** Runs after the dialog closes. What was typed is kept for the next time it opens. */
  onLimitReached?: () => void;
}

let nextId = 0;

function emptyRow(): CardRow {
  return { id: nextId++, front: "", back: "" };
}

const isBlank = (row: CardRow) => !row.front.trim() && !row.back.trim();
const isComplete = (row: CardRow) => Boolean(row.front.trim() && row.back.trim());
const isUnfinished = (row: CardRow) => !isBlank(row) && !isComplete(row);

export function AddCardModal({
  isOpen,
  onClose,
  deckId,
  onAdded,
  onLimitReached,
}: AddCardModalProps) {
  const { t } = useTranslation("decks");
  const { showToast } = useToast();
  const [rows, setRows] = useState<CardRow[]>([emptyRow()]);
  /** The rows as they are when a save answers: they may have been discarded meanwhile. */
  const latestRows = useRef(rows);
  latestRows.current = rows;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const [saveAttempts, setSaveAttempts] = useState(0);

  // After a save that left cards behind, go to the first empty side.
  useEffect(() => {
    if (saveAttempts > 0) listRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [saveAttempts]);

  function updateRow(index: number, field: "front" | "back", value: string) {
    setRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  }

  function addRow() {
    setRows((prev) => [...prev, emptyRow()]);
  }

  function removeRow(index: number) {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((_, i) => i !== index));
  }

  function markUnfinished(current: CardRow[]) {
    setRows(current.map((row) => (isUnfinished(row) ? { ...row, wasSkipped: true } : row)));
    setSaveAttempts((n) => n + 1);
  }

  function resetForm() {
    setRows([emptyRow()]);
    setError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validCards = rows.filter(isComplete);

    if (validCards.length === 0) {
      markUnfinished(rows);
      setError(t("addCardModal.validation"));
      return;
    }

    setIsSubmitting(true);
    setError("");
    try {
      const cards = await syncAwareApi.createCards({
        deckId,
        cards: validCards.map((r) => ({
          front: r.front.trim(),
          back: r.back.trim(),
        })),
      });
      showToast(t("addCardModal.added", { count: cards.length }));
      onAdded(cards);

      const saved = new Set(validCards.map((r) => r.id));
      const remaining = latestRows.current.filter((r) => !saved.has(r.id) && !isBlank(r));
      if (remaining.length === 0) {
        handleClose();
      } else {
        markUnfinished(remaining);
        setError(t("addCardModal.unfinished", { count: remaining.length }));
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "CARD_LIMIT_REACHED") {
        setError(t("addCardModal.limitReached"));
        onClose();
        onLimitReached?.();
        return;
      }
      setError(t("addCardModal.failed"));
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleClose() {
    resetForm();
    onClose();
  }

  const validCount = rows.filter(isComplete).length;

  return (
    <DraftModal
      isOpen={isOpen}
      isDirty={rows.some((r) => !isBlank(r))}
      onClose={handleClose}
      title={t("addCardModal.title")}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div ref={listRef} className="flex max-h-[50vh] flex-col gap-4 overflow-y-auto">
          {rows.map((row, i) => (
            <div
              key={row.id}
              role="group"
              aria-label={t("addCardModal.cardNumber", { number: i + 1 })}
              className={`relative rounded-lg border p-3 ${
                row.wasSkipped && !isComplete(row) ? "border-error-500" : "border-neutral-200"
              }`}
            >
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeRow(i)}
                  aria-label={t("addCardModal.removeCard", { number: i + 1 })}
                  className="absolute top-2 right-2 rounded p-1 text-neutral-500 transition-colors hover:text-neutral-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <div className="flex flex-col gap-2">
                <Textarea
                  placeholder={t("addCardModal.frontPlaceholder")}
                  aria-label={t("addCardModal.frontPlaceholder")}
                  error={row.wasSkipped && !row.front.trim() ? t("addCardModal.frontMissing") : undefined}
                  readOnly={isSubmitting}
                  value={row.front}
                  onChange={(e) => updateRow(i, "front", e.target.value)}
                  rows={2}
                />
                <Textarea
                  placeholder={t("addCardModal.backPlaceholder")}
                  aria-label={t("addCardModal.backPlaceholder")}
                  error={row.wasSkipped && !row.back.trim() ? t("addCardModal.backMissing") : undefined}
                  readOnly={isSubmitting}
                  value={row.back}
                  onChange={(e) => updateRow(i, "back", e.target.value)}
                  rows={2}
                />
              </div>
              <p className="mt-1 text-right text-xs text-neutral-400">
                {t("addCardModal.cardNumber", { number: i + 1 })}
              </p>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={addRow}
          className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-neutral-300 py-2.5 text-sm text-neutral-500 transition-colors hover:border-primary-400 hover:text-primary-500"
        >
          <Plus className="h-4 w-4" />
          {t("addCardModal.addAnother")}
        </button>

        {error && <p role="alert" className="text-sm text-error-600">{error}</p>}

        <Button type="submit" fullWidth disabled={isSubmitting}>
          {isSubmitting
            ? t("addCardModal.adding")
            : t("addCardModal.addCards", { count: validCount })}
        </Button>
      </form>
    </DraftModal>
  );
}
