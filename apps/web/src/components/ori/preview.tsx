import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { setCuesEnabled } from "@/components/learning/feedback";
import { Ori } from "@/components/onboarding/Ori";
import { MOODS, type Mood } from "./machine";
import { hush, SOUND_OF, speak } from "./voice";
import "@/index.css";
import "./preview.css";

/*
 * Every pose of Ori with its motion and sound, in both themes, at the size of a header and larger.
 * Opened by ori-preview.html on the dev server only. In English: learners never see it.
 */
const WHEN: Record<Mood, string> = {
  wave: "The welcome of the guide. Not one of the eleven.",
  idle: "Full companion, nothing going on.",
  curious: "The opening ended and the board is the learner's.",
  listening: "Not used yet: no screen listens to the learner.",
  thinking: "The learner watches the opening or predicts. He is still.",
  pointing: "Asked for help: he points at his words.",
  encouragement: "A miss. Silent in the app: the verdict has its own sound.",
  discovery: "A correct answer, and the right peg in the guide. Silent: the board has its own sound.",
  celebration: "A finished lesson, and the end of the guide. Silent there.",
  travel: "Each jump in the guide.",
  rest: "Hints only, until he is asked.",
  folding: "The learner sent his answer away.",
};

function Preview() {
  const [sound, setSound] = useState(true);
  const [motion, setMotion] = useState(true);
  /** How often each pose was played: a new number draws it again from the start. */
  const [plays, setPlays] = useState<Partial<Record<Mood, number>>>({});
  const run = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    setCuesEnabled(sound);
    if (!sound) hush();
  }, [sound]);

  const play = (mood: Mood) => {
    setPlays((before) => ({ ...before, [mood]: (before[mood] ?? 0) + 1 }));
    speak(mood);
  };
  const playAll = () => {
    run.current.forEach(clearTimeout);
    run.current = MOODS.map((mood, i) => setTimeout(() => play(mood), i * 120));
  };

  return (
    <main className="preview" data-still={!motion || undefined}>
      <div className="preview-bar">
        <label><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />Sound</label>
        <label><input type="checkbox" checked={motion} onChange={(e) => setMotion(e.target.checked)} />Motion</label>
        <button type="button" onClick={playAll}>Play all, fast</button>
      </div>
      {MOODS.map((mood) => (
        <button key={mood} type="button" className="preview-pose" onClick={() => play(mood)}>
          <strong>{mood[0]!.toUpperCase() + mood.slice(1)}</strong>
          <small>{WHEN[mood]} Sound: {SOUND_OF[mood] ?? "none"}.</small>
          <span className="preview-themes" key={plays[mood]}>
            {["", "dark"].map((theme) => (
              <span key={theme} className={theme}>
                <span className="preview-large"><Ori mood={mood} /></span>
                <span className="preview-header"><Ori mood={mood} /></span>
              </span>
            ))}
          </span>
        </button>
      ))}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<Preview />);
