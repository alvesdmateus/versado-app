import { useSyncExternalStore } from "react";

/**
 * From this width the tabs stand in a rail at the side, and so they do in a low window (a phone on its side),
 * where a bar would take a fifth of the height. It is the room that counts, never the device.
 */
const WIDE = "(min-width: 840px), (min-width: 560px) and (max-height: 500px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export const useWideScreen = () => useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches);
