import { useEffect, useRef, useState } from "react";
import { useOnReconnect } from "@/hooks/useOnReconnect";
import { useOnResume } from "@/hooks/useOnResume";
import { isFresh } from "@/lib/handed-lesson";
import { lessonJustLeft } from "@/lib/last-lesson";
import { onProgressSaved } from "@/lib/learning-api";

/** `readAt`: when the server was asked for this; 0 once it may be a stage behind, while a newer answer is on its way. */
export type Ready<T> = { kind: "ready"; readAt: number } & T;
type Waiting = { kind: "loading" } | { kind: "error" };

/**
 * What a page that leads to lessons shows. Stepping back from a lesson, the page is there at once as it was
 * (`kept`), and then with what changed in it. `id` names what is read; `other` answers are shown, never kept.
 */
export function useLearnRead<T extends object, Other extends { kind: string } = never>(
  id: string | undefined,
  read: () => Promise<Ready<T> | Other>,
  kept: () => T | null,
  keep: (data: Ready<T>) => void
) {
  type State = Waiting | Other | Ready<T>;
  const recall = (): State => {
    const data = lessonJustLeft() && kept();
    return data ? { ...data, kind: "ready", readAt: 0 } : { kind: "loading" };
  };
  const [state, setState] = useState<State>(recall);
  const [reload, setReload] = useState(0);
  /** What is on screen is an old copy: its refresh failed. */
  const [behind, setBehind] = useState(false);
  const refresh = useRef(() => {});

  useEffect(() => {
    let asked = 0;
    let shown = 0;
    let saves = 0;
    const load = async (failed: () => void) => {
      const turn = ++asked;
      const savesBefore = saves;
      try {
        const next = await read();
        if (turn < shown) return; // A newer read is on screen, or the screen is gone.
        shown = turn;
        if (next.kind === "ready") keep(next as Ready<T>);
        setBehind(false);
        setState(next.kind === "ready" && saves > savesBefore ? { ...next, readAt: 0 } : next);
      } catch {
        if (turn > shown) failed();
      }
    };
    const before = recall();
    setState(before);
    refresh.current = () => void load(() => (before.kind === "loading" && shown === 0 ? setState({ kind: "error" }) : setBehind(true)));
    refresh.current();
    // A lesson left while its last save was under way: show it finished once the server has it.
    const stop = onProgressSaved(() => {
      saves++;
      setState((s) => (s.kind === "ready" ? { ...s, readAt: 0 } : s));
      void load(() => {});
    });
    return () => {
      shown = Infinity;
      stop();
    };
  }, [id, reload]);

  useOnReconnect(() => refresh.current(), behind);
  // An installed app can be opened again days later: its lesson is ready to open once more by the time it is tapped.
  useOnResume(() => {
    if (state.kind === "ready" && !isFresh((state as Ready<T>).readAt)) refresh.current();
  });

  return { state, retry: () => setReload((r) => r + 1) };
}
