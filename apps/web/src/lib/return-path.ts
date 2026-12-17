/**
 * Where to go after signing in. The way back travels in the address (`/auth/login?next=…`), so it survives a reload,
 * and anyone can write such a link: only a page of this app is accepted.
 */
const HOME = "/";
const BASE = "https://app.invalid"; // Any address the app does not have: it only shows whether a value leaves it.

/** `value` is already decoded, once, by URLSearchParams. Never decode it again. */
export function returnPath(value: string | null): string {
  if (!value?.startsWith("/")) return HOME;
  let url: URL;
  try {
    // The browser's own parser sees what a pattern would miss: `/\host`, `/<tab>/host`.
    url = new URL(value, BASE);
  } catch {
    return HOME;
  }
  // `/.//host` stays on this site but shortens to `//host`, which would not.
  if (url.origin !== BASE || url.pathname.startsWith("//")) return HOME;
  if (/^\/auth(\/|$)/i.test(url.pathname)) return HOME; // The account pages lead nowhere by themselves.
  return url.pathname + url.search + url.hash;
}

/** The sign-in page, with the way back to `path`. */
export function loginPath(path: string): string {
  return path === HOME ? "/auth/login" : `/auth/login?next=${encodeURIComponent(path)}`;
}

/** Google leaves the app and returns at /auth/callback, so its way back waits in this tab. */
const KEY = "versado:return-path";

export function keepReturnPath(path: string): void {
  try {
    if (path === HOME) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, path);
  } catch {
    // Storage blocked: signing in leads home.
  }
}

export function keptReturnPath(): string {
  try {
    return returnPath(sessionStorage.getItem(KEY));
  } catch {
    return HOME;
  }
}
