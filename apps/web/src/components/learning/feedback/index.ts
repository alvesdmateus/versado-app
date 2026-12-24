import { useEffect, useRef, useState } from "react";
import { profileApi } from "@/lib/profile-api";
import { haptic, setHapticEnabled } from "@/lib/feedback";
import { cancelPendingCues, cuesEnabled, holdCues, muteCues, playCue, primeCues, setCuesEnabled, type Cue } from "./cues";

export { CUES, cancelPendingCues, cuesHeld, muteCues, playCue, primeCues, setCuesEnabled, shouldPlay, soundChoices, type Cue } from "./cues";
export { ParticleLayer, burst, burstFrom, spawn, advance, type BurstOptions, type Particle } from "./particles";

/** Vibration that goes with a cue on phones (respects the `hapticFeedback` preference). */
const HAPTIC: Partial<Record<Cue, Parameters<typeof haptic>[0]>> = {
  snap: "light",
  correct: "success",
  miss: "medium",
  complete: "complete",
  saved: "light",
};

/** A cue plus its haptic: the one call boards and pages make when something they caused happens. */
export function cue(name: Cue, volume?: number) {
  playCue(name, volume);
  const h = HAPTIC[name];
  if (h) haptic(h);
}

/**
 * A lesson-like screen's side of the feedback layer: reads the user's sound and haptic preferences,
 * primes the cues on a gesture, and offers a header toggle that saves `soundFeedback`.
 * Until the preferences arrive, and when they cannot be read, the screen stays silent: everything a
 * cue says is also on screen, and a learner who muted the app must never hear it. Call once per screen.
 * With `account: false` (the public sample lesson) there are no preferences: it opens muted, and the
 * toggle lasts as long as the screen.
 */
export function useLessonFeedback({ account = true }: { account?: boolean } = {}) {
  const [soundOn, setSoundOn] = useState(cuesEnabled());
  /** The learner used the toggle here: a slower answer about the old preference must not undo it. */
  const chosen = useRef(false);

  useEffect(() => {
    let alive = true;
    setCuesEnabled(false);
    setHapticEnabled(false);
    if (account) {
      profileApi
        .getPreferences()
        .then((prefs) => {
          if (!alive) return;
          setHapticEnabled(prefs.hapticFeedback ?? true);
          if (chosen.current) return;
          setCuesEnabled(prefs.soundFeedback ?? true);
          setSoundOn(prefs.soundFeedback ?? true);
        })
        .catch(() => {
          if (!alive || chosen.current) return;
          setCuesEnabled(false);
          setSoundOn(false);
        });
    } else {
      holdCues(true);
      setSoundOn(false);
    }
    // Every gesture, not only the first: the first may come before the preferences do.
    const prime = () => primeCues();
    window.addEventListener("pointerdown", prime);
    window.addEventListener("keydown", prime);
    return () => {
      alive = false;
      cancelPendingCues();
      if (!account) holdCues(false);
      window.removeEventListener("pointerdown", prime);
      window.removeEventListener("keydown", prime);
    };
  }, [account]);

  const toggleSound = () => {
    const next = !soundOn;
    chosen.current = true;
    if (next) setCuesEnabled(true);
    else muteCues();
    setSoundOn(next);
    if (next) {
      primeCues();
      playCue("place");
    }
    if (!account) return;
    profileApi.updatePreferences({ soundFeedback: next }).catch(() => {
      // Keep the learner's choice on this screen even if saving it failed.
    });
  };

  return { soundOn, toggleSound };
}
