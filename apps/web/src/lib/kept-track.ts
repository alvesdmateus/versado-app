import type { TrackData } from "@/hooks/useTrackData";

/** The course read last, for the way back from one of its lessons. */
let kept: TrackData | null = null;

export const keepTrack = (data: TrackData) => {
  kept = data;
};

export const keptTrack = (trackId: string | undefined) => (kept && kept.track.id === trackId ? kept : null);

/** A finished lesson or a counted check changes what is open and what is due: the next page waits for the server. */
export const dropKeptTrack = () => {
  kept = null;
};
