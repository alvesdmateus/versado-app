/** Package name of the Play Store app (`versado-android/app/build.gradle`, applicationId). */
const ANDROID_PACKAGE = "live.versado.app";

// Chrome reports the launching app as `android-app://<package>`, optionally followed by a path or
// query. Anchoring the end keeps `live.versado.app.other` and every other app out.
const TWA_REFERRER = new RegExp(
  `^android-app://${ANDROID_PACKAGE.replaceAll(".", "\\.")}(?:[/?#]|$)`
);

const STORAGE_KEY = "versado:twa-session";

/**
 * True when the page runs inside the Play Store app (a Trusted Web Activity).
 *
 * The referrer identifies the app only on the first document of the session, so the result is
 * remembered in `sessionStorage`: it survives reloads and the Google sign-in round trip, and dies with
 * the tab. Never move it to `localStorage` or a cookie: the app shares those with the Chrome browser,
 * so one app launch would hide payments in every later browser visit.
 */
export function detectTwaSession(
  referrer: string,
  getStorage: () => Pick<Storage, "getItem" | "setItem">
): boolean {
  const launchedByApp = TWA_REFERRER.test(referrer);
  try {
    const storage = getStorage();
    if (launchedByApp) storage.setItem(STORAGE_KEY, "1");
    return launchedByApp || storage.getItem(STORAGE_KEY) === "1";
  } catch {
    return launchedByApp; // Storage blocked: only this document can be recognised.
  }
}

/**
 * Google Play's Payments policy forbids leading users of the Android app to any payment method other
 * than Play Billing, so every checkout, price and upgrade offer must be hidden when this is true.
 */
export function isTwaSession(): boolean {
  return detectTwaSession(document.referrer, () => window.sessionStorage);
}

// Record the launch as soon as the bundle loads: by the time a payment screen asks, the user may have
// been through Google sign-in or a reload, and the referrer is gone.
isTwaSession();
