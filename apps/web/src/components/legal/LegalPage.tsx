import { useEffect, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronLeft } from "lucide-react";
import i18next from "@/i18n";
import legal from "@/i18n/locales/en/legal.json";
import { PRIVACY_EMAIL } from "@/lib/legal";

// Every legal page uses this file, so the words arrive with the page and stay out of the first load.
i18next.addResourceBundle("en", "legal", legal);

/** Public page shell: readable signed out, and from a link opened outside the app. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  const { t, i18n } = useTranslation("legal");
  const navigate = useNavigate();
  const { key } = useLocation();

  useEffect(() => {
    const previous = document.title;
    document.title = `${title} · Versado`;
    return () => {
      document.title = previous;
    };
  }, [title]);

  return (
    <div className="gb-surface min-h-dvh" lang={i18n.language}>
      <div className="mx-auto max-w-[58ch] px-5 pb-16 pt-3">
        <header>
          <button
            type="button"
            // "default" is the first page of the visit: there is nothing of ours to go back to.
            onClick={() => (key === "default" ? navigate("/") : navigate(-1))}
            className="-ml-1 mb-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-gb-mute underline-offset-4 hover:text-gb-ink hover:underline"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            {t("back")}
          </button>
          <h1 className="text-balance text-[28px] font-extrabold leading-[1.08] tracking-[-0.025em]">{title}</h1>
        </header>
        <main>{children}</main>
      </div>
    </div>
  );
}

export const legalLink =
  "font-semibold text-band-blue underline decoration-1 underline-offset-4 hover:decoration-2";

/** Text with the privacy address turned into a mail link wherever it appears. */
export function LegalText({ children }: { children: string }) {
  const parts = children.split(PRIVACY_EMAIL);
  return (
    <>
      {parts.map((part, i) => (
        <span key={i}>
          {i > 0 && (
            <a href={`mailto:${PRIVACY_EMAIL}`} className={`${legalLink} [overflow-wrap:anywhere]`}>
              {PRIVACY_EMAIL}
            </a>
          )}
          {part}
        </span>
      ))}
    </>
  );
}

export function LegalList({ items }: { items: string[] }) {
  return (
    <ul className="mt-3 list-disc space-y-1.5 pl-5 marker:text-gb-peg">
      {items.map((item) => (
        <li key={item} className="text-pretty pl-1">
          <LegalText>{item}</LegalText>
        </li>
      ))}
    </ul>
  );
}
