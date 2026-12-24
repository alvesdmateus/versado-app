/**
 * What Ori is doing, as one pure state machine. Screens say where he stands and what the learner is
 * doing (`Perch`); the machine decides what he may show. One gesture at a time and nothing waits behind
 * it, so leaving a screen, or starting to think, leaves nothing to play later.
 */

export const COMPANION_MODES = ["full", "hints", "hidden"] as const;
/** Full companion: he reacts. Hints only: he waits to be asked. Hidden: he is not drawn. */
export type CompanionMode = (typeof COMPANION_MODES)[number];

/** The poses he can take: the greeting of the guide, then the eleven of his daily work. */
export const MOODS = [
  "wave", "idle", "curious", "listening", "thinking", "pointing", "encouragement", "discovery", "celebration", "travel", "rest", "folding",
] as const;
export type Mood = (typeof MOODS)[number];

/** How the learner's last answer went, or a finished lesson. */
export type Outcome = "correct" | "miss" | "done";

/** One place where Ori may stand, and what is going on around it. */
export interface Perch {
  /** Where he is drawn; also what tells two perches apart. */
  slot: Element;
  /** The learner is watching the opening, choosing or predicting: Ori is still and cannot be asked. */
  thinking?: boolean;
  outcome?: Outcome | null;
  /** What he says when asked. */
  answer?: string;
  /** The first-run guide, where he is the piece on the board: the screen itself picks his pose. */
  pose?: Mood;
}

export interface Gesture {
  id: number;
  /** A verdict already has the lesson's sound, so his gesture for it is silent (OriCompanion). */
  kind: "verdict" | "look" | "answer" | "fold";
  mood: Mood;
}

export interface OriState {
  /** Null until the learner's preference is known: he is not drawn before that. */
  mode: CompanionMode | null;
  perch: Perch | null;
  gesture: Gesture | null;
  lastId: number;
}

export type OriEvent =
  | { type: "mode"; mode: CompanionMode | null }
  | { type: "arrive"; perch: Perch }
  | { type: "update"; perch: Perch }
  | { type: "leave"; slot: Element }
  /** The learner pressed Ori: he answers, or stops answering and folds his wing away. */
  | { type: "ask" }
  /** A gesture ran its time. */
  | { type: "settle"; id: number };

export const initialOri: OriState = { mode: null, perch: null, gesture: null, lastId: 0 };

const VERDICT: Record<Outcome, Mood> = { correct: "discovery", miss: "encouragement", done: "celebration" };

const start = (state: OriState, kind: Gesture["kind"], mood: Mood): OriState => {
  const id = state.lastId + 1;
  return { ...state, gesture: { id, kind, mood }, lastId: id };
};

export function oriReducer(state: OriState, event: OriEvent): OriState {
  switch (event.type) {
    case "mode":
      return event.mode === state.mode ? state : { ...state, mode: event.mode, gesture: null };
    case "arrive":
      // An outcome already on screen is old news: a remount never replays it.
      return { ...state, perch: event.perch, gesture: null };
    case "update": {
      const { perch: before } = state;
      if (before?.slot !== event.perch.slot) return state;
      const next = { ...state, perch: event.perch };
      const { thinking, outcome } = event.perch;
      if (thinking) return { ...next, gesture: null };
      if (state.mode !== "full" || state.gesture?.kind === "answer") return next;
      if (outcome) return outcome === before.outcome ? next : start(next, "verdict", VERDICT[outcome]);
      // The opening is over and the board is the learner's to move.
      return before.thinking ? start(next, "look", "curious") : next;
    }
    case "leave":
      // The next screen may have arrived first: only the perch he stands on can send him away.
      return state.perch?.slot === event.slot ? { ...state, perch: null, gesture: null } : state;
    case "ask":
      if (!canAsk(state)) return state;
      return state.gesture?.kind === "answer" ? start(state, "fold", "folding") : start(state, "answer", "pointing");
    case "settle":
      return state.gesture?.id === event.id ? { ...state, gesture: null } : state;
  }
}

export const isVisible = (state: OriState) => state.perch !== null && state.mode !== null && state.mode !== "hidden";

export const canAsk = (state: OriState) => isVisible(state) && !!state.perch!.answer && !state.perch!.thinking;

export function moodOf({ mode, perch, gesture }: OriState): Mood {
  if (perch?.pose) return perch.pose;
  if (gesture) return gesture.mood;
  if (mode !== "full") return "rest";
  return perch?.thinking ? "thinking" : "idle";
}
