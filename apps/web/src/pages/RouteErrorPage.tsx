import { useLayoutEffect, useState } from "react";
import { useRouteError } from "react-router";
import { ErrorScreen } from "@/components/shared/ErrorScreen";
import { LoadingScreen } from "@/components/shared/LoadingScreen";
import { isMissingFileError, reloadOnce } from "@/lib/app-update";

/**
 * Takes the place of a page that crashed (`main.tsx` reports the crash). A file that went missing in a
 * release is fixed by loading the app again, so that is tried once first. Nothing open is lost by it:
 * only a page that is already gone gets here.
 */
export function RouteErrorPage() {
  const missingFile = isMissingFileError(useRouteError());
  const [reloading, setReloading] = useState(missingFile);

  useLayoutEffect(() => {
    if (missingFile) setReloading(reloadOnce());
  }, [missingFile]);

  return reloading ? <LoadingScreen /> : <ErrorScreen missingFile={missingFile} />;
}
