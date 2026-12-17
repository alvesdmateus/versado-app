import { createBrowserRouter, type RouteObject } from "react-router";

/**
 * A browser tab for tests: the real history of the page with a router on it. happy-dom has no Navigation
 * API, so a small one is kept here; `modern: false` leaves it out, as older browsers do.
 */
const page = window as unknown as { happyDOM: { setURL(url: string): void }; navigation?: unknown };
const real = { push: window.history.pushState, replace: window.history.replaceState };
let router: ReturnType<typeof createBrowserRouter> | null = null;
let served: RouteObject[] = [];

export function openTab(routes: RouteObject[], path: string, { modern = true } = {}) {
  page.happyDOM.setURL("http://localhost" + path);
  window.history.replaceState(null, "", path);
  const urls: string[] = [location.href];
  const index = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;
  for (const [name, change] of [["pushState", real.push], ["replaceState", real.replace]] as const) {
    window.history[name] = (...args) => {
      change.apply(window.history, args);
      urls[index()] = location.href;
    };
  }
  if (modern)
    page.navigation = {
      get currentEntry() {
        return { index: index() };
      },
      entries: () => urls.map((url) => ({ url })),
    };
  served = routes;
  router = createBrowserRouter(routes);
  return router;
}

/** The same tab after a refresh: a new app on the history as it was. */
export function reloadTab() {
  router?.dispose();
  router = createBrowserRouter(served);
  return router;
}

export function closeTab() {
  router?.dispose();
  router = null;
  window.history.pushState = real.push;
  window.history.replaceState = real.replace;
  delete page.navigation;
}
