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

/** Drop API answers kept on this device, so the next person to sign in never sees them. */
export function clearCachedUserData(): void {
  try {
    localStorage.removeItem("versado:dashboard-stats");
    if ("caches" in globalThis) void caches.delete("api-cache").catch(() => {}); // see sw.ts
  } catch {
    // Nothing cached, or storage unavailable.
  }
}
