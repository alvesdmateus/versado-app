/** Kept in a history entry that was placed on top of another one on purpose. */
interface Placed {
  /** The page this one belongs on. */
  below?: string;
  /** The page it was opened from, when that is another one: Back leads there, and nothing is put in between. */
  from?: string;
}

/** The part of the Navigation API used here; older browsers do not have it. */
interface NavigationEntries {
  currentEntry: { index: number } | null;
  entries(): { url: string | null }[];
}

/** The path under this page, or null when there is none in this app or the browser cannot say. */
export function pathBelow(state: unknown): string | null {
  const placed = (state as Placed | null)?.below;
  if (placed) return placed;
  const navigation = (window as { navigation?: NavigationEntries }).navigation;
  const index = navigation?.currentEntry?.index ?? 0;
  const url = index > 0 ? navigation!.entries()[index - 1]?.url : null;
  return url ? new URL(url).pathname : null;
}

/** The path Back leads to, known as far as `pathBelow` is. */
export const pathBack = (state: unknown): string | null => (state as Placed | null)?.from ?? pathBelow(state);

/** The state of a page opened from the page `from` that belongs on `below`. */
export const openedFrom = (from: string, below: string): Placed => (from === below ? { below } : { below, from });

/**
 * Turn the current history entry into `path` without showing it. The caller then pushes its own page on
 * top with the returned state, so Back leads to `path` however the learner got here.
 */
export function placeBelow(path: string): Placed {
  window.history.replaceState({ ...window.history.state, usr: null }, "", path);
  return { below: path };
}
