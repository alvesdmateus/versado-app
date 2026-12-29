import type { ReactNode } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronLeft } from "lucide-react";
import { cn, Signature } from "@versado/ui";
import { OriPerch } from "@/components/ori";
import { useOnReconnect } from "@/hooks/useOnReconnect";
import { PrimaryButton, Spinner } from "./ui";

/**
 * The frame of a Learn page: the signature over a seam, then the page. It is the container its page asks
 * for room: from 44rem (`@min-[44rem]:`) there are two columns, and the frame grows to hold them.
 * `ori` is what Ori says there when asked (empty while the page loads); without it he has no place on the page.
 */
export function LearnPage({ children, ori }: { children: ReactNode; ori?: string }) {
  const width = "mx-auto max-w-xl @min-[44rem]:max-w-5xl";
  return (
    <div className="gb-surface @container min-h-full">
      <header className="border-b border-gb-seam">
        <div className={cn(width, "relative flex h-16 items-center gap-4 px-5")}>
          <Signature />
          {ori !== undefined && <OriPerch answer={ori} className="ml-auto" />}
        </div>
      </header>
      <div className={width}>{children}</div>
    </div>
  );
}

/** One step up the course → chapter hierarchy. */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-gb-mute underline-offset-4 hover:text-gb-ink hover:underline"
    >
      <ChevronLeft className="h-4 w-4" aria-hidden />
      {children}
    </Link>
  );
}

export function LoadingBlock() {
  const { t } = useTranslation("common");
  return (
    <div role="status" className="flex h-64 items-center justify-center">
      <span className="sr-only">{t("loading")}</span>
      <Spinner />
    </div>
  );
}

/** The page could not be loaded. It tries again when asked, and by itself when the connection returns. */
export function ErrorBlock({ title, onRetry }: { title: string; onRetry: () => void }) {
  const { t } = useTranslation("learn");
  useOnReconnect(onRetry);
  return (
    <section className="mx-auto flex max-w-xl flex-col gap-4 px-5 py-10">
      <div role="alert" className="flex flex-col gap-4">
        <h1 className="text-display text-balance wrap-break-word @max-[14rem]:hyphens-auto">{title}</h1>
        <p className="text-gb-mute">{t("home.error.body")}</p>
      </div>
      <PrimaryButton onClick={onRetry}>{t("home.error.retry")}</PrimaryButton>
    </section>
  );
}

export function MissingBlock({ title, body, back, backLabel }: { title: string; body: string; back: string; backLabel: string }) {
  return (
    <section className="mx-auto flex max-w-xl flex-col gap-3 px-5 py-10">
      <h1 className="text-display text-balance wrap-break-word @max-[14rem]:hyphens-auto">{title}</h1>
      <p className="text-gb-mute">{body}</p>
      <BackLink to={back}>{backLabel}</BackLink>
    </section>
  );
}

/**
 * "Chapter 1 · 3 of 11 modules": the meta line under a page title. Due checks are counted on the cards
 * they belong to; only a count that could not be loaded is said here.
 */
export function MetaLine({ parts, dueUnknown }: { parts: string[]; dueUnknown: boolean }) {
  const { t } = useTranslation("learn");
  return <p className="mt-2 text-sm text-gb-mute">{[...parts, ...(dueUnknown ? [t("home.dueUnknown")] : [])].join(" · ")}</p>;
}
