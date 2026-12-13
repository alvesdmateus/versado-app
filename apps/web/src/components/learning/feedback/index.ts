import { useCallback, useEffect, useState } from "react";
import { profileApi } from "@/lib/profile-api";
import { haptic, setHapticEnabled } from "@/lib/feedback";
import { cuesEnabled, playCue, primeCues, setCuesEnabled, type Cue } from "./cues";

export { CUES, playCue, primeCues, setCuesEnabled, shouldPlay, type Cue } from "./cues";
export { ParticleLayer, burst, burstFrom, spawn, advance, type BurstOptions, type Particle } from "./particles";

/** Vibration that goes with a cue on phones (respects the `hapticFeedback` preference). */
const HAPTIC: Partial<Record<Cue, Parameters<typeof haptic>[0]>> = {
  snap: "light",
  correct: "success",
  miss: "medium",
  complete: "success",
};

/** A cue plus its haptic: the one call boards and pages make when something they caused happens. */
export function cue(name: Cue, volume?: number) {
  playCue(name, volume);
  const h = HAPTIC[name];
  if (h) haptic(h);
}

/**
 * A lesson-like screen's side of the feedback layer: reads the user's sound and haptic preferences,
 * primes the cues on the first gesture, and offers a header toggle that saves `soundFeedback`.
 */
export function useLessonFeedback() {
  const [soundOn, setSoundOn] = useState(cuesEnabled());

  useEffect(() => {
    let alive = true;
    profileApi
      .getPreferences()
      .then((prefs) => {
        if (!alive) return;
        setCuesEnabled(prefs.soundFeedback ?? true);
        setHapticEnabled(prefs.hapticFeedback ?? true);
        setSoundOn(prefs.soundFeedback ?? true);
      })
      .catch(() => {});
    const prime = () => primeCues();
    window.addEventListener("pointerdown", prime, { once: true });
    window.addEventListener("keydown", prime, { once: true });
    return () => {
      alive = false;
      window.removeEventListener("pointerdown", prime);
      window.removeEventListener("keydown", prime);
    };
  }, []);

  const toggleSound = useCallback(() => {
    const next = !cuesEnabled();
    setCuesEnabled(next);
    setSoundOn(next);
    if (next) {
      primeCues();
      playCue("place");
    }
    profileApi.updatePreferences({ soundFeedback: next }).catch(() => {
      // Keep the learner's choice for this session even if saving it failed.
    });
  }, []);

  return { soundOn, toggleSound };
}
