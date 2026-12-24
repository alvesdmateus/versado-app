import { ArrowRight } from "lucide-react";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { cn } from "@versado/ui";
import { OriArt } from "@/components/billing/FluentStage";
import { isTwaSession } from "@/lib/twa";

/** The one standing offer of Fluent. It sits in the page and never covers it. */
export function UpgradeBanner({ className }: { className?: string }) {
  const { t } = useTranslation("billing");
  const { pathname } = useLocation();

  if (isTwaSession()) return null;

  return (
    <Link
      to="/billing"
      // A finished session cannot be reopened, so it is no place to come back to.
      state={{ from: pathname.startsWith("/study/") ? "/flashcards" : pathname }}
      className={cn("fluent-stage group @container flex items-center overflow-hidden rounded-panel text-left", className)}
    >
      <span className="min-w-0 flex-1 px-4 py-4 @min-[15rem]:pr-0">
        <span className="block text-lg font-extrabold leading-tight tracking-tight">{t("fluentPlanName")}</span>
        <span className="mt-1 block text-sm text-blue-100">{t("checkout.banner")}</span>
        <span className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-control bg-white px-3.5 text-sm font-bold text-[#142854]">
          {t("checkout.plans")}
          <ArrowRight
            aria-hidden
            className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5"
          />
        </span>
      </span>
      <OriArt pose="crown" className="-mr-2 mt-2 hidden w-36 @min-[15rem]:block shrink-0 self-end sm:mr-4" />
    </Link>
  );
}
