import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Logo, buttonClass } from "@versado/ui";
import { reloadAfterCrash } from "@/lib/app-update";

/** A band across its pegs with one side missing, drawn dashed red as on the lesson boards. */
function MissingSide() {
  return (
    <svg viewBox="0 0 72 72" className="-ml-2.5 h-28 w-28" fill="none" aria-hidden>
      {[8, 36, 64].flatMap((x) => [8, 36, 64].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r={2} fill="var(--color-gb-peg)" />))}
      <path d="M64 36 8 64 36 8" stroke="var(--color-gb-ink)" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M36 8 64 36" stroke="var(--color-band-red)" strokeWidth={2.5} strokeDasharray="6 4" />
    </svg>
  );
}

/**
 * The full-screen stop for a crash. It can stand outside the router, so its way home is a plain link,
 * which also loads the app afresh.
 */
export function ErrorScreen() {
  // Nothing above this can wait for a language file that is still on its way: it says it in English instead.
  const { t } = useTranslation("errors", { useSuspense: false });
  const [reloading, setReloading] = useState(false);

  return (
    <main className="gb-surface flex min-h-dvh flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col sm:my-auto sm:flex-none">
        <Logo size="sm" className="self-start" />
        <div role="alert" className="my-auto py-8">
          <MissingSide />
          <h1 className="mt-8 text-balance text-display font-extrabold">{t("boundary.title")}</h1>
          <p className="mt-3 text-pretty text-base text-gb-mute">{t("boundary.description")}</p>
        </div>
        <div className="flex flex-col gap-2">
          <Button
            size="lg"
            fullWidth
            disabled={reloading}
            onClick={() => {
              setReloading(true);
              void reloadAfterCrash();
            }}
          >
            {t("boundary.reload")}
          </Button>
          {window.location.pathname !== "/" && (
            <a href="/" className={buttonClass({ variant: "ghost", size: "lg", fullWidth: true })}>
              {t("boundary.home")}
            </a>
          )}
        </div>
      </div>
    </main>
  );
}
