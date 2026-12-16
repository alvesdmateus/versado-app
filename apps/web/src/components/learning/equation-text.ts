const NBSP = "\u00a0";

/** Keeps "c = 3" on one line: an equation that breaks at its sign reads as two loose symbols. */
export function keepEquations(text: string): string {
  return text.replace(/(?<=\S) = (?=\S)/g, `${NBSP}=${NBSP}`);
}
