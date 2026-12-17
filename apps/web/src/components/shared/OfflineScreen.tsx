import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Logo } from "@versado/ui";

/**
 * Opened without reaching the server, on a device that was signed in: the session is unknown, not over. It stands
 * where LoadingScreen stood. The page asked for opens by itself when the connection returns.
 */
export function OfflineScreen({ onRetry }: { onRetry: () => Promise<void> }) {
  const { t } = useTranslation("errors");
  const [status, setStatus] = useState<"idle" | "trying" | "failed">("idle");

  async function retry() {
    setStatus("trying");
    await onRetry();
    setStatus("failed"); // On success this screen is gone by now.
  }

  return (
    <main className="gb-surface flex min-h-dvh flex-col items-center justify-center bg-gb-ground px-6 py-10 text-center">
      <Logo size="lg" />
      <div role="alert" className="mt-6 max-w-[34ch]">
        <h1 className="text-2xl font-extrabold text-balance text-gb-ink">
          {navigator.onLine === false ? t("offline.title") : t("offline.unreachable")}
        </h1>
        <p className="mt-2 text-gb-mute">{t("offline.description")}</p>
      </div>
      {/* Stays in focus while it tries, so a keyboard or screen reader keeps its place. */}
      <Button
        type="button"
        size="lg"
        className="mt-6 min-w-40"
        aria-disabled={status === "trying"}
        onClick={() => status !== "trying" && void retry()}
      >
        {status === "trying" ? t("offline.trying") : t("offline.retry")}
      </Button>
      <p role="status" className="mt-3 min-h-5 text-sm text-gb-mute">
        {status === "failed" && t("offline.failed")}
      </p>
    </main>
  );
}
