import { useCallback, useEffect, useRef, useState } from "react";

/**
 * The time between a committed answer and its result. Some boards first play what the answer does (a
 * program running line by line, `revealMs`); until that ends the screen must not say how it went.
 * `start` calls `onEnd` when the run is over, in the same moment `running` turns false, so the text, the
 * button and the sound arrive together. Leaving the screen, or `cancel`, drops a result still waiting.
 */
export function useBoardRun() {
  const [running, setRunning] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  const start = useCallback((ms: number, onEnd: () => void) => {
    clearTimeout(timer.current);
    setRunning(ms > 0);
    timer.current = setTimeout(() => {
      onEnd();
      setRunning(false);
    }, ms);
  }, []);

  const cancel = useCallback(() => {
    clearTimeout(timer.current);
    setRunning(false);
  }, []);

  return { running, start, cancel };
}
