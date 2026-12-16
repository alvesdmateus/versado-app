import { useEffect, useState } from "react";
import { Link, useBlocker, useLocation, useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { ArrowLeft } from "lucide-react";
import { Button } from "@versado/ui";
import { useAuth } from "@/hooks/useAuth";
import { billingApi } from "@/lib/billing-api";
import { wasAskedToStay } from "@/lib/fluent-leave";
import { FluentCarousel, OriArt } from "./FluentStage";
import { LeaveDialog } from "./LeaveDialog";
import { PlanPicker } from "./PlanPicker";

/** What Fluent adds and what it costs, on one screen. */
export function FluentCheckout() {
  const { t } = useTranslation(["billing", "common"]);
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const resuming = params.get("canceled") === "true";
  const back = typeof state?.from === "string" ? state.from : "/profile";
  const navigate = useNavigate();

  // Leaving is asked about once: on the way out of this page, or on the way back from Stripe unpaid.
  const [unpaid, setUnpaid] = useState(resuming && !wasAskedToStay());
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname && !wasAskedToStay()
  );
  const leaving = unpaid || blocker.state === "blocked";

  useEffect(() => {
    // The browser's Back button can restore this page as it was left for Stripe.
    const restore = (event: PageTransitionEvent) => event.persisted && setUnpaid(!wasAskedToStay());
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  function stay() {
    setUnpaid(false);
    blocker.reset?.();
  }

  function leave() {
    if (blocker.state === "blocked") blocker.proceed();
    else navigate(back, { replace: true });
  }

  return (
    <div className="gb-surface mx-auto max-w-4xl pb-6 md:px-6 md:py-8">
      <div className="overflow-hidden border-gb-seam bg-gb-panel md:grid md:grid-cols-2 md:rounded-panel md:border">
        <div className="fluent-stage relative flex flex-col justify-center pt-3 md:py-10">
          <Link
            to={back}
            aria-label={t("common:actions.back")}
            className="absolute left-1 top-1 z-10 grid size-11 place-items-center rounded-control hover:bg-white/10 focus-visible:outline-white!"
          >
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
          <h1 className="mb-1 text-center text-[22px] font-extrabold tracking-tight md:mb-4 md:text-[28px]">
            {t("fluentPlanName")}
          </h1>
          <FluentCarousel />
        </div>
        <div className="flex flex-col justify-center px-5 py-5 md:p-8 [@media(max-height:700px)]:pt-3">
          <h2 className="mb-3 text-lg font-extrabold">{t(resuming ? "checkout.paused" : "checkout.choose")}</h2>
          <PlanPicker
            savedPriceId={params.get("price")}
            resuming={resuming}
            paused={leaving}
            // Back from Stripe lands here: same plan, ready to resume, as with Stripe's own cancel link.
            onLeave={(price) => setParams({ canceled: "true", price }, { replace: true, state })}
          />
        </div>
      </div>
      {leaving && <LeaveDialog onStay={stay} onLeave={leave} />}
    </div>
  );
}

/** Attempts and pause: about ten seconds, enough for Stripe's webhook when the direct check fails. */
const CHECKS = 5;
const CHECK_PAUSE = 2000;

/** Back from a payment. The address alone proves nothing, so Stripe's answer is asked for. */
export function CheckoutPending() {
  const { t } = useTranslation("billing");
  const { refreshUser } = useAuth();
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const [attempt, setAttempt] = useState(0);
  const [waiting, setWaiting] = useState(true);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    async function check(left: number) {
      if (sessionId) await billingApi.confirmCheckout(sessionId).catch(() => {});
      if (!active) return;
      await refreshUser(); // Once the tier is Fluent, the page replaces this screen.
      if (!active) return;
      if (left > 1) timer = setTimeout(() => void check(left - 1), CHECK_PAUSE);
      else setWaiting(false);
    }

    void check(CHECKS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [attempt, sessionId, refreshUser]);

  return (
    <div className="gb-surface mx-auto max-w-md px-5 py-8 text-center">
      <div className="fluent-stage rounded-panel py-6">
        <OriArt pose="offline" className={waiting ? "fluent-waiting mx-auto w-48" : "mx-auto w-48"} />
      </div>
      <h1 role="status" className="mt-6 text-[22px] font-extrabold tracking-tight">{t("checkout.confirming")}</h1>
      {!waiting && (
        <>
          <p className="my-4 text-base text-gb-mute">{t("checkout.pending")}</p>
          <Button
            size="lg"
            fullWidth
            onClick={() => {
              setWaiting(true);
              setAttempt((n) => n + 1);
            }}
          >
            {t("checkout.check")}
          </Button>
        </>
      )}
    </div>
  );
}

/** The payment went through. */
export function FluentWelcome() {
  const { t } = useTranslation("billing");
  return (
    <div className="fluent-stage mx-5 mt-5 max-w-md rounded-panel px-5 pb-5 pt-4 text-center sm:mx-auto">
      <OriArt pose="celebrate" className="mx-auto w-52" />
      <h1 role="status" className="mt-2 text-[22px] font-extrabold leading-tight tracking-tight text-balance">
        {t("checkout.confirmed")}
      </h1>
      <Link
        to="/"
        className="mt-4 flex min-h-12 items-center justify-center rounded-control bg-white font-bold text-[#142854] focus-visible:outline-white!"
      >
        {t("checkout.startLearning")}
      </Link>
    </div>
  );
}
