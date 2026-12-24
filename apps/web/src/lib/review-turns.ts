/**
 * Which of a lesson's review questions comes next, kept on this device: module id → the question last asked
 * and the check (its due date) it was asked for. A lost or missing note only costs variety, never an answer.
 */
interface Asked {
  dueAt: string;
  turn: number;
}

const key = (userId: string) => `versado:review-turns:${userId}`;

function read(userId: string): Record<string, Asked> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key(userId)) ?? "{}");
    return stored && typeof stored === "object" ? (stored as Record<string, Asked>) : {};
  } catch {
    return {}; // Storage blocked or damaged.
  }
}

/** Remember that question `turn` was asked for the check due at `dueAt`. */
export function noteReviewTurn(userId: string, moduleId: string, dueAt: string, turn: number) {
  try {
    localStorage.setItem(key(userId), JSON.stringify({ ...read(userId), [moduleId]: { dueAt, turn } }));
  } catch {
    // Storage full or blocked: `repetitions` still varies the question.
  }
}

/**
 * The question for the check due at `dueAt`, out of `count`. A reload of the same check asks the same one; the
 * next check asks the one after it. Without a note (another device) the reviews done so far choose.
 */
export function reviewTurn(userId: string, moduleId: string, dueAt: string, count: number, repetitions: number): number {
  const last = read(userId)[moduleId];
  const known = Number.isInteger(last?.turn) && last!.turn >= 0;
  const turn = (known ? last!.turn + (last!.dueAt === dueAt ? 0 : 1) : Math.max(0, repetitions - 1)) % count;
  noteReviewTurn(userId, moduleId, dueAt, turn);
  return turn;
}
