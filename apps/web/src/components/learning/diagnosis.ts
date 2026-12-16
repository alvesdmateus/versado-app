import type { Verdict } from "./interactives";

export type AdaptiveFeedback = { onCommonMisconception: string; onSignError?: string; byKind?: Record<string, string> };

/**
 * The most specific diagnostic copy for a miss: the direction the answer needed (`signUp` /
 * `signDown`, so the words always match the learner's own line or curve), then the named kind,
 * then the neutral sign hint, then the generic misconception.
 */
export function diagnosis(fb: AdaptiveFeedback, verdict: Pick<Verdict, "kind" | "needed">): string {
  const { kind, needed } = verdict;
  const directed = kind === "sign" && needed ? fb.byKind?.[needed === "up" ? "signUp" : "signDown"] : undefined;
  if (directed) return directed;
  if (kind && fb.byKind?.[kind]) return fb.byKind[kind]!;
  if (kind === "sign" && fb.onSignError) return fb.onSignError;
  return fb.onCommonMisconception;
}

/** Every diagnosis a miss can show, for reserving the prompt's height. */
export function allDiagnoses(fb: AdaptiveFeedback): string[] {
  return [fb.onCommonMisconception, ...(fb.onSignError ? [fb.onSignError] : []), ...Object.values(fb.byKind ?? {})];
}
