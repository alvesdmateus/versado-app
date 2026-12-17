import { useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronLeft } from "lucide-react";
import { PrimaryButton } from "@/components/learning/ui";

export function NotFoundPage() {
  const { t } = useTranslation(["home", "common"]);
  const navigate = useNavigate();
  const { key } = useLocation();

  return (
    <div className="gb-surface mx-auto max-w-md px-[20px] pb-10">
      <header className="flex min-h-14 flex-wrap items-center gap-x-4 border-b border-gb-seam">
        <button
          type="button"
          // "default" is the first page of the visit: there is nothing of ours to go back to.
          onClick={() => (key === "default" ? navigate("/") : navigate(-1))}
          className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-gb-mute underline-offset-4 hover:text-gb-ink hover:underline"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          {t("common:actions.back")}
        </button>
        <h1 className="min-w-0 text-lg font-extrabold tracking-tight">{t("notFound.title")}</h1>
      </header>

      <h2 className="mt-10 text-[28px] font-extrabold leading-[1.08] tracking-[-0.025em] text-balance">
        {t("notFound.heading")}
      </h2>
      <p className="mt-2 text-gb-mute">{t("notFound.description")}</p>
      <PrimaryButton className="mt-6" onClick={() => navigate("/")}>
        {t("notFound.backHome")}
      </PrimaryButton>
    </div>
  );
}
