import { useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { RefreshCw, X } from "lucide-react";
import { dismissUpdate, isLearningPath, takeUpdate, useUpdateState } from "@/lib/app-update";

/** Offers a new version of the app. One found in the middle of a lesson or review is offered after it. */
export function UpdatePrompt() {
  const { t } = useTranslation("errors");
  const { pathname } = useLocation();
  const state = useUpdateState();

  if (state === "none" || isLearningPath(pathname)) return null;
  const taking = state === "taking";

  return (
    <div role="status" aria-live="polite" className="sticky top-0 z-50 flex items-center justify-between bg-primary-500 px-4 py-2.5 text-white shadow-md">
      <div className="flex items-center gap-2">
        <RefreshCw aria-hidden className={taking ? "h-4 w-4 animate-spin motion-reduce:animate-none" : "h-4 w-4"} />
        <span className="text-sm font-medium">{t("update.available")}</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void takeUpdate()}
          disabled={taking}
          className="rounded-md bg-white/20 px-3 py-1 text-xs font-semibold transition-colors hover:bg-white/30 disabled:opacity-60"
        >
          {t("update.refresh")}
        </button>
        <button
          type="button"
          onClick={dismissUpdate}
          aria-label={t("update.later")}
          className="rounded-md p-1 transition-colors hover:bg-white/20"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
