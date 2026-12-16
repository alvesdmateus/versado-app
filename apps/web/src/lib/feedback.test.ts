import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { device, plugIn, sounds, unplug, vibrations } from "@/components/learning/feedback/feedback-probe";
import { haptic, playSound, setHapticEnabled, setSoundEnabled } from "./feedback";

describe("sound and haptics", () => {
  beforeEach(plugIn);
  afterEach(() => {
    unplug();
    setHapticEnabled(false);
    setSoundEnabled(false);
  });

  it("follows each preference on its own", () => {
    for (const [sound, motor] of [[true, true], [true, false], [false, true], [false, false]] as const) {
      plugIn();
      setSoundEnabled(sound);
      setHapticEnabled(motor);
      playSound("rate");
      haptic("light");
      expect([sounds.length, vibrations.length]).toEqual([+sound, +motor]);
    }
  });

  it("stays quiet instead of throwing when the device refuses", async () => {
    setSoundEnabled(true);
    setHapticEnabled(true);
    device.broken = true;
    expect(() => (playSound("flip"), haptic("success"))).not.toThrow();
    await Promise.resolve(); // an unhandled refusal would fail the run here
    unplug();
    expect(() => (playSound("flip"), haptic("success"))).not.toThrow();
    expect([sounds, vibrations]).toEqual([[], []]);
  });
});
