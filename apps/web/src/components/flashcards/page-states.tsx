import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button, Card } from "@versado/ui";
import { Skeleton } from "@/components/shared/Skeleton";
import { useOnReconnect } from "@/hooks/useOnReconnect";

/** Rows to come, in the place and size of the real ones. */
export function LoadingRows({ panel = false, rows = 4 }: { panel?: boolean; rows?: number }) {
  const { t } = useTranslation("flashcards");
  return (
    <div className="pt-6">
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <div aria-hidden>
        {panel && <Skeleton className="mb-8 h-32 w-full rounded-panel" />}
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="border-b border-gb-seam py-4 last:border-0">
            <Skeleton className="h-5 w-3/5" />
            <Skeleton className="mt-2 h-4 w-1/3" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** It tries again when asked, and by itself when the connection returns. */
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation("flashcards");
  useOnReconnect(onRetry);
  return (
    <div role="alert" className="pt-6">
      <h2 className="text-xl font-extrabold">{t("error.title")}</h2>
      <p className="mt-2 text-base text-gb-mute">{t("error.body")}</p>
      <Button size="lg" fullWidth className="mt-4" onClick={onRetry}>
        {t("error.retry")}
      </Button>
    </div>
  );
}

/** A screen with nothing to show yet says why, and holds the one step that changes it. */
export function StartPanel({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <Card current className="mt-6 p-4">
      <h2 className="text-xl font-extrabold text-balance">{title}</h2>
      <p className="mt-2 text-base text-gb-mute text-pretty">{body}</p>
      <div className="mt-4 flex flex-col gap-1">{children}</div>
    </Card>
  );
}
