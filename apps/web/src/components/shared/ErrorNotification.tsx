import { useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Logo, Button } from "@versado/ui";
import { useDialogFocus } from "./use-dialog-focus";

export interface ErrorNotificationProps {
  isOpen: boolean;
  title: string;
  description: string;
  errorCode: string;
  onRetry?: () => void;
  onDismiss: () => void;
}

export function ErrorNotification({
  isOpen,
  title,
  description,
  errorCode,
  onRetry,
  onDismiss,
}: ErrorNotificationProps) {
  // Never waits for the language file: this window sits above every screen.
  const { t } = useTranslation("common", { useSuspense: false });
  const overlayRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useDialogFocus(isOpen, contentRef, onDismiss);

  if (!isOpen) return null;

  function handleOverlayClick(e: React.MouseEvent) {
    if (e.target === overlayRef.current) onDismiss();
  }

  function handleRetry() {
    onDismiss();
    onRetry?.();
  }

  return createPortal(
    <div
      ref={overlayRef}
      onClick={handleOverlayClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in duration-150"
    >
      <div
        ref={contentRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="error-title"
        aria-describedby="error-desc"
        className="w-full max-w-sm rounded-2xl bg-neutral-0 p-6 text-center shadow-xl outline-none animate-in zoom-in-95 duration-150"
      >
        {/* Logo with error color tint */}
        <div
          className="mx-auto mb-4 inline-flex"
          style={
            {
              // A fixed red: the dark-theme error tokens are too pale under the white mark.
              "--logo-tile": "#dc2626",
            } as React.CSSProperties
          }
        >
          <Logo size="md" />
        </div>

        <h2
          id="error-title"
          className="text-lg font-bold text-neutral-900"
        >
          {title}
        </h2>

        <p
          id="error-desc"
          className="mt-2 text-sm text-neutral-500"
        >
          {description}
        </p>

        {onRetry && (
          <Button fullWidth className="mt-6" onClick={handleRetry}>
            {t("actions.retry")}
          </Button>
        )}

        <button
          onClick={onDismiss}
          className="mt-2 min-h-11 px-4 text-sm font-medium text-neutral-600 transition-colors hover:text-neutral-900"
        >
          {t("actions.close")}
        </button>

        <p className="mt-4 text-xs text-neutral-300">{errorCode}</p>
      </div>
    </div>,
    document.body
  );
}
