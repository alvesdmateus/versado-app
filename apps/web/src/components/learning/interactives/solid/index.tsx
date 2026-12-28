import { useEffect, useReducer, useState, type ComponentType } from "react";
import { loadChunk } from "@/lib/load-chunk";
import { reportError } from "@/lib/telemetry";
import { withSpeech } from "../spoken";
import type { Spoken } from "../spoken-boards";
import type { BoardProps, InteractiveDefinition } from "../types";
import { asked, layersLeftOut, rules } from "./model";
import { SolidStill } from "./SolidStill";

let Turning: ComponentType<BoardProps> | null = null;
let loading: Promise<void> | null = null;

/** Downloads the turning view, once. A failed download can be asked for again. */
export function loadSolid(byHand = false): Promise<void> {
  loading ??= loadChunk(() => import("./SolidBoard"), byHand).then(
    (file) => void (Turning = file.default),
    (error) => {
      loading = null;
      throw error;
    }
  );
  return loading;
}

function Board(props: BoardProps) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [request, setRequest] = useState({ byHand: false });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (Turning) return;
    let alive = true;
    loadSolid(request.byHand).then(
      () => alive && redraw(),
      (error) => {
        if (navigator.onLine) reportError(error);
        if (alive) setFailed(true);
      }
    );
    return () => {
      alive = false;
    };
  }, [request]);

  const retry = (byHand: boolean) => {
    setFailed(false);
    setRequest({ byHand });
  };
  useEffect(() => {
    if (!failed) return;
    const again = () => retry(false);
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [failed]);

  return Turning ? <Turning {...props} /> : <SolidStill {...props} onRetry={failed ? () => retry(true) : undefined} />;
}

/** The task in words. It names the box, as the edges on the board do, and leaves the count to the learner. */
export const solidSpoken: Spoken = {
  problem: ({ target, spec, word }) => word("solid.box", { ...asked(target, spec) }),
  gap: ({ values, target, spec, verdict, word, num, signed, say }) => {
    const box = asked(target, spec);
    const left = layersLeftOut(box, values.total);
    const picked = say("gapPicked", { picked: num(values.total ?? 0), delta: signed(verdict!.delta) });
    return left > 0 ? `${picked} ${word("solid.layersLeft", { count: left })}` : picked;
  },
};

export const solidBoard: InteractiveDefinition = withSpeech({ Board, ...rules }, solidSpoken);
