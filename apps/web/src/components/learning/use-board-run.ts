import { useCallback, useEffect, useRef, useState } from "react";
import { onMotionChange, motionReduced } from "@/lib/motion";

/**
 * The time between a committed answer and its result. Some boards first play what the answer does (a
 * program running line by line, `revealMs`); until that ends the screen must not say how it went.
 * `start` calls `onEnd` when the run is over, in the same moment `running` turns false, so the text, the
 * button and the sound arrive together. Leaving the screen, or `cancel`, drops a result still waiting.
 * When movement is switched off midway the board jumps to its last frame, so the result comes at once.
 */
export function useBoardRun() {
  const [running, setRunning] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const waiting = useRef<(() => void) | null>(null);

  const start = useCallback((ms: number, onEnd: () => void) => {
    clearTimeout(timer.current);
    setRunning(ms > 0);
    waiting.current = () => {
      clearTimeout(timer.current);
      waiting.current = null;
      onEnd();
      setRunning(false);
    };
    timer.current = setTimeout(waiting.current, ms);
  }, []);

  const cancel = useCallback(() => {
    clearTimeout(timer.current);
    waiting.current = null;
    setRunning(false);
  }, []);

  useEffect(() => {
    const stop = onMotionChange(() => {
      if (motionReduced()) waiting.current?.();
    });
    return () => {
      stop();
      clearTimeout(timer.current);
      waiting.current = null;
    };
  }, []);

  return { running, start, cancel };
}
