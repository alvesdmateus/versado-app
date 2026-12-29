import { useEffect, useRef } from "react";

/**
 * When the connection last returned, until a page has used it. A request sent just before that moment
 * can still fail after it; the page then starts to wait for a return that has already happened.
 */
let returnedAt = -Infinity;
const STILL_NEWS_MS = 20_000;
window.addEventListener("online", () => (returnedAt = Date.now()));
window.addEventListener("offline", () => (returnedAt = -Infinity));

/** Runs `onReconnect` each time the device gets its connection back, while `waiting`; at once if that has only just happened. */
export function useOnReconnect(onReconnect: () => void, waiting = true) {
  const latest = useRef(onReconnect);
  latest.current = onReconnect;
  useEffect(() => {
    if (!waiting) return;
    const run = () => {
      returnedAt = -Infinity; // Once each time: if the next try fails too, the learner decides.
      latest.current();
    };
    if (navigator.onLine && Date.now() - returnedAt < STILL_NEWS_MS) run();
    window.addEventListener("online", run);
    return () => window.removeEventListener("online", run);
  }, [waiting]);
}
