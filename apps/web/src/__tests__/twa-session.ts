import { detectTwaSession } from "@/lib/twa";

/** Puts the current test in an Android app session, the way a real launch does. */
export function startTwaSession() {
  detectTwaSession("android-app://live.versado.app/", () => window.sessionStorage);
}

/** Back to a normal browser visit. */
export function endTwaSession() {
  window.sessionStorage.clear();
}
