/**
 * Small dense linear solver for the circuit simulator: Gaussian elimination with partial pivoting.
 * Breadboard circuits have a few dozen nodes at most, so O(n³) on a flat Float64Array is plenty.
 */

const PIVOT_EPSILON = 1e-18;

/**
 * Solves A·x = b for an n×n row-major matrix. Mutates `a` and `b`. Returns null when the matrix is
 * singular (a pivot vanishes), so callers can fall back instead of throwing.
 */
export function solveDense(a: Float64Array, b: Float64Array, n: number): Float64Array | null {
  for (let k = 0; k < n; k++) {
    let pivotRow = k;
    let pivotAbs = Math.abs(a[k * n + k]!);
    for (let i = k + 1; i < n; i++) {
      const abs = Math.abs(a[i * n + k]!);
      if (abs > pivotAbs) {
        pivotAbs = abs;
        pivotRow = i;
      }
    }
    if (!(pivotAbs > PIVOT_EPSILON)) return null;
    if (pivotRow !== k) {
      for (let j = k; j < n; j++) {
        const t = a[k * n + j]!;
        a[k * n + j] = a[pivotRow * n + j]!;
        a[pivotRow * n + j] = t;
      }
      const t = b[k]!;
      b[k] = b[pivotRow]!;
      b[pivotRow] = t;
    }
    const pivot = a[k * n + k]!;
    for (let i = k + 1; i < n; i++) {
      const factor = a[i * n + k]! / pivot;
      if (factor === 0) continue;
      for (let j = k; j < n; j++) a[i * n + j] = a[i * n + j]! - factor * a[k * n + j]!;
      b[i] = b[i]! - factor * b[k]!;
    }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i]!;
    for (let j = i + 1; j < n; j++) sum -= a[i * n + j]! * x[j]!;
    const value = sum / a[i * n + i]!;
    if (!Number.isFinite(value)) return null;
    x[i] = value;
  }
  return x;
}

/** Adds conductance g between rows i and j of a row-major n×n matrix (-1 = reference, skipped). */
export function stampConductance(a: Float64Array, n: number, i: number, j: number, g: number): void {
  if (i >= 0) a[i * n + i] = a[i * n + i]! + g;
  if (j >= 0) a[j * n + j] = a[j * n + j]! + g;
  if (i >= 0 && j >= 0) {
    a[i * n + j] = a[i * n + j]! - g;
    a[j * n + i] = a[j * n + i]! - g;
  }
}

/** Disjoint-set over 0..n-1 (path halving, no ranks: the sets here are tiny). */
export function makeDsu(n: number) {
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (x: number): number => {
    while (parent[x] !== x) {
      const grand = parent[parent[x]!]!;
      parent[x] = grand;
      x = grand;
    }
    return x;
  };
  const union = (x: number, y: number) => {
    const rx = find(x);
    const ry = find(y);
    if (rx !== ry) parent[rx] = ry;
  };
  return { find, union };
}
