import type { HubData } from "@/hooks/useHubData";
import type { TrackData } from "@/hooks/useTrackData";

/** The course and the Learn hub read last, for the way back from a lesson opened there. */
let track: TrackData | null = null;
let hub: HubData | null = null;

export const keepTrack = (data: TrackData) => {
  track = data;
};

export const keptTrack = (trackId: string | undefined) => (track && track.track.id === trackId ? track : null);

export const keepHub = (data: HubData) => {
  hub = data;
};

export const keptHub = () => hub;

/** A finished lesson or a counted check changes what is open and what is due: the next page waits for the server. */
export const dropKeptTrack = () => {
  track = null;
  hub = null;
};
