import { RELEASE } from "./telemetry";

/**
 * Every release renames the built files and the host stops serving the old ones, so a page left open
 * during a release cannot load a part it has not used yet. Loading the app again gets the new release.
 */

/** Chrome, Firefox, Safari, and Vite for a stylesheet. */
const MISSING_FILE =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i;

/** Releases this tab has already reloaded by itself. Each gets one try, so a reload that does not help never repeats. */
const RELOADED_KEY = "versado:reloaded-releases";

const ACTIVATION_TIMEOUT_MS = 1_500;

let reloading = false;

export function isMissingFileError(error: unknown): boolean {
  return error instanceof Error && MISSING_FILE.test(error.message);
}

/**
 * Loads the app again, unless this release was already reloaded in this tab or the device is offline
 * (the browser's own offline page would replace ours). Returns whether a reload is on its way.
 */
export function reloadOnce(): boolean {
  if (reloading) return true;
  if (!navigator.onLine) return false;
  try {
    const reloaded = sessionStorage.getItem(RELOADED_KEY)?.split(" ") ?? [];
    if (reloaded.includes(RELEASE)) return false;
    sessionStorage.setItem(RELOADED_KEY, [...reloaded, RELEASE].join(" "));
  } catch {
    // Nothing would stop a second reload: leave it to the button.
    return false;
  }
  void loadLatestVersion();
  return true;
}

/** Reloads the page into the newest release this device has. */
export async function loadLatestVersion(): Promise<void> {
  reloading = true;
  try {
    await activateWaitingVersion();
  } catch {
    // No service worker here: the reload alone has to do.
  }
  window.location.reload();
  reloading = false;
}

/**
 * The service worker answers "/" from its own copy of the app, so while a newer one waits, a plain
 * reload opens the old release again. The newer one declines if another Versado window is open (see sw.ts).
 */
async function activateWaitingVersion(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration();
  const worker = registration?.waiting;
  if (!worker) return;
  await new Promise<void>((resolve) => {
    worker.addEventListener("statechange", () => worker.state === "activated" && resolve());
    setTimeout(resolve, ACTIVATION_TIMEOUT_MS);
    worker.postMessage({ type: "ACTIVATE_IF_ALONE" });
  });
}
