import type { LearningModule } from "./types";

type Check = { module: Pick<LearningModule, "chapterId" | "interactive"> };

/** Boards that ask for the same kind of thinking under different names. Any other board is its own family. */
const FAMILIES: Record<string, readonly string[]> = {
  area: ["area-product", "binomial-square", "complete-square", "algebra-tiles", "difference-of-squares"],
  line: ["slope-intercept", "line-intersection", "line-pair", "line-region"],
  vector: ["plane-point", "vector-move", "vector-path"],
  matrix: ["matrix-transform", "matrix-turn", "matrix-order", "matrix-area", "matrix-inverse", "matrix-system", "matrix-eigenvector"],
  circle: ["circle-trig", "circle-wave"],
  growth: ["growth-race", "exponent-ribbon", "compound-growth", "doubling-machine", "log-ruler"],
  calculus: ["calculus-slope", "calculus-area"],
  code: ["name-box", "value-kinds"],
  learning: ["rule-fit", "downhill"],
  network: ["neuron", "neuron-border", "digit-layers"],
  training: ["blame-chain", "twin-valleys"],
  language: ["token-cutter", "word-arrows", "attention"],
};
const familyOf = new Map(Object.entries(FAMILIES).flatMap(([family, boards]) => boards.map((board) => [board, family] as const)));
export const boardFamily = (interactive: string): string => familyOf.get(interactive) ?? interactive;

/**
 * Order due checks so neighbours ask for different models (interleaved practice): never two in a row
 * from the same chapter while another chapter can stand between them, and, within that, another family of
 * boards when there is one, then another board. Otherwise the incoming order (longest overdue first) is kept, so a session
 * cut short still covered the oldest checks.
 */
export function interleaveChecks<T extends Check>(checks: readonly T[]): T[] {
  const rest = [...checks];
  const out: T[] = [];
  while (rest.length > 0) {
    const last = out.at(-1)?.module;
    const byChapter = eligible(rest, (c) => c.module.chapterId, last?.chapterId);
    const byFamily = eligible(byChapter, (c) => boardFamily(c.module.interactive), last && boardFamily(last.interactive));
    const next = eligible(byFamily, (c) => c.module.interactive, last?.interactive)[0]!;
    out.push(next);
    rest.splice(rest.indexOf(next), 1);
  }
  return out;
}

/** The items that may come next without repeating `last`, or all of them when nothing else is left. */
function eligible<T>(items: T[], keyOf: (item: T) => string, last: string | undefined): T[] {
  const different = items.filter((item) => keyOf(item) !== last);
  if (different.length === 0) return items;
  const counts = new Map<string, number>();
  for (const item of different) counts.set(keyOf(item), (counts.get(keyOf(item)) ?? 0) + 1);
  // A group holding more than half of what is left must go now, or its tail ends up back to back.
  const crowded = [...counts].find(([, count]) => count * 2 > items.length)?.[0];
  return crowded === undefined ? different : different.filter((item) => keyOf(item) === crowded);
}
