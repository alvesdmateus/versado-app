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
import { PaymentFailed } from "@/components/billing/PaymentFailed";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/contexts/ToastContext";
import { useErrorNotification } from "@/contexts/ErrorNotificationContext";
import { billingApi, type Subscription } from "@/lib/billing-api";
import { ConfirmDialog } from "@/components/shared";
import { isTwaSession } from "@/lib/twa";

/** A renewal Stripe has not been able to charge. `unpaid` is how it can end instead of `canceled`. */
const PAYMENT_FAILED = ["past_due", "unpaid"];

export function BillingPage() {
  if (isTwaSession()) return <Navigate to="/" replace />;
  return <Billing />;
}

function Billing() {
  const { user } = useAuth();
  const { showErrorNotification } = useErrorNotification();
  const [params] = useSearchParams();
  const returned = params.get("success") === "true";
  const isFluent = user?.tier === "fluent";
  /** Undefined until it is known. */
  const [subscription, setSubscription] = useState<Subscription | null>();

  useEffect(() => {
    let active = true;
    setSubscription((known) => known ?? undefined);
    billingApi
      .getSubscription()
      .then(({ subscription }) => active && setSubscription(subscription))
      .catch((err) => {
        if (!active) return;
        setSubscription((known) => known ?? null);
        // Without a plan to show, the offer still works: nothing to report.
        if (isFluent) showErrorNotification(err);
      });
    return () => {
      active = false;
    };
  }, [isFluent]); // eslint-disable-line react-hooks/exhaustive-deps

  if (returned) return isFluent ? <FluentWelcome /> : <CheckoutPending />;
  if (subscription && PAYMENT_FAILED.includes(subscription.status)) return <PaymentFailed />;
  if (!isFluent) return <FluentCheckout />;
  return <FluentPlan subscription={subscription} onChange={setSubscription} />;
}

interface FluentPlanProps {
  subscription: Subscription | null | undefined;
  onChange: (subscription: Subscription) => void;
}

function FluentPlan({ subscription, onChange }: FluentPlanProps) {
  const { t } = useTranslation(["billing", "common"]);
  const { showToast } = useToast();
  const { showErrorNotification } = useErrorNotification();
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [isCanceling, setIsCanceling] = useState(false);

  async function handleCancel() {
    setIsCanceling(true);
    try {
      await billingApi.cancelSubscription();
      if (subscription) onChange({ ...subscription, cancelAtPeriodEnd: true });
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
      if (subscription) onChange({ ...subscription, cancelAtPeriodEnd: false });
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
          {subscription === undefined ? t("common:loading") : t("checkout.subscriptionUnavailable")}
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
