import { useEffect, useRef } from "react";

/** Runs `onReconnect` each time the device gets its connection back, while `waiting`. */
export function useOnReconnect(onReconnect: () => void, waiting = true) {
  const latest = useRef(onReconnect);
  latest.current = onReconnect;
  useEffect(() => {
    if (!waiting) return;
    const run = () => latest.current();
    window.addEventListener("online", run);
    return () => window.removeEventListener("online", run);
  }, [waiting]);
}
