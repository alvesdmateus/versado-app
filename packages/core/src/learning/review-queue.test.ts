import { describe, expect, it } from "bun:test";
import { boardFamily, interleaveChecks } from "./review-queue";

const check = (id: string, chapterId: string, interactive = chapterId) => ({ id, module: { chapterId, interactive } });
const chapters = (list: { module: { chapterId: string } }[]) => list.map((c) => c.module.chapterId).join("");
const repeats = (keys: string[]) => keys.filter((k, i) => i > 0 && k === keys[i - 1]).length;

describe("interleaveChecks", () => {
  it("alternates chapters even when they came due one chapter at a time", () => {
    const due = [check("1", "a"), check("2", "a"), check("3", "a"), check("4", "b"), check("5", "b"), check("6", "c")];
    const mixed = interleaveChecks(due);
    expect(mixed.map((c) => c.id).sort()).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(repeats(mixed.map((c) => c.module.chapterId))).toBe(0);
    expect(mixed[0]!.id).toBe("1"); // the longest overdue still opens the session
  });

  it("never leaves a chapter's tail back to back when it can be avoided", () => {
    // Every mix of three chapters with up to four checks each, in the worst (grouped) order.
    for (let a = 0; a <= 4; a++)
      for (let b = 0; b <= 4; b++)
        for (let c = 0; c <= 4; c++) {
          const due = [..."a".repeat(a), ..."b".repeat(b), ..."c".repeat(c)].map((k, i) => check(`${i}`, k));
          const most = Math.max(a, b, c);
          const unavoidable = Math.max(0, most - (a + b + c - most) - 1);
          expect({ a, b, c, repeats: repeats(interleaveChecks(due).map((x) => x.module.chapterId)) }).toEqual({ a, b, c, repeats: unavoidable });
        }
  });

  it("puts another family of boards between two that ask for the same thinking", () => {
    const due = [check("1", "a", "area-product"), check("2", "a", "binomial-square"), check("3", "a", "parabola"), check("4", "a", "algebra-tiles"), check("5", "a", "line-pair")];
    const mixed = interleaveChecks(due);
    expect(mixed[0]!.id).toBe("1");
    expect(repeats(mixed.map((c) => boardFamily(c.module.interactive)))).toBe(0);
    // Only one family left: at least the board changes.
    const areas = [check("1", "a", "area-product"), check("2", "a", "area-product"), check("3", "a", "algebra-tiles")];
    expect(repeats(interleaveChecks(areas).map((c) => c.module.interactive))).toBe(0);
  });

  it("alternates boards when only one chapter is due", () => {
    const due = [check("1", "a", "slope"), check("2", "a", "slope"), check("3", "a", "area"), check("4", "a", "parabola")];
    expect(repeats(interleaveChecks(due).map((c) => c.module.interactive))).toBe(0);
  });

  it("keeps an order that already mixes chapters, and handles short lists", () => {
    expect(chapters(interleaveChecks([check("1", "b"), check("2", "a"), check("3", "c")]))).toBe("bac");
    expect(interleaveChecks([])).toEqual([]);
    expect(interleaveChecks([check("1", "a")])).toHaveLength(1);
  });
});
