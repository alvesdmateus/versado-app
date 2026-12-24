import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { setCuesEnabled } from "@/components/learning/feedback";
import { device, live, plugIn, sounds, unplug } from "@/components/learning/feedback/feedback-probe";
import { MOODS } from "./machine";
import { hush, SOUND_OF, speak } from "./voice";

describe("Ori's voice", () => {
  beforeEach(() => {
    plugIn();
    setCuesEnabled(true);
  });
  afterEach(() => {
    hush();
    setCuesEnabled(false);
    unplug();
  });

  it("is silent at idle and rest, and uses all four sounds", () => {
    for (const mood of ["idle", "rest", "thinking"] as const) speak(mood);
    expect(sounds).toEqual([]);
    expect([...new Set(Object.values(SOUND_OF))].sort()).toEqual(["chime", "chirp", "flutter", "rustle"]);
  });

  it("holds one sound at a time however fast the moods change", () => {
    const alone = Object.fromEntries(MOODS.map((mood) => (hush(), speak(mood), [mood, live.size])));
    for (const mood of [...MOODS, ...MOODS.toReversed()]) {
      speak(mood);
      expect(live.size).toBe(alone[mood]!);
    }
    hush();
    expect(live.size).toBe(0);
  });

  it("takes a sound repeated at once for the same event", () => {
    speak("travel");
    speak("travel");
    expect(sounds).toEqual(["noise"]);
  });

  it("never throws when the device refuses or has no audio", () => {
    device.broken = true;
    expect(() => MOODS.forEach(speak)).not.toThrow();
    unplug();
    expect(() => MOODS.forEach(speak)).not.toThrow();
    expect(sounds).toEqual([]);
  });

  it("is silent while sound is off", () => {
    setCuesEnabled(false);
    MOODS.forEach(speak);
    expect(sounds).toEqual([]);
  });
});
