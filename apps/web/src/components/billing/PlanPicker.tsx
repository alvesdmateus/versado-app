import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, LockKeyhole } from "lucide-react";
import { Button, cn } from "@versado/ui";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api-client";
import { billingApi, type Price } from "@/lib/billing-api";
import { formatPrice, getCurrencyFromLocale } from "@/lib/currency";
import { getFluentPlans } from "@/lib/fluent-plans";

interface PlanPickerProps {
  /** Plan the learner had picked before leaving for Stripe. */
  savedPriceId?: string | null;
  /** Back from an unfinished payment: reopen it instead of starting over. */
  resuming?: boolean;
  /** Runs just before the page is left for Stripe. */
  onLeave?: (priceId: string) => void;
  /** The learner is being asked whether to leave: a payment page still opening is called off. */
  paused?: boolean;
}

/** Still here this long after heading to Stripe (ms): the learner chose to stay. */
const STAYED_AFTER = 8000;

/** Choose a plan and go to Stripe's payment page: the whole purchase, from a page or a dialog. */
export function PlanPicker({ savedPriceId, resuming = false, onLeave, paused = false }: PlanPickerProps) {
  const { t } = useTranslation(["billing", "common"]);
  const { refreshUser } = useAuth();
  const [prices, setPrices] = useState<Price[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [choice, setChoice] = useState(savedPriceId);
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Cleared when the picker closes, so a slow answer cannot take the learner away. */
  const pending = useRef(false);

  const plans = getFluentPlans(prices ?? [], getCurrencyFromLocale(), choice);
  const selected = plans.find((plan) => plan.id === choice) ?? plans[0];

  useEffect(() => {
    let active = true;
    billingApi
      .getPrices()
      .then(({ prices }) => active && setPrices(prices))
      .catch(() => active && setPrices([]));
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    // The browser's Back button can restore this page as it was left, button still busy.
    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return;
      pending.current = false;
      setOpening(false);
      void refreshUser();
    }
    window.addEventListener("pageshow", restore);
    return () => {
      pending.current = false;
      window.removeEventListener("pageshow", restore);
    };
  }, [refreshUser]);

  useEffect(() => {
    if (!paused) return;
    pending.current = false;
    setOpening(false);
  }, [paused]);

  function reload() {
    setPrices(null);
    setAttempt((n) => n + 1);
  }

  async function pay() {
    if (pending.current || !selected) return;
    pending.current = true;
    setOpening(true);
    setFailed(false);
    try {
      const { url } = await billingApi.createCheckout(selected.id, resuming || failed);
      if (!pending.current) return;
      onLeave?.(selected.id);
      window.location.assign(url);
      // With unsaved cards on the page the browser asks first. Whoever stays gets the button back.
      setTimeout(() => {
        pending.current = false;
        setOpening(false);
      }, STAYED_AFTER);
    } catch (error) {
      if (!pending.current) return;
      pending.current = false;
      setOpening(false);
      setFailed(true);
      const code = error instanceof ApiError ? error.code : undefined;
      if (code === "ALREADY_FLUENT") await refreshUser();
      if (code === "INVALID_PRICE") reload(); // The plans changed since they were shown.
    }
  }

  // Same height as the loaded plans, so nothing jumps under the learner's thumb.
  if (prices === null) {
    return (
      <div role="status" className="flex flex-col gap-2">
        <span className="sr-only">{t("common:loading")}</span>
        {[0, 1, 2].map((row) => (
          <span key={row} className="h-15 rounded-panel bg-gb-seam/60 motion-safe:animate-pulse" />
        ))}
        <span className="h-[104px]" />
      </div>
    );
  }

  if (!selected) {
    return (
      <div>
        <p role="alert" className="mb-4 text-sm text-gb-mute">{t("checkout.noPrices")}</p>
        <Button variant="secondary" size="lg" fullWidth onClick={reload}>{t("common:actions.retry")}</Button>
      </div>
    );
  }

  return (
    <div>
      <fieldset disabled={opening} className="flex flex-col gap-2">
        <legend className="sr-only">{t("checkout.choose")}</legend>
        {plans.map((plan) => {
          const checked = plan.id === selected.id;
          return (
            <label
              key={plan.id}
              className={cn(
                "flex min-h-15 cursor-pointer flex-wrap items-center gap-x-3 rounded-panel border px-3 py-2 transition-colors [@media(max-height:700px)]:min-h-13 [@media(max-height:700px)]:py-1",
                "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-band-blue",
                checked ? "border-gb-ink bg-gb-ground inset-ring inset-ring-gb-ink" : "border-gb-seam hover:border-gb-mute"
              )}
            >
              <input
                type="radio"
                name="fluent-plan"
                value={plan.id}
                checked={checked}
                onChange={() => {
                  setChoice(plan.id);
                  setFailed(false);
                }}
                className="sr-only"
              />
              <span
                aria-hidden
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full border-2",
                  checked ? "border-gb-ink bg-gb-ink text-gb-ground" : "border-gb-peg"
                )}
              >
                {checked && <Check className="size-3" strokeWidth={4} />}
              </span>
              <span className="min-w-0 flex-1 basis-24 font-bold leading-tight">
                {t(plan.period)}
                {plan.savings > 0 && (
                  <span className="block text-[13px] font-semibold text-band-emerald">
                    {t("checkout.save", { percent: plan.savings })}
                  </span>
                )}
              </span>
              <span className="ml-auto text-right leading-tight tabular-nums">
                <span className="font-extrabold">{formatPrice(plan.unitAmount, plan.currency)}</span>
                <span className="ml-0.5 text-[13px] text-gb-mute">{t(`per.${plan.period}`)}</span>
                {plan.months > 1 && (
                  <span className="block text-[13px] text-gb-mute">
                    ≈ {formatPrice(plan.unitAmount / plan.months, plan.currency)}
                    {t("per.monthly")}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </fieldset>

      {failed && (
        <p role="alert" className="fluent-settle mt-3 text-sm font-semibold text-band-red">{t("checkout.failed")}</p>
      )}

      <Button size="lg" fullWidth className="mt-4" disabled={opening} onClick={pay}>
        {t(opening ? "redirecting" : failed ? "common:actions.retry" : resuming ? "checkout.resume" : "checkout.continue")}
      </Button>
      <p className="mt-2.5 text-center text-[13px] leading-snug text-gb-mute">
        <span aria-live="polite">{t(`checkout.renews.${selected.period}`)}</span>
        <span className="mt-0.5 flex items-center justify-center gap-1.5">
          <LockKeyhole className="size-3.5" aria-hidden /> {t("checkout.secure")}
        </span>
      </p>
    </div>
  );
}
