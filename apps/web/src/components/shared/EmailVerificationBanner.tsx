import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Mail, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/contexts/ToastContext";
import { authApi } from "@/lib/auth-api";

export function EmailVerificationBanner() {
  const { t } = useTranslation("errors");
  const { user } = useAuth();
  const { showToast } = useToast();
  const [dismissed, setDismissed] = useState(false);
  const [resending, setResending] = useState(false);

  if (!user || user.emailVerified || dismissed) return null;

  async function handleResend() {
    setResending(true);
    try {
      await authApi.resendVerification(user!.email);
      showToast(t("emailVerification.sent"));
    } catch {
      showToast(t("emailVerification.failed"), "error");
    } finally {
      setResending(false);
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 border-b border-gb-seam bg-gb-panel px-4 py-2.5 text-sm text-gb-ink"
    >
      <Mail className="h-4 w-4 shrink-0" />
      <span className="flex-1">
        {t("emailVerification.message")}
      </span>
      <button
        onClick={handleResend}
        disabled={resending}
        className="min-h-11 shrink-0 font-semibold text-gb-ink underline decoration-gb-edge underline-offset-[3px] disabled:text-gb-mute disabled:no-underline"
      >
        {resending ? t("emailVerification.sending") : t("emailVerification.resend")}
      </button>
      <button
        onClick={() => setDismissed(true)}
        aria-label={t("emailVerification.dismissLabel")}
        className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-gb-mute hover:bg-gb-sunk hover:text-gb-ink"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
