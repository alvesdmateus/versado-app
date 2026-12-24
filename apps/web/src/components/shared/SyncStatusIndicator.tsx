import { useTranslation } from "react-i18next";
import type { SyncStatus } from "@versado/sync";
import { useSync } from "@/hooks/useSync";

const STATUS_CONFIG: Record<SyncStatus, { color: string; animate?: boolean }> = {
  idle: { color: "bg-emerald-400" },
  syncing: { color: "bg-blue-400", animate: true },
  offline: { color: "bg-amber-400" },
  error: { color: "bg-red-400" },
};

export function SyncStatusIndicator() {
  const { t } = useTranslation("common");
  const { syncStatus, pendingChanges } = useSync();

  const config = STATUS_CONFIG[syncStatus];
  const label = t(`sync.${syncStatus}`);
  const pending = pendingChanges > 0 ? t("sync.pending", { count: pendingChanges }) : "";
  const showsLabel = syncStatus === "offline" || syncStatus === "error";

  return (
    <span
      role="status"
      className="flex items-center gap-1.5 rounded-full px-2 py-1 text-xs text-neutral-600"
      title={[label, pending].filter(Boolean).join(", ")}
    >
      <span
        className={`inline-block h-2 w-2 rounded-full ${config.color} ${
          config.animate ? "animate-pulse" : ""
        }`}
      />
      <span className={showsLabel ? undefined : "sr-only"}>{label}</span>
      {pendingChanges > 0 && !showsLabel && <span aria-hidden>{pendingChanges}</span>}
      {pending && <span className="sr-only">{pending}</span>}
    </span>
  );
}
