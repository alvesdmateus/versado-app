/**
 * A box of unit cubes seen without perspective. A length keeps its size wherever it stands and however far the
 * solid is turned, and what is upright stays upright. Nothing here draws: this file only knows where points land.
 *
 * x runs along the front edge (w cubes), y towards the viewer (d cubes), z up (h layers).
 */
export interface Dims {
  w: number;
  d: number;
  h: number;
}

/** Degrees. `orbit` goes round the upright axis, `elevation` lifts the eye from the floor to right above. */
export interface Camera {
  orbit: number;
  elevation: number;
}

export interface Pt {
  x: number;
  y: number;
}

export const ANGLED: Camera = { orbit: 35, elevation: 27 };
export const TOP: Camera = { orbit: 0, elevation: 90 };

/** Past these a side face is seen almost edge on, and its layers can no longer be counted. */
export const ORBIT = { min: 12, max: 78 } as const;

export function clampOrbit(degrees: number): number {
  return Math.min(ORBIT.max, Math.max(ORBIT.min, Math.round(degrees)));
}

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** The board every view of a lesson shares: one scale and one size, in viewBox units. */
export interface Frame {
  width: number;
  height: number;
  unit: number;
  /** Where the solid turns: the middle of its floor across, the middle of the tallest solid up. */
  cx: number;
  cy: number;
  midZ: number;
}

const WIDTH = 340;
/** Room for the solid itself; what is left around it holds the labels of its edges. */
const FIGURE = { width: 212, height: 228 };
const ABOVE = 14;
const BELOW = 58;

/** The frame that holds the largest solid of a lesson from above and at every allowed turn. */
export function frameOf(largest: Dims): Frame {
  const { w, d, h } = largest;
  // The widest the floor gets while it turns is its diagonal.
  const across = Math.hypot(w, d);
  const tall = Math.max(d, Math.sin(rad(ANGLED.elevation)) * across + Math.cos(rad(ANGLED.elevation)) * h);
  const unit = Math.min(FIGURE.width / across, FIGURE.height / tall);
  return { width: WIDTH, height: ABOVE + tall * unit + BELOW, unit, cx: WIDTH / 2, cy: ABOVE + (tall * unit) / 2, midZ: h / 2 };
}

export type Project = (x: number, y: number, z: number) => Pt;

/** Where a point of the solid lands on the board. */
export function projector(camera: Camera, { w, d }: Dims, { unit, cx, cy, midZ }: Frame): Project {
  const [turn, lift] = [rad(camera.orbit), rad(camera.elevation)];
  return (x, y, z) => {
    const [px, py] = [x - w / 2, y - d / 2];
    return {
      x: cx + unit * (px * Math.cos(turn) - py * Math.sin(turn)),
      y: cy + unit * (Math.sin(lift) * (px * Math.sin(turn) + py * Math.cos(turn)) - Math.cos(lift) * (z - midZ)),
    };
  };
}

/** The outline of the solid: also what a finger takes to turn it. */
export const outline = (at: Project, { w, d, h }: Dims): Pt[] => [at(0, d, 0), at(w, d, 0), at(w, 0, 0), at(w, 0, h), at(0, 0, h), at(0, d, h)];

export const path = (points: Pt[], closed = true) => `M${points.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join("L")}${closed ? "Z" : ""}`;

export interface Edge {
  name: keyof Dims;
  from: Pt;
  to: Pt;
  /** Middle of the label: beside the middle of its edge, on the side away from the solid. */
  label: Pt;
}

/**
 * The three edges that carry the measures. They run along the outside of the solid, so at every allowed turn
 * their labels stand on empty floor and never on a face.
 */
export function edges(at: Project, dims: Dims, text: (name: keyof Dims) => string, size: number): Edge[] {
  const { w, d, h } = dims;
  const middle = at(w / 2, d / 2, h / 2);
  const ends: [keyof Dims, Pt, Pt][] = [
    ["w", at(0, d, 0), at(w, d, 0)],
    ["d", at(w, d, 0), at(w, 0, 0)],
    ["h", at(0, d, 0), at(0, d, h)],
  ];
  return ends.map(([name, from, to]) => {
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    let [nx, ny] = [(to.y - from.y) / length, -(to.x - from.x) / length];
    if (nx * (mid.x - middle.x) + ny * (mid.y - middle.y) < 0) [nx, ny] = [-nx, -ny];
    const gap = 9 + Math.abs(nx) * text(name).length * size * 0.3 + Math.abs(ny) * size * 0.36;
    return { name, from, to, label: { x: mid.x + nx * gap, y: mid.y + ny * gap } };
  });
}
