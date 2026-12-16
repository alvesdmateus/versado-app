import { useEffect, useRef } from "react";

/** Runs `onResume` when the app comes back to the foreground (an installed app can sleep for days). */
export function useOnResume(onResume: () => void) {
  const latest = useRef(onResume);
  latest.current = onResume;
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") latest.current();
    };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, []);
}
