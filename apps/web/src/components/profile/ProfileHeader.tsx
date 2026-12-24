import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronLeft } from "lucide-react";

export function ProfileHeader() {
  const navigate = useNavigate();
  const { t } = useTranslation("profile");

  return (
    <header className="flex items-center justify-between px-5 pt-4 pb-2">
      <button
        onClick={() => navigate(-1)}
        aria-label={t("header.goBack")}
        className="-ml-3 flex h-11 w-11 items-center justify-center rounded-full text-neutral-500 transition-all hover:bg-neutral-200 active:scale-90"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <h1 className="text-base font-semibold text-neutral-900">{t("header.title")}</h1>
      {/* As wide as the back button, so the title stays in the middle. */}
      <span aria-hidden className="-mr-3 w-11" />
    </header>
  );
}
