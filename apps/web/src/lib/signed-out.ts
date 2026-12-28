import { dropHandedLesson } from "@/lib/handed-lesson";
import { dropKeptTrack } from "@/lib/kept-track";

/**
 * Local side of signing out. The session itself is an HttpOnly cookie only the API can
 * delete, so a logout sent without a connection leaves it behind; the mark below stops the
 * next start from restoring that session before the API has ended it.
 */
const PENDING_KEY = "versado:logout-pending";

export function isLogoutPending(): boolean {
  try {
    return localStorage.getItem(PENDING_KEY) !== null;
  } catch {
    return false;
  }
}

export function setLogoutPending(pending: boolean): void {
  try {
    if (pending) localStorage.setItem(PENDING_KEY, "1");
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    // Storage unavailable: the logout request is then the only thing ending the session.
  }
}

const SESSION_KEY = "versado:signed-in";

/**
 * Whether this device was signed in when it was last used. The session cookie cannot be read here, and
 * asking the API can take many seconds when it has been idle: a first-time visitor must not wait for
 * that to see the landing page, and a learner must not see the landing page while it answers.
 */
export function wasSignedIn(): boolean {
  try {
    return localStorage.getItem(SESSION_KEY) !== null;
  } catch {
    return false;
  }
}

export function setSignedIn(signedIn: boolean): void {
  try {
    if (signedIn) localStorage.setItem(SESSION_KEY, "1");
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage unavailable: a learner sees the landing page until the API answers.
  }
}

/** Drop API answers kept on this device or in this page, so the next person to sign in never sees them. */
export function clearCachedUserData(): void {
  dropKeptTrack();
  dropHandedLesson();
  try {
    localStorage.removeItem("versado:dashboard-stats");
    if ("caches" in globalThis) void caches.delete("api-cache").catch(() => {}); // see sw.ts
  } catch {
    // Nothing cached, or storage unavailable.
  }
}
