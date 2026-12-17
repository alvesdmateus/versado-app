import { useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { RefreshCw, X } from "lucide-react";
import { Button, IconButton, cn } from "@versado/ui";
import { dismissUpdate, isLearningPath, takeUpdate, useUpdateState } from "@/lib/app-update";

/** Offers a new version of the app. One found in the middle of a lesson or review is offered after it. */
export function UpdatePrompt() {
  const { t } = useTranslation("errors");
  const { pathname } = useLocation();
  const state = useUpdateState();

  if (state === "none" || isLearningPath(pathname)) return null;
  const taking = state === "taking";

  return (
    <div role="status" aria-live="polite" className="gb-surface @container sticky top-0 z-50 border-b border-gb-seam bg-gb-panel">
      <div className="mx-auto flex max-w-xl flex-wrap items-center justify-end gap-x-3 px-5 py-2 @min-[44rem]:max-w-5xl">
        {/* Enlarged text or a long translation sends the buttons to a row of their own. */}
        <p className="flex min-w-[min(10rem,100%)] flex-1 items-center gap-3 text-sm font-semibold">
          <RefreshCw aria-hidden className={cn("h-4 w-4 shrink-0", taking && "animate-spin motion-reduce:animate-none")} />
          {t("update.available")}
        </p>
        <div className="-mr-3 flex items-center gap-1">
          <Button type="button" variant="secondary" disabled={taking} onClick={() => void takeUpdate()}>
            {t("update.refresh")}
          </Button>
          <IconButton aria-label={t("update.later")} onClick={dismissUpdate}>
            <X aria-hidden className="h-5 w-5" />
          </IconButton>
        </div>
      </div>
    </div>
  );
}
