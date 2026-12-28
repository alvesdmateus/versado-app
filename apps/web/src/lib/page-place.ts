/**
 * How far a page was scrolled when it opened a lesson, noted in its own history entry: only Back to that
 * entry finds it, also after the lesson was reloaded. The browser cannot do this alone: it puts the page back
 * while the shorter lesson is still on screen.
 */
interface Entry {
  place?: { y: number; used: boolean };
}

export const keepPlace = () =>
  window.history.replaceState({ ...window.history.state, place: { y: window.scrollY, used: false } } satisfies Entry, "");

/** For the first return to the page, and every one straight from the lesson; any other visit is not a return. */
export function takePlace(fromLesson: boolean): number | null {
  const entry = window.history.state as Entry | null;
  if (!entry?.place || (entry.place.used && !fromLesson)) return null;
  window.history.replaceState({ ...entry, place: { ...entry.place, used: true } }, "");
  return entry.place.y;
}
