import { describe, expect, it } from "bun:test";
import type { ModuleSpec } from "@versado/core";
import type { LearningModuleInput } from "@versado/validation";
import { attention, looks, offered, percent, scoresIn, SENTENCES, sentenceOf, shareMisses, sharesOf } from "./Attention";
import { countsOf, cut, piecesOf, SAMPLES, tokenCutter } from "./TokenCutter";
import type { InteractiveDefinition, Values } from "./types";
import { ADDED, ALIKE, asked, matches, offers, partsOf, PICKS, placesOf, SCENES, sceneOf, scoresOf, STAYS, stepOf, SWAPPED, wordArrows } from "./WordArrows";

const contentPath = "../../../../../api/src/content/ai-attention";
const { attentionModules } = (await import(contentPath)) as { attentionModules: LearningModuleInput[] };
const specOf = (id: string) => attentionModules.find((m) => m.id === id)!.spec as ModuleSpec;
const kind = (def: InteractiveDefinition, id: string, target: Values, values: Values) => def.evaluate(values, target, 0, specOf(id)).kind ?? "right";
const targetsOf = (id: string) => {
  const { stage3Prediction, practice, retentionHooks } = specOf(id);
  return [stage3Prediction.target, ...practice!.items.map((i) => i.target), retentionHooks.reviewTarget, ...retentionHooks.reviewVariants.map((v) => v.target)];
};

describe("token-cutter", () => {
  it("takes the longest known piece from the left, and spells out the rest", () => {
    expect(cut("friends", ["friend", "friends", "end"])).toEqual(["friends"]);
    expect(cut("yak", ["nap"])).toEqual(["y", "a", "k"]);
    expect(piecesOf({ text: 3 })).toEqual([["cat", "s"], ["sleep"]]);
    for (const { text, shelf } of SAMPLES) for (const word of text.split(" ")) expect(cut(word, shelf).join("")).toBe(word);
  });

  it("never needs more pieces when it knows more", () => {
    for (const text of [0, 1, 2]) {
      const counts = [0, 1, 2, 3, 4, 5, 6].map((known) => countsOf({ text, known }).pieces);
      expect(SAMPLES[text]!.shelf).toHaveLength(6);
      for (let i = 1; i < counts.length; i++) expect(counts[i]!).toBeLessThan(counts[i - 1]!);
    }
  });

  it("offers four different counts and names the shortcuts", () => {
    for (const t of targetsOf("ai-tokens-01")) {
      const { pieces, wholeWords, letters } = countsOf(t);
      expect(new Set([pieces, wholeWords, letters]).size).toBe(3);
      expect(tokenCutter.predictionControls(specOf("ai-tokens-01"), t)[0]!.choices).toHaveLength(4);
    }
    expect([2, 9, 3].map((count) => kind(tokenCutter, "ai-tokens-01", { text: 3 }, { count }))).toEqual(["wholeWords", "letters", "right"]);
  });
});

