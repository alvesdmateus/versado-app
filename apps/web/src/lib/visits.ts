import type { VisitEvent } from "@versado/validation";
import { API_BASE } from "./api-client";
import { wasSignedIn } from "./signed-out";

/** Lives in memory only: playing again counts once, and a reload is a new visit. */
let counted = new Set<VisitEvent>();

/**
 * Adds one to a daily total on our API, for visitors without an account. Sends the step's name and
 * nothing else: no cookie, no ID. Nobody waits for it, and a count that fails is lost on purpose.
 */
export function countVisit(name: VisitEvent): void {
  if (counted.has(name) || wasSignedIn()) return;
  counted.add(name);
  try {
    // keepalive: the API can take a minute to wake up, and the visitor may have left by then.
    fetch(`${API_BASE}/visits`, { method: "POST", body: name, credentials: "omit", keepalive: true }).catch(() => {});
  } catch {
    // A browser that refuses the request must not stop the lesson.
  }
}

/** For tests: what a reload does. */
export function forgetVisit(): void {
  counted = new Set();
}
