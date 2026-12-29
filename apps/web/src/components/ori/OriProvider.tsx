import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type Dispatch, type ReactNode } from "react";
import { cn } from "@versado/ui";
import { useAuth } from "@/hooks/useAuth";
import { cuesHeld, setCuesEnabled, soundChoices } from "@/components/learning/feedback";
import { profileApi } from "@/lib/profile-api";
import { readMode, rememberMode } from "./companion-mode";
import { loadOri, oriDrawing } from "./drawing";
import { initialOri, isVisible, oriReducer, type CompanionMode, type Mood, type OriEvent, type Perch } from "./machine";

/** Long enough to read as an answer to what the learner did, short enough to be gone by the next move. */
const GESTURE_MS = { verdict: 1600, look: 1600, answer: 8000, fold: 700 };

interface Ori {
  send: Dispatch<OriEvent>;
  /** The learner's choice, null until it is known. */
  mode: CompanionMode | null;
  /** Applies a choice made in Profile, which saves it. */
  setMode: (mode: CompanionMode) => void;
  /** For the guide: makes the sound of a pose the learner just caused. False when he is not there to make it. */
  speak: (mood: Mood) => boolean;
}

const OriContext = createContext<Ori | null>(null);

/** Null outside the provider: a screen drawn on its own simply has no Ori. */
export const useOri = () => useContext(OriContext);

/** Holds the one Ori of the app and draws him on the perch of the screen that is open. */
export function OriProvider({ children }: { children: ReactNode }) {
  const userId = useAuth().user?.id;
  const [state, send] = useReducer(oriReducer, initialOri);
  /** Counts choices made here: a slower answer about the old one must not undo them. */
  const choices = useRef(0);

  useEffect(() => {
    if (!userId) return send({ type: "mode", mode: null });
    let alive = true;
    const before = choices.current;
    const heard = soundChoices();
    const known = readMode(userId);
    send({ type: "mode", mode: known });
    const settle = (mode: CompanionMode) => alive && choices.current === before && send({ type: "mode", mode });
    profileApi.getPreferences().then(
      ({ oriCompanion = "full", soundFeedback = true }) => {
        // A lesson reads this too, and has a switch of its own: whatever it set since then stands.
        if (alive && !cuesHeld() && soundChoices() === heard) setCuesEnabled(soundFeedback);
        if (alive && choices.current === before) rememberMode(userId, oriCompanion);
        settle(oriCompanion);
      },
      () => settle(known ?? "full")
    );
    return () => {
      alive = false;
    };
  }, [userId]);

  const OriCompanion = oriDrawing()?.OriCompanion;
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const slot = isVisible(state) ? state.perch!.slot : null;
  useEffect(() => {
    if (!slot || OriCompanion) return;
    let alive = true;
    void loadOri().then(() => alive && redraw());
    return () => {
      alive = false;
    };
  }, [slot, OriCompanion]);

  const visible = useRef(false);
  visible.current = slot !== null;
  const speak = useCallback((mood: Mood) => {
    const file = visible.current && oriDrawing();
    if (file) file.speak(mood);
    return !!file;
  }, []);

  const { gesture, mode } = state;
  useEffect(() => {
    if (!gesture) return;
    const timer = setTimeout(() => send({ type: "settle", id: gesture.id }), GESTURE_MS[gesture.kind]);
    return () => clearTimeout(timer);
  }, [gesture]);

  const setMode = useCallback(
    (next: CompanionMode) => {
      choices.current++;
      if (userId) rememberMode(userId, next);
      send({ type: "mode", mode: next });
    },
    [userId]
  );
  // Screens hear about the choice only, never about a gesture: a reaction does not draw the lesson again.
  const value = useMemo(() => ({ send, mode, setMode, speak }), [mode, setMode, speak]);

  return (
    <OriContext.Provider value={value}>
      {children}
      {OriCompanion && <OriCompanion state={state} onAsk={() => send({ type: "ask" })} />}
    </OriContext.Provider>
  );
}

/**
 * A place for Ori on a screen: 44px in the header, clear of the board and every control. It keeps its room
 * while the preference and the drawing load and gives it up when he is hidden. What he says when asked is laid over the
 * header (its size is in px, as his is: enlarged text needs the room), so the header is `relative` and `--ori-from` / `--ori-to` leave its buttons free.
 */
export function OriPerch({ className, ...about }: Omit<Perch, "slot"> & { className?: string }) {
  const ori = useOri();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const send = ori?.send;
  const { thinking, outcome, answer, pose } = about;
  const latest = useRef(about);
  latest.current = about;

  useLayoutEffect(() => {
    if (!slot || !send) return;
    send({ type: "arrive", perch: { slot, ...latest.current } });
    return () => send({ type: "leave", slot });
  }, [slot, send]);

  useLayoutEffect(() => {
    if (slot && send) send({ type: "update", perch: { slot, thinking, outcome, answer, pose } });
  }, [slot, send, thinking, outcome, answer, pose]);

  if (!ori || ori.mode === "hidden") return null;
  return <div ref={setSlot} className={cn(!pose && "size-[44px] shrink-0", className)} />;
}
