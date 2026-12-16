import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { SyncContext } from "@/contexts/SyncContext";

/** Ratings and other changes that wait on this device for a connection. */
export function WaitingToSync() {
  const { t } = useTranslation("study");
  const count = useContext(SyncContext)?.pendingChanges ?? 0;
  return (
    <p role="status" className="text-sm text-gb-mute">
      {count > 0 && t("saving.waiting", { count })}
    </p>
  );
}

interface UnsavedRatingProps {
  offline: boolean;
  busy: boolean;
  onRetry: () => void;
}

/** The rating is saved nowhere, so the session stays on this card until it is. */
export function UnsavedRating({ offline, busy, onRetry }: UnsavedRatingProps) {
  const { t } = useTranslation("study");
  return (
    <div
      role="alert"
      className="flex w-full max-w-md items-center justify-between gap-3 rounded-[5px] border border-band-red py-1 pr-1 pl-3"
    >
      <p className="text-sm font-semibold text-band-red">
        {offline ? t("saving.unsavedOffline") : t("saving.unsaved")}
      </p>
      <button
        type="button"
        onClick={() => {
          if (!busy) onRetry();
        }}
        aria-disabled={busy}
        className="min-h-11 shrink-0 rounded-[5px] px-3 text-sm font-semibold text-gb-ink underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-band-blue aria-disabled:opacity-60"
      >
        {t("saving.tryAgain")}
      </button>
    </div>
  );
}
