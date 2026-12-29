import type { TrackSummary } from "@versado/core";
import { useLearnRead, type Ready } from "@/hooks/useLearnRead";
import { keepHub, keptHub } from "@/lib/kept-track";
import { learningApi, type WireChapter, type WireModule } from "@/lib/learning-api";
import { profileApi } from "@/lib/profile-api";

export type HubTrack = { modules: WireModule[]; chapters: WireChapter[] };
/** `due` is null, and a track is missing from `details`, when that part could not be loaded. */
export type HubData = { tracks: TrackSummary[]; details: Map<string, HubTrack>; activeId: string | null; due: number | null };

async function read(): Promise<Ready<HubData>> {
  const readAt = Date.now();
  const [tracks, prefs, due] = await Promise.all([
    learningApi.listTracks(),
    profileApi.getPreferences().catch(() => null),
    learningApi.listDueReviews().catch(() => null),
  ]);
  const loaded = await Promise.all(tracks.map((tr) => learningApi.getTrack(tr.id).catch(() => null)));
  const details = new Map<string, HubTrack>();
  loaded.forEach((d, i) => d && details.set(tracks[i]!.id, d));
  const activeId = tracks.find((tr) => tr.id === prefs?.activeLearningTrackId)?.id ?? null;
  return { kind: "ready", tracks, details, activeId, due: due?.length ?? null, readAt };
}

/** Every course with its lessons, the one to continue, and how many checks are due. */
export const useHubData = () => useLearnRead<HubData>("hub", read, keptHub, keepHub);

/** Opening a course makes it the one "Continue" returns to, also on the copy kept for the way back. */
export function rememberTrack(trackId: string) {
  const hub = keptHub();
  if (hub) keepHub({ ...hub, activeId: trackId });
  profileApi.updatePreferences({ activeLearningTrackId: trackId }).catch(() => {});
}
