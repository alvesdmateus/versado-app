import { useEffect, useRef, useState } from "react";
import type { TrackSummary } from "@versado/core";
import { useOnReconnect } from "@/hooks/useOnReconnect";
import { lessonJustLeft } from "@/lib/last-lesson";
import { keepTrack, keptTrack } from "@/lib/kept-track";
import { learningApi, onProgressSaved, type WireChapter, type WireModule } from "@/lib/learning-api";

export type TrackData = {
  track: TrackSummary;
  modules: WireModule[];
  chapters: WireChapter[];
  dueIds: Set<string>;
  /** The due checks could not be loaded, so an empty `dueIds` says nothing. */
  dueUnknown: boolean;
  /** When the server gave this; 0 while a newer answer is on its way. */
  readAt: number;
};

export type TrackDataState = { kind: "loading" } | { kind: "error" } | { kind: "missing" } | ({ kind: "ready" } & TrackData);

async function read(trackId: string | undefined): Promise<TrackDataState> {
  if (!trackId) return { kind: "missing" };
  const [tracks, due] = await Promise.all([learningApi.listTracks(), learningApi.listDueReviews().catch(() => null)]);
  if (!tracks.some((tr) => tr.id === trackId)) return { kind: "missing" };
  const { track, modules, chapters } = await learningApi.getTrack(trackId);
  return { kind: "ready", track, modules, chapters, dueIds: new Set(due?.map((d) => d.module.id)), dueUnknown: !due, readAt: Date.now() };
}

/** Stepping back from a lesson, the page shows at once as it was, and then what changed in it. */
function recall(trackId: string | undefined): TrackDataState {
  const kept = lessonJustLeft() && keptTrack(trackId);
  return kept ? { kind: "ready", ...kept, readAt: 0 } : { kind: "loading" };
}

/** A course with its chapters, modules and the user's due checks. */
export function useTrackData(trackId: string | undefined) {
  const [state, setState] = useState<TrackDataState>(() => recall(trackId));
  const [reload, setReload] = useState(0);
  /** The course on screen is an old copy: its refresh failed. */
  const [behind, setBehind] = useState(false);
  const refresh = useRef(() => {});

  useEffect(() => {
    let asked = 0;
    let shown = 0;
    const load = async (failed: () => void) => {
      const id = ++asked;
      try {
        const next = await read(trackId);
        if (id < shown) return; // A newer read is on screen, or the screen is gone.
        shown = id;
        if (next.kind === "ready") keepTrack(next);
        setBehind(false);
        setState(next);
      } catch {
        if (id > shown) failed();
      }
    };
    const before = recall(trackId);
    setState(before);
    refresh.current = () => void load(() => (before.kind === "loading" ? setState({ kind: "error" }) : setBehind(true)));
    refresh.current();
    // A lesson left while its last save was under way: show it finished once the server has it.
    const stop = onProgressSaved(() => void load(() => {}));
    return () => {
      shown = Infinity;
      stop();
    };
  }, [trackId, reload]);

  useOnReconnect(() => refresh.current(), behind);

  return { state, retry: () => setReload((r) => r + 1) };
}
