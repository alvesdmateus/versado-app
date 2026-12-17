import { useCallback, useLayoutEffect, useRef } from "react";

/** Covers the second half of a double tap, and is over before anyone has read what the button says now. */
export const TAP_GUARD_MS = 400;

/**
 * For a button that keeps its place while its action changes (Continue becomes Check, Check becomes
 * Continue): a press right after the change was meant for the old action, so it does nothing. Each press
 * ignored this way starts the wait again, which also covers a held Enter key. The button stays enabled and
 * keeps its focus, and a press made on purpose counts the same by touch, keyboard or screen reader.
 *
 * `meaning` names what the button does now. Wrap its handler: `onClick={tap(check)}`.
 */
export function useTapGuard(meaning: string) {
  const changedAt = useRef(0);
  useLayoutEffect(() => {
    changedAt.current = Date.now();
  }, [meaning]);

  return useCallback(
    (act: () => void) => () => {
      const now = Date.now();
      const since = now - changedAt.current;
      // Negative when the phone's clock was set back: then nothing is known, and the press counts.
      if (since >= 0 && since < TAP_GUARD_MS) changedAt.current = now;
      else act();
    },
    []
  );
}
