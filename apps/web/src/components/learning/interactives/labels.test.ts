import { describe, expect, test } from "bun:test";
import { labelBox, labelPlacer, markBox, spotsAround, spotsBeside, strokeBoxes, type Box } from "./board-kit";

const frame: Box = { x0: 0, y0: 0, x1: 340, y1: 340 };
const hits = (a: Box, b: Box) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5;

describe("board label placement", () => {
  test("an arrow's count stays off the arrow at every angle", () => {
    for (let turn = 0; turn < 24; turn++) {
      const a = (turn * Math.PI) / 12;
      const arrow = [170, 170, 170 + 90 * Math.cos(a), 170 + 90 * Math.sin(a)] as const;
      const strokes = strokeBoxes(...arrow);
      const { place } = labelPlacer(frame, strokes);
      const box = labelBox("+3, −1", place("+3, −1", spotsBeside(...arrow, 14.5), 14.5), 14.5);
      expect(strokes.filter((s) => hits(s, box))).toEqual([]);
    }
  });

  test("a mark's address stays inside the board, even in a corner", () => {
    for (const [x, y] of [[26, 26], [314, 26], [26, 314], [314, 314]] as const) {
      const { place } = labelPlacer(frame, [markBox(x, y, 10)]);
      const box = labelBox("(−5, −5)", place("(−5, −5)", spotsAround(x, y, 13, x < 170 ? -1 : 1, y < 170 ? -1 : 1, 14.5), 14.5), 14.5);
      expect(box.x0 >= 0 && box.x1 <= 340 && box.y0 >= 0 && box.y1 <= 340).toBe(true);
    }
  });

  test("two labels for the same spot do not print over each other", () => {
    const { place } = labelPlacer(frame, []);
    const [a, b] = ["(2, 2)", "(2, 2)"].map((t) => labelBox(t, place(t, spotsAround(170, 170, 13, 1, 0, 14.5), 14.5), 14.5));
    expect(hits(a!, b!)).toBe(false);
  });
});
