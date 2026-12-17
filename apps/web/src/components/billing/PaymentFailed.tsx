import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CircleAlert } from "lucide-react";
import { Button } from "@versado/ui";
import { useAuth } from "@/hooks/useAuth";
import { billingApi } from "@/lib/billing-api";

/** A renewal Stripe could not charge. The way out is always the same: new payment details, in Stripe. */
export function PaymentFailed() {
  const { t } = useTranslation("billing");
  const { user, refreshUser } = useAuth();
  const [opening, setOpening] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  // Fluent stays through the first retries. The server decides when it ends.
  const state = user?.tier === "fluent" ? "retrying" : "ended";

  useEffect(() => {
    // The plan in memory can be older than the last failed retry.
    void refreshUser();
    // The browser's Back button can restore this page as it was left, button still busy.
    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return;
      setOpening(false);
      void refreshUser();
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [refreshUser]);

  async function openPortal() {
    setOpening(true);
    setUnreachable(false);
    try {
      const { url } = await billingApi.createPortalSession();
      window.location.assign(url);
    } catch {
      setOpening(false);
      setUnreachable(true);
    }
  }

  return (
    <section className="gb-surface mx-auto max-w-xl px-5 py-6">
      <div className="rounded-panel border border-gb-seam bg-gb-panel p-5">
        <h1 className="flex items-start gap-2.5 text-[22px] font-extrabold leading-tight tracking-tight text-balance">
          <CircleAlert className="mt-0.5 size-6 shrink-0 text-band-red" aria-hidden />
          {t(`paymentFailed.${state}.title`)}
        </h1>
        <p className="mt-3 text-base text-gb-mute">{t(`paymentFailed.${state}.body`)}</p>
        {unreachable && (
          <p role="alert" className="mt-4 text-sm font-semibold text-band-red">{t("checkout.failed")}</p>
        )}
        <Button size="lg" fullWidth className="mt-5" disabled={opening} onClick={openPortal}>
          {t(opening ? "redirecting" : "paymentFailed.update")}
        </Button>
      </div>
    </section>
  );
}
