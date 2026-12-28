import { describe, expect, test } from "bun:test";
import { labelBox, type Box } from "../board-kit";
import { ANGLED, clampOrbit, edges, frameOf, ORBIT, outline, projector, TOP, type Camera, type Dims, type Pt } from "./projection";

const REFERENCE: Dims = { w: 3, d: 2, h: 3 };
const frame = frameOf(REFERENCE);
const view = (camera: Camera, dims = REFERENCE, on = frame) => projector(camera, dims, on);
const angled = (orbit: number): Camera => ({ ...ANGLED, orbit });
const TURNS = Array.from({ length: ORBIT.max - ORBIT.min + 1 }, (_, i) => ORBIT.min + i);
const VIEWS = [TOP, ...TURNS.map(angled)];
const far = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

describe("projection", () => {
  test("starts at 35 degrees round and 27 up", () => expect(ANGLED).toEqual({ orbit: 35, elevation: 27 }));

  test("a cube one step across lands where the angles put it", () => {
    const at = view(ANGLED);
    const [from, to] = [at(0, 0, 0), at(1, 0, 0)];
    expect((to.x - from.x) / frame.unit).toBeCloseTo(0.8192, 3); // cos 35
    expect((to.y - from.y) / frame.unit).toBeCloseTo(0.454 * 0.5736, 3); // sin 27 · sin 35
  });

  test("upright stays upright, and a layer is as tall at every turn", () => {
    for (const orbit of TURNS) {
      const at = view(angled(orbit));
      const [floor, up] = [at(3, 2, 0), at(3, 2, 1)];
      expect(up.x).toBeCloseTo(floor.x, 9);
      expect(floor.y - up.y).toBeCloseTo(frame.unit * Math.cos((27 * Math.PI) / 180), 9);
    }
  });

  test("equal lengths stay equal: near or far, low or high", () => {
    const at = view(ANGLED);
    expect(far(at(0, 0, 0), at(1, 0, 0))).toBeCloseTo(far(at(2, 2, 3), at(3, 2, 3)), 9);
    expect(far(at(0, 0, 0), at(0, 1, 0))).toBeCloseTo(far(at(3, 1, 3), at(3, 2, 3)), 9);
  });

  test("from above every cell is a true square and the layers fall on one another", () => {
    const at = view(TOP);
    expect(far(at(0, 0, 3), at(1, 0, 3))).toBeCloseTo(frame.unit, 9);
    expect(far(at(0, 0, 3), at(0, 1, 3))).toBeCloseTo(frame.unit, 9);
    expect(far(at(1, 1, 0), at(1, 1, 3))).toBeCloseTo(0, 9);
  });

  test("the scale and the board do not depend on the view, and the floor stays put as layers are added", () => {
    const [low, high] = [view(ANGLED, { w: 3, d: 2, h: 1 }), view(ANGLED)];
    expect(low(3, 2, 0)).toEqual(high(3, 2, 0));
  });
});

describe("turning", () => {
  test("stops at 12 and 78 degrees", () => {
    expect(ORBIT).toEqual({ min: 12, max: 78 });
    expect([-400, 0, 11.4, 12, 35, 78, 78.6, 400].map(clampOrbit)).toEqual([12, 12, 12, 12, 35, 78, 78, 78]);
  });

  test("both sides stay wide enough to count their layers at the limits", () => {
    for (const orbit of [ORBIT.min, ORBIT.max]) {
      const at = view(angled(orbit));
      expect(at(3, 2, 0).x - at(0, 2, 0).x).toBeGreaterThan(20);
      expect(at(3, 0, 0).x - at(3, 2, 0).x).toBeGreaterThan(20);
    }
  });
});

/** Whether a point is inside the solid's outline. */
function inside(p: Pt, shape: Pt[]): boolean {
  let within = false;
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) within = !within;
  });
  return within;
}
const corners = (b: Box): Pt[] => [
  { x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x0, y: b.y1 }, { x: b.x1, y: b.y1 }, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 },
];
const meet = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe("edge labels", () => {
  const SIZE = 18;
  const boxes: Dims[] = [REFERENCE, { w: 1, d: 1, h: 1 }, { w: 4, d: 2, h: 2 }, { w: 3, d: 3, h: 4 }, { w: 6, d: 1, h: 1 }, { w: 1, d: 6, h: 2 }];

  for (const dims of boxes)
    for (const named of [false, true])
      test(`${dims.w} × ${dims.d} × ${dims.h}${named ? ", with names," : ""}: on the board, off the solid and apart, in every view`, () => {
        const own = frameOf(dims);
        const text = (name: keyof Dims) => (named ? `${name} = ${dims[name]}` : String(dims[name]));
        for (const camera of VIEWS) {
          const at = view(camera, dims, own);
          const shape = outline(at, dims);
          const labels = edges(at, dims, text, SIZE)
            .filter((e) => !(camera === TOP && e.name === "h"))
            .map((e) => labelBox(text(e.name), { x: e.label.x, y: e.label.y + SIZE * 0.36, anchor: "middle" }, SIZE));
          for (const box of labels) {
            expect(box.x0).toBeGreaterThanOrEqual(0);
            expect(box.x1).toBeLessThanOrEqual(own.width);
            expect(box.y1).toBeLessThanOrEqual(own.height - 20);
            expect(corners(box).some((p) => inside(p, shape))).toBe(false);
          }
          labels.forEach((a, i) => labels.slice(i + 1).forEach((b) => expect(meet(a, b)).toBe(false)));
          for (const p of shape) {
            expect(p.x).toBeGreaterThan(0);
            expect(p.x).toBeLessThan(own.width);
            expect(p.y).toBeGreaterThan(0);
            expect(p.y).toBeLessThan(own.height - 40);
          }
        }
      });
});
