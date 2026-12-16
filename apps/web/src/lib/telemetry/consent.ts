/**
 * The learner's answer to "share crash reports and usage?", kept on this device.
 * No answer counts as no: nothing leaves the device until it is "granted".
 */
export type Consent = "granted" | "denied" | "unset";

const KEY = "versado:telemetry-consent";
const listeners = new Set<() => void>();
/** Used when storage is blocked, so an answer still holds until the page closes. */
let memory: Consent = "unset";

export function getConsent(): Consent {
  try {
    const value = localStorage.getItem(KEY);
    return value === "granted" || value === "denied" ? value : memory;
  } catch {
    return memory;
  }
}

export function setConsent(value: Consent): void {
  memory = value;
  try {
    if (value === "unset") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, value);
  } catch {
    // Storage blocked: `memory` holds it for this page.
  }
  listeners.forEach((listener) => listener());
}

export function onConsentChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
