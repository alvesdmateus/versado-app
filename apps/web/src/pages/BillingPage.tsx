import { useState, useEffect } from "react";
import { Navigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import {
  X,
  Sparkles,
  CreditCard,
  Calendar,
  ExternalLink,
} from "lucide-react";
import { CheckoutPending, FluentCheckout, FluentWelcome } from "@/components/billing/FluentCheckout";
import { OriArt } from "@/components/billing/FluentStage";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/contexts/ToastContext";
import { useErrorNotification } from "@/contexts/ErrorNotificationContext";
import { billingApi, type Subscription } from "@/lib/billing-api";
import { ConfirmDialog } from "@/components/shared";
import { isTwaSession } from "@/lib/twa";

export function BillingPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const returned = params.get("success") === "true";

  if (isTwaSession()) return <Navigate to="/" replace />;
  if (user?.tier === "fluent") return returned ? <FluentWelcome /> : <FluentPlan />;
  return returned ? <CheckoutPending /> : <FluentCheckout />;
}

function FluentPlan() {
  const { t } = useTranslation(["billing", "common"]);
  const { showToast } = useToast();
  const { showErrorNotification } = useErrorNotification();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [subLoading, setSubLoading] = useState(true);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [isCanceling, setIsCanceling] = useState(false);

  useEffect(() => {
    billingApi
      .getSubscription()
      .then(({ subscription }) => setSubscription(subscription))
      .catch((err) => showErrorNotification(err))
      .finally(() => setSubLoading(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleCancel() {
    setIsCanceling(true);
    try {
      await billingApi.cancelSubscription();
      setSubscription((prev) =>
        prev ? { ...prev, cancelAtPeriodEnd: true } : prev
      );
      showToast(t("canceledAtEnd"), "info");
    } catch (err) {
      showErrorNotification(err, { onRetry: handleCancel });
    } finally {
      setIsCanceling(false);
      setIsCancelOpen(false);
    }
  }

  async function handleResume() {
    try {
      await billingApi.resumeSubscription();
      setSubscription((prev) =>
        prev ? { ...prev, cancelAtPeriodEnd: false } : prev
      );
      showToast(t("subscriptionResumed"));
    } catch (err) {
      showErrorNotification(err, { onRetry: handleResume });
    }
  }

  async function handleManageBilling() {
    try {
      const { url } = await billingApi.createPortalSession();
      window.location.href = url;
    } catch (err) {
      showErrorNotification(err, { onRetry: handleManageBilling });
    }
  }

  return (
    <div className="mx-auto max-w-xl pb-4">
      <div className="px-5 pt-6 pb-4">
        <h1 className="text-2xl font-bold text-neutral-900">{t("yourPlan")}</h1>
        <p className="mt-1 text-sm text-neutral-500">{t("manageSubtitle")}</p>
      </div>

      {subscription ? (
        <div className="px-5 space-y-4">
          <div className="fluent-stage flex items-center overflow-hidden rounded-2xl pl-5">
            <div className="min-w-0 flex-1 py-5">
              <h3 className="text-lg font-bold">{t("fluentPlanName")}</h3>
              <p className="mt-1 text-sm text-blue-100">
                {t(subscription.cancelAtPeriodEnd ? "accessUntil" : "nextBilling", {
                  date: new Date(subscription.currentPeriodEnd).toLocaleDateString(),
                })}
              </p>
              <span
                className={`mt-3 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  subscription.cancelAtPeriodEnd ? "bg-amber-100 text-amber-800" : "bg-white/20"
                }`}
              >
                {t(subscription.cancelAtPeriodEnd ? "canceling" : "active")}
              </span>
            </div>
            <OriArt pose="crown" className="mr-2 mt-2 w-32 shrink-0 self-end" />
          </div>

          {/* Management actions */}
          <div className="rounded-xl bg-neutral-0 shadow-card divide-y divide-neutral-100">
            <button
              onClick={handleManageBilling}
              className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-neutral-50"
            >
              <CreditCard className="h-5 w-5 text-neutral-500" />
              <span className="flex-1 text-sm font-medium text-neutral-700">
                {t("manageBilling")}
              </span>
              <ExternalLink className="h-4 w-4 text-neutral-400" />
            </button>
            <div className="flex w-full items-center gap-3 p-4">
              <Calendar className="h-5 w-5 text-neutral-500" />
              <span className="flex-1 text-sm text-neutral-700">
                {t("billingPeriodEnds")}
              </span>
              <span className="text-sm text-neutral-500">
                {new Date(
                  subscription.currentPeriodEnd
                ).toLocaleDateString()}
              </span>
            </div>
            {subscription.cancelAtPeriodEnd ? (
              <button
                onClick={handleResume}
                className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-neutral-50"
              >
                <Sparkles className="h-5 w-5 text-primary-500" />
                <span className="flex-1 text-sm font-medium text-primary-600">
                  {t("resumeSubscription")}
                </span>
              </button>
            ) : (
              <button
                onClick={() => setIsCancelOpen(true)}
                className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-neutral-50"
              >
                <X className="h-5 w-5 text-error-500" />
                <span className="flex-1 text-sm font-medium text-error-600">
                  {t("cancelSubscription")}
                </span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <p role="status" className="px-5 pt-4 text-sm text-neutral-500">
          {subLoading ? t("common:loading") : t("checkout.subscriptionUnavailable")}
        </p>
      )}

      {/* Cancel confirmation */}
      <ConfirmDialog
        isOpen={isCancelOpen}
        onClose={() => setIsCancelOpen(false)}
        onConfirm={handleCancel}
        title={t("cancelDialogTitle")}
        message={t("cancelDialogMessage")}
        confirmLabel={t("cancelSubscription")}
        variant="danger"
        isLoading={isCanceling}
      />
    </div>
  );
}
