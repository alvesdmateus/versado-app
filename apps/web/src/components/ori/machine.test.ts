import { describe, expect, it } from "bun:test";
import { canAsk, initialOri, isVisible, moodOf, oriReducer, type CompanionMode, type OriEvent, type OriState, type Perch } from "./machine";

const slot = { name: "lesson" } as unknown as Element;
const other = { name: "review" } as unknown as Element;
const play = (events: OriEvent[], from: OriState = initialOri) => events.reduce(oriReducer, from);
const at = (perch: Partial<Perch> = {}): OriEvent => ({ type: "update", perch: { slot, answer: "Look here", ...perch } });
const standing = (mode: CompanionMode = "full", perch: Partial<Perch> = {}) =>
  play([{ type: "mode", mode }, { type: "arrive", perch: { slot, answer: "Look here", ...perch } }]);

describe("Ori's state machine", () => {
  it("is drawn only on a perch, for a learner whose choice is known and is not Hidden", () => {
    expect(isVisible(play([{ type: "arrive", perch: { slot } }]))).toBe(false);
    expect(isVisible(play([{ type: "mode", mode: "full" }]))).toBe(false);
    expect(isVisible(standing("full"))).toBe(true);
    expect(isVisible(standing("hints"))).toBe(true);
    expect(isVisible(standing("hidden"))).toBe(false);
  });

  it("full: thinks along, then reacts to each kind of outcome and settles", () => {
    for (const [outcome, mood] of [["correct", "discovery"], ["miss", "encouragement"], ["done", "celebration"]] as const) {
      const thinking = play([at({ thinking: true })], standing());
      expect(moodOf(thinking)).toBe("thinking");
      const reacting = play([at({ outcome })], thinking);
      expect(moodOf(reacting)).toBe(mood);
      expect(moodOf(play([{ type: "settle", id: reacting.gesture!.id }], reacting))).toBe("idle");
    }
  });

  it("reacts once to an outcome, and never to one that was there when he arrived", () => {
    const reacting = play([at({ outcome: "correct" })], standing());
    const settled = play([{ type: "settle", id: reacting.gesture!.id }, at({ outcome: "correct", answer: "Go on" })], reacting);
    expect(settled.gesture).toBeNull();
    expect(standing("full", { outcome: "correct" }).gesture).toBeNull();
  });

  it("hints only: no thinking pose and no reaction, but he answers", () => {
    const thinking = play([at({ thinking: true })], standing("hints"));
    expect(moodOf(thinking)).toBe("rest");
    expect(play([at()], thinking).gesture).toBeNull();
    const missed = play([at({ outcome: "miss" })], thinking);
    expect(missed.gesture).toBeNull();
    expect(play([{ type: "ask" }], missed).gesture?.kind).toBe("answer");
  });

  it("a request interrupts a reaction, and a reaction never interrupts an answer", () => {
    const reacting = play([at({ outcome: "correct" })], standing());
    const answering = play([{ type: "ask" }], reacting);
    expect(answering.gesture).toMatchObject({ kind: "answer", mood: "pointing" });
    // The timer of the reaction it replaced ends late: it must not cut the answer short.
    expect(play([{ type: "settle", id: reacting.gesture!.id }], answering)).toBe(answering);
    expect(play([at({ outcome: "done" })], answering).gesture).toBe(answering.gesture);
  });

  it("folds his wing away when the learner sends the answer off, not when it runs out", () => {
    for (const mode of ["full", "hints"] as const) {
      const answering = play([{ type: "ask" }], standing(mode));
      const folding = play([{ type: "ask" }], answering);
      expect(folding.gesture).toMatchObject({ kind: "fold", mood: "folding" });
      expect(play([{ type: "ask" }], folding).gesture?.kind).toBe("answer");
      expect(play([{ type: "settle", id: answering.gesture!.id }], answering).gesture).toBeNull();
    }
  });

  it("full: looks up once when the opening ends and the board is the learner's", () => {
    const looking = play([at({ thinking: true }), at()], standing());
    expect(looking.gesture).toMatchObject({ kind: "look", mood: "curious" });
    expect(play([at({ answer: "Try it" })], looking).gesture).toBe(looking.gesture);
    expect(standing().gesture).toBeNull();
    expect(play([at({ thinking: true })], looking).gesture).toBeNull();
  });

  it("cannot be asked while the learner thinks, and falls silent when they start", () => {
    const thinking = play([{ type: "ask" }, at({ thinking: true })], standing());
    expect(thinking.gesture).toBeNull();
    expect(canAsk(thinking)).toBe(false);
    expect(play([{ type: "ask" }], thinking)).toBe(thinking);
  });

  it("leaving drops the gesture and the perch; a late goodbye from the old screen changes nothing", () => {
    const answering = play([{ type: "ask" }], standing());
    expect(play([{ type: "leave", slot }], answering)).toMatchObject({ perch: null, gesture: null });
    const moved = play([{ type: "arrive", perch: { slot: other } }], answering);
    expect(moved.gesture).toBeNull();
    expect(play([{ type: "leave", slot }, at({ outcome: "correct" })], moved)).toBe(moved);
  });

  it("a new choice stops what he was doing", () => {
    const answering = play([{ type: "ask" }], standing());
    for (const mode of ["hints", "hidden"] as const) expect(play([{ type: "mode", mode }], answering).gesture).toBeNull();
  });
});
