import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Loader2, Plus } from "lucide-react";

/** The small Get button on a shared deck: one of many in a list, so an outline, never the page's ink button. `onAdd` answers whether the deck is in the library now. */
export function GetDeckButton({ title, onAdd }: { title: string; onAdd: () => Promise<boolean> }) {
  const { t } = useTranslation("community");
  const [isAdding, setIsAdding] = useState(false);
  const [isAdded, setIsAdded] = useState(false);

  async function handleAdd() {
    if (isAdding || isAdded) return;
    setIsAdding(true);
    try {
      setIsAdded(await onAdd());
    } finally {
      setIsAdding(false);
    }
  }

  const Icon = isAdding ? Loader2 : isAdded ? Check : Plus;
  return (
    <button
      type="button"
      onClick={handleAdd}
      aria-label={`${t(isAdded ? "added" : "get")}: ${title}`}
      aria-busy={isAdding}
      // The ::before box grows the touch target to 44px without growing the pill.
      className={`relative z-10 ml-auto flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors before:absolute before:-inset-x-1 before:-inset-y-2.5 ${
        isAdded ? "bg-success-100 text-success-700" : "text-gb-ink ring-1 ring-inset ring-gb-mute hover:bg-gb-seam/50"
      }`}
    >
      <Icon aria-hidden className={`h-3 w-3 ${isAdding ? "animate-spin motion-reduce:animate-none" : ""}`} />
      {!isAdding && t(isAdded ? "added" : "get")}
    </button>
  );
}
