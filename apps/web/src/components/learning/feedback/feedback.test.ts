import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { CUE_GAP_MS, CUES, shouldPlay } from "./cues";
import { plugIn, sounds } from "./feedback-probe";
import { advance, spawn } from "./particles";

describe("feedback cues", () => {
  it("never plays when sound is off", () => {
    for (const cue of CUES) expect(shouldPlay(cue, 1000, undefined, false)).toBe(false);
  });

  it("throttles repeated control cues so a dragged rail ticks instead of buzzing", () => {
    expect(shouldPlay("step", 1000, undefined, true)).toBe(true);
    expect(shouldPlay("step", 1000 + CUE_GAP_MS.step - 1, 1000, true)).toBe(false);
    expect(shouldPlay("step", 1000 + CUE_GAP_MS.step, 1000, true)).toBe(true);
  });

  it("never throttles a verdict away", () => {
    for (const cue of ["run", "correct", "miss", "complete"] as const) expect(shouldPlay(cue, 1000, 1000, true)).toBe(true);
  });
});

describe("cues still on their way", async () => {
  // Its own copy: the app's one may already hold every sound, loaded by a page another test file opened.
  const ownCopy = "./cues?on-their-way";
  const { cancelPendingCues, muteCues, playCue, setCuesEnabled } = (await import(ownCopy)) as typeof import("./cues");
  const realFetch = globalThis.fetch;
  let arrive: () => void;
  beforeEach(() => {
    plugIn();
    globalThis.fetch = (() => new Promise((r) => (arrive = () => r(new Response("miss"))))) as unknown as typeof fetch;
    setCuesEnabled(true);
  });
  afterEach(() => {
    setCuesEnabled(false);
    globalThis.fetch = realFetch;
  });

  it("are dropped by mute, also when sound comes back before the file, and by leaving the screen", async () => {
    playCue("miss");
    muteCues();
    setCuesEnabled(true);
    arrive();
    await new Promise((r) => setTimeout(r, 20));
    expect(sounds).toEqual([]);
    playCue("complete");
    cancelPendingCues();
    arrive();
    await new Promise((r) => setTimeout(r, 20));
    expect(sounds).toEqual([]);
    playCue("miss"); // Loaded now: a new one plays.
    expect(sounds).toEqual(["miss"]);
  });
});

describe("confirmation particles", () => {
  const fixed = () => 0.5;

  it("throws pegs evenly around the origin in the given colours", () => {
    const ps = spawn(100, 50, 4, ["a", "b"], 200, fixed);
    expect(ps).toHaveLength(4);
    expect(ps.map((p) => p.color)).toEqual(["a", "b", "a", "b"]);
    for (const p of ps) expect([p.x, p.y]).toEqual([100, 50]);
    // Four directions a quarter turn apart.
    const angles = ps.map((p) => Math.atan2(p.vy + 200 * 0.25, p.vx));
    expect(angles[1]! - angles[0]!).toBeCloseTo(Math.PI / 2, 5);
  });

  it("slows the pegs down and retires them within a second", () => {
    let ps = spawn(0, 0, 10, ["a"], 260, fixed);
    const v0 = Math.hypot(ps[0]!.vx, ps[0]!.vy);
    ps = advance(ps, 0.1);
    expect(Math.hypot(ps[0]!.vx, ps[0]!.vy)).toBeLessThan(v0);
    for (let i = 0; i < 20; i++) ps = advance(ps, 0.05);
    expect(ps).toHaveLength(0);
  });
});
