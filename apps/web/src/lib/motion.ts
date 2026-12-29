import { useSyncExternalStore } from "react";

/**
 * Whether the app may move, in one place: the device's own setting, or "still" chosen in Profile.
 * The choice sits on <html data-motion="still">, where the styles read it (`motion-reduce` and
 * `motion-safe` in index.css), and in localStorage, so index.html applies it before the first paint.
 */
export type MotionPreference = "system" | "still";

const KEY = "versado:motion";
const QUERY = "(prefers-reduced-motion: reduce)";
const listeners = new Set<() => void>();

const device = () => (typeof window === "undefined" ? undefined : window.matchMedia?.(QUERY));

export function motionPreference(): MotionPreference {
  return typeof document !== "undefined" && document.documentElement.dataset.motion === "still" ? "still" : "system";
}

export function setMotionPreference(preference: MotionPreference) {
  if (preference === "still") document.documentElement.dataset.motion = "still";
  else delete document.documentElement.dataset.motion;
  try {
    if (preference === "still") localStorage.setItem(KEY, "still");
    else localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked: the choice holds until the page is closed, and comes back with the account.
  }
  listeners.forEach((changed) => changed());
}

export function motionReduced(): boolean {
  return motionPreference() === "still" || !!device()?.matches;
}

/** Calls `changed` whenever the answer may have changed, from the device or from Profile. */
export function onMotionChange(changed: () => void): () => void {
  const query = device();
  listeners.add(changed);
  query?.addEventListener?.("change", changed);
  return () => {
    listeners.delete(changed);
    query?.removeEventListener?.("change", changed);
  };
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(onMotionChange, motionReduced, () => false);
}
