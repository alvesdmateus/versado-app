import type { TrackSummary } from "@versado/core";
import { useLearnRead, type Ready } from "@/hooks/useLearnRead";
import { keepTrack, keptTrack } from "@/lib/kept-track";
import { learningApi, type WireChapter, type WireModule } from "@/lib/learning-api";

export type TrackData = {
  track: TrackSummary;
  modules: WireModule[];
  chapters: WireChapter[];
  dueIds: Set<string>;
  /** The due checks could not be loaded, so an empty `dueIds` says nothing. */
  dueUnknown: boolean;
};

async function read(trackId: string | undefined): Promise<Ready<TrackData> | { kind: "missing" }> {
  if (!trackId) return { kind: "missing" };
  const readAt = Date.now();
  const [tracks, due] = await Promise.all([learningApi.listTracks(), learningApi.listDueReviews().catch(() => null)]);
  if (!tracks.some((tr) => tr.id === trackId)) return { kind: "missing" };
  const { track, modules, chapters } = await learningApi.getTrack(trackId);
  return { kind: "ready", track, modules, chapters, dueIds: new Set(due?.map((d) => d.module.id)), dueUnknown: !due, readAt };
}

/** A course with its chapters, modules and the user's due checks. */
export const useTrackData = (trackId: string | undefined) =>
  useLearnRead<TrackData, { kind: "missing" }>(trackId, () => read(trackId), () => keptTrack(trackId), keepTrack);