describe("word-arrows", () => {
  const gap = (a: readonly [number, number], b: readonly [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  it("lands nearest to the answer, while another word lies nearest to the start", () => {
    for (const scene of SCENES) {
      const at = placesOf(scene);
      const step = stepOf(scene);
      const land = [at.ask.at[0] + step[0], at.ask.at[1] + step[1]] as const;
      const others = (["from", "to", "back", "near"] as const).map((k) => at[k]);
      for (const o of others) expect(gap(o.at, land)).toBeGreaterThan(gap(at.answer.at, land) + 1);
      for (const k of ["from", "to", "back", "answer"] as const) expect(gap(at[k].at, at.ask.at)).toBeGreaterThan(gap(at.near.at, at.ask.at));
      expect(new Set(Object.values(at).map((p) => p.word)).size).toBe(6);
    }
  });

  it("keeps the options in alphabetical order and names the wrong ones", () => {
    const [control] = wordArrows.predictionControls(specOf("ai-words-01"), { scene: 0 });
    expect(control!.optionLabels).toEqual(["city", "lake", "street", "village"]);
    expect(control!.choices!.map((c) => placesOf(sceneOf({ scene: 0 }))[PICKS[c - 1]!].word)).toEqual([...control!.optionLabels!]);
    expect([1, 2, 3, 4].map((word) => kind(wordArrows, "ai-words-01", { scene: 0 }, { word }))).toEqual(["right", "wrongWay", "nearestWord", "samePair"]);
  });

  it("scores by direction: the longest arrow is never the best, and one points against", () => {
    for (const t of targetsOf("ai-agree-01")) {
      const scores = scoresOf(t);
      const lengths = offers(t).map((o) => Math.hypot(...o));
      const best = scores.indexOf(Math.max(...scores));
      expect(scores.filter((s) => s === scores[best])).toHaveLength(1);
      expect(lengths.indexOf(Math.max(...lengths))).not.toBe(best);
      expect(Math.min(...scores)).toBeLessThan(0);
      for (const [x, y] of [asked(t), ...offers(t)]) expect(Math.abs(x) <= 4 && Math.abs(y) <= 3).toBe(true);
    }
    const gate = specOf("ai-agree-01").stage3Prediction.target;
    expect([1, 2, 3, ALIKE].map((pick) => kind(wordArrows, "ai-agree-01", gate, { pick }))).toEqual(["lengthOnly", "right", "angleIgnored", "angleIgnored"]);
  });

  it("adds a fact only where both parts of the name fit", () => {
    expect([1, 2, 3].map((who) => matches(partsOf({ who })))).toEqual([true, false, false]);
    // One part alone never crosses, however strong.
    expect(matches([4, 0])).toBe(false);
    const id = "ai-facts-01";
    expect([STAYS, ADDED, SWAPPED].map((end) => kind(wordArrows, id, { fact: 0, who: 2 }, { end }))).toEqual(["right", "halfMatch", "replaces"]);
    expect(kind(wordArrows, id, { fact: 0, who: 1 }, { end: STAYS })).toBe("passesOver");
  });
});

describe("attention", () => {
  it("makes shares of one whole, each point worth the same factor", () => {
    const shares = sharesOf([3, 2, 1]);
    expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(shares[0]! / shares[1]!).toBeCloseTo(Math.E, 9);
    expect(shares.map(percent)).toEqual([67, 24, 9]);
  });

  it("keeps the share well apart from every shortcut, with one clear winner", () => {
    for (const t of targetsOf("ai-shares-01").filter((x) => x.build !== 1)) {
      const scores = scoresIn(t);
      expect(scores.filter((s) => s === Math.max(...scores))).toHaveLength(1);
      const truth = percent(Math.max(...sharesOf(scores)));
      for (const miss of Object.values(shareMisses(t))) expect(Math.abs(miss - truth)).toBeGreaterThanOrEqual(12);
    }
    const id = "ai-shares-01";
    expect([33, 50, 67, 100].map((top) => kind(attention, id, { s1: 3, s2: 2, s3: 1 }, { top }))).toEqual(["equalShare", "proportional", "right", "winnerTakesAll"]);
    expect([3, 4].map((s1) => kind(attention, id, { s2: 2, s3: 2, want: 79, build: 1 }, { s1 }))).toEqual(["offTarget", "right"]);
  });

  it("looks back only, and most at the word that settles the meaning", () => {
    for (const s of SENTENCES) {
      s.words.forEach((_, who) => expect(looks(s, who)).toHaveLength(who + 1));
      const shares = looks(s, s.asks);
      expect(shares.indexOf(Math.max(...shares))).toBe(s.helper);
      expect(s.helper).toBeLessThan(s.asks - 1);
      expect(offered(s)).toHaveLength(4);
    }
    // The two sentences to explore share their word, and lean it both ways.
    const [a, b] = SENTENCES;
    expect([a!.words[a!.asks], a!.lean]).toEqual([b!.words[b!.asks], -b!.lean as 1]);
  });

  it("names who was picked instead", () => {
    const id = "ai-look-01";
    const s = sentenceOf({ text: 2 });
    expect(offered(s).map((i) => [s.words[i], kind(attention, id, { text: 2 }, { look: i + 1 })])).toEqual([["river", "right"], ["the", "neighbour"], ["bank", "fixedMeaning"], ["twice", "peeks"]]);
  });
});
