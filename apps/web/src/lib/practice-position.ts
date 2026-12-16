/**
 * Where a learner is in a lesson's practice, kept on this device so leaving the app mid-practice costs
 * nothing. The server knows the lesson is at its last stage; this only adds which item comes next.
 * One small map per account: module id → number of items already done.
 */
const key = (userId: string) => `versado:practice:${userId}`;

function read(userId: string): Record<string, unknown> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key(userId)) ?? "{}");
    return stored && typeof stored === "object" ? (stored as Record<string, unknown>) : {};
  } catch {
    return {}; // Storage blocked or damaged: practice starts from its first item.
  }
}

/** Items done so far, or null when practice has not been started. Never more than the lesson has. */
export function practiceDone(userId: string, moduleId: string, total: number): number | null {
  const done = read(userId)[moduleId];
  return total > 0 && typeof done === "number" && Number.isInteger(done) && done >= 0 ? Math.min(done, total) : null;
}

/** Remember the items done, or forget the lesson with null (finished, or sent back to the gate). */
export function savePracticeDone(userId: string, moduleId: string, done: number | null) {
  const { [moduleId]: _old, ...rest } = read(userId);
  const next = done === null ? rest : { ...rest, [moduleId]: done };
  try {
    if (Object.keys(next).length > 0) localStorage.setItem(key(userId), JSON.stringify(next));
    else localStorage.removeItem(key(userId));
  } catch {
    // Storage full or blocked: the lesson still works, it just cannot resume mid-practice.
  }
}
