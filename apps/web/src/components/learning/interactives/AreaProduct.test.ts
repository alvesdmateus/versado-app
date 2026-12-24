import { describe, expect, it } from "bun:test";
import { areaProduct } from "./AreaProduct";
import type { ModuleSpec } from "@versado/core";

const spec = {} as ModuleSpec; // Not read by solve or evaluate.
const judge = (a: number, b: number) => areaProduct.evaluate({ a, b }, { area: 30 }, 0, spec);

describe("a rectangle with both sides free", () => {
  it("accepts every rectangle of the area, whichever way round", () => {
    for (const [a, b] of [[5, 6], [6, 5], [10, 3]] as const) expect(judge(a, b).correct).toBe(true);
  });
  it("counts the tiles over or under the goal", () => {
    expect(judge(6, 6)).toMatchObject({ correct: false, delta: 6 });
    expect(judge(4, 7)).toMatchObject({ correct: false, delta: -2 });
  });
  it("is solved by one that fits the board", () => {
    const { a, b } = areaProduct.solve({ area: 30 }, spec);
    expect(a! * b!).toBe(30);
    expect(b!).toBeLessThanOrEqual(8);
  });
});
