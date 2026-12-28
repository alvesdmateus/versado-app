import { useEffect, useReducer, useState, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { PrimaryButton, Spinner } from "@/components/learning/ui";
import { loadChunk } from "@/lib/load-chunk";
import { reportError } from "@/lib/telemetry";
import { LoadingScreen } from "./LoadingScreen";

export type LazyPage = ComponentType & {
  preload: () => Promise<void>;
  /** Its code is here: opened now, it shows at once. */
  ready: () => boolean;
};

/** Quiet: nothing for the first moment, so a page that is already on the device opens without a flash. */
function PageLoading() {
  const { t } = useTranslation("common");
  return (
    <div
      role="status"
      className="flex h-64 items-center justify-center opacity-100 transition-opacity delay-300 duration-200 starting:opacity-0"
    >
      <Spinner />
      <span className="sr-only">{t("loading")}</span>
    </div>
  );
}

function PageFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation("errors");
  return (
    <section role="alert" className="gb-surface mx-auto flex max-w-xl flex-col gap-4 px-5 py-10">
      <h1 className="text-2xl font-extrabold">{t("page.title")}</h1>
      <p className="text-gb-mute">{t("page.description")}</p>
      <PrimaryButton onClick={onRetry}>{t("page.retry")}</PrimaryButton>
    </section>
  );
}

/**
 * A page whose code is downloaded when it is opened. `fullScreen` pages wait behind the app's own loading
 * screen, the rest in the space their layout gives them. A failed download can be tried again, and is by
 * itself when the connection returns.
 */
export function lazyPage(load: () => Promise<ComponentType>, { fullScreen = false } = {}): LazyPage {
  let page: ComponentType | null = null;
  let loading: Promise<void> | null = null;

  const preload = (byHand = false): Promise<void> => {
    loading ??= loadChunk(load, byHand).then(
      (loaded) => void (page = loaded),
      (error) => {
        loading = null;
        throw error;
      }
    );
    return loading;
  };

  function LazyPage() {
    const Page = page;
    const [, redraw] = useReducer((n: number) => n + 1, 0);
    const [request, setRequest] = useState({ byHand: false });
    const [failed, setFailed] = useState(false);

    useEffect(() => {
      if (Page) return;
      let alive = true;
      preload(request.byHand).then(
        () => alive && redraw(),
        (error) => {
          if (navigator.onLine) reportError(error);
          if (alive) setFailed(true);
        }
      );
      return () => {
        alive = false;
      };
    }, [Page, request]);

    const retry = (byHand: boolean) => {
      setFailed(false);
      setRequest({ byHand });
    };

    useEffect(() => {
      if (!failed) return;
      const again = () => retry(false);
      window.addEventListener("online", again);
      return () => window.removeEventListener("online", again);
    }, [failed]);

    if (Page) return <Page />;
    if (failed) return <PageFailed onRetry={() => retry(true)} />;
    return fullScreen ? <LoadingScreen /> : <PageLoading />;
  }

  return Object.assign(LazyPage, { preload: () => preload(), ready: () => page !== null });
}
