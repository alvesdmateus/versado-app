import { useSyncExternalStore } from "react";

/** From this width the tabs stand in a rail at the side. It is the room that counts, never the device. */
const WIDE = "(min-width: 840px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export const useWideScreen = () => useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches);
