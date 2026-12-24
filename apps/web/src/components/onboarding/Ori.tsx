import type { ReactNode } from "react";
import type { Mood } from "@/components/ori/machine";
import "./ori.css";

/*
 * One bird, cut from the same sheets in every pose: head, breast, folded wing, open wing and forked tail.
 * Each pose must be told from the others by its outline alone, at the 44px of a header and in both themes.
 * `--ori-deep` is the darkest fold; it is lighter on the dark ground, where navy would vanish (ori.css).
 */
const DEEP = "var(--ori-deep)";

function Feet() {
  return (
    <g fill="none" stroke="var(--color-gb-mute)" strokeWidth="6" strokeLinecap="round">
      <path d="M118 230l12 38m-13 6q12-9 27 0m-14-5 4 5" />
      <path d="M150 220l19 48m-10 6q11-10 29 0m-19-6 7 6" />
    </g>
  );
}

const Tail = () => (
  <>
    <path fill={DEEP} d="M112 164L11 239l62-23-34 61 103-75Z" />
    <path fill="#275eb0" d="M11 239l89-56-27 33Z" />
    <path fill="#367bd0" d="M39 277l60-80 43 5Z" />
  </>
);

const Breast = () => (
  <>
    <path fill="#16498c" d="M113 78l81 24 23 37-32 77-66 32-35-54Z" />
    <path fill="#fff1d9" d="M138 83l56 19 23 37-32 77-66 32 29-55 17-63Z" />
    <path fill="#efd5ad" d="M194 102l23 37-32 77-66 32 62-50 24-58Z" />
    <path fill="#f9e1bd" d="M138 83l56 19-29 28Z" />
  </>
);

const FoldedWing = () => (
  <>
    <path fill="#235db0" d="M76 140l42-31 47 21-17 63-29 55-49-31Z" />
    <path fill="#397bd1" d="M76 140l42-31 47 21-55 24Z" />
    <path fill="#2b6bc0" d="M76 140l34 14-40 63Z" />
    <path fill="#134485" d="M70 217l40-63 38 39-29 55Z" />
    <path fill="#589bea" d="M110 154l55-24-17 63-78 24Z" />
    <path fill="#3276cf" d="M110 154l38 39-78 24Z" />
  </>
);

/** An open wing, from the shoulder at (173, 135) up and to the right. `turn` swings it about the shoulder. */
function OpenWing({ turn = 0, className }: { turn?: number; className?: string }) {
  return (
    <g transform={`rotate(${turn} 173 135)`}>
      <g className={className}>
        <path fill="#205ab1" d="M173 135L290 38l-30 93-65 58Z" />
        <path fill="#579eeb" d="M173 135L290 38l-66 88Z" />
        <path fill="#3375d2" d="M290 38l-30 93-36-5Z" />
        <path fill="#113e89" d="M173 135l51-9-29 63Z" />
      </g>
    </g>
  );
}

/** `tilt` turns the head about the neck; upright and looking ahead at 17 degrees. */
function Head({ tilt = 17, eye = "open", singing = false }: { tilt?: number; eye?: "open" | "wide" | "shut"; singing?: boolean }) {
  return (
    <g transform={`rotate(${tilt} 155 98)`}>
      <g className="ori-head">
        <path fill={DEEP} d="M92 82l38-28 38-10-40 45Z" />
        <path fill="#164790" d="M109 73Q133 28 177 36q25 4 29 24l-13 51-55 15-28-23Z" />
        <path fill="#3478cd" d="M109 73Q133 28 177 36l-15 15Z" />
        <path fill="#205cba" d="M177 36q25 4 29 24l-44-9Z" />
        <path fill={DEEP} d="M109 73l53-22-24 75-28-23Z" />
        <path fill="#fff1d9" d="M138 83q2-19 24-26l26-7 17 16-10 43-30 21Z" />
        {eye === "shut" ? (
          <path d="M143 80q12 12 23-3" fill="none" stroke="#231e1d" strokeWidth="6" strokeLinecap="round" />
        ) : (
          <g className="ori-eye">
            {eye === "wide" ? <ellipse cx="156" cy="75" rx="13" ry="16" fill="#231e1d" /> : <path fill="#231e1d" d="M140 85c-5-18 9-31 19-22q5 5 7 13Z" />}
            {eye === "wide" && <circle cx="160" cy="69" r="4.5" fill="#fff" />}
          </g>
        )}
        {eye !== "shut" && <path fill="#141c2b" d="M188 60q0-13 9-12l6 7Z" />}
        <path fill="#813013" d="M194 62l22-9-17 18 9 11-15-5Z" />
        <path fill="#ffae19" d="M194 62l25-10-21 18Z" />
        <path fill="#e66b09" d="M219 52l-15 16-6 2Z" />
        {singing && <path fill="#f79410" d="M193 72l15 10-16-5Z" />}
      </g>
    </g>
  );
}

const Idle = () => (
  <>
    <Feet />
    <Tail />
    <Breast />
    <FoldedWing />
    <Head />
  </>
);

/** The greeting of the guide. */
const Wave = () => (
  <>
    <Feet />
    <OpenWing className="ori-wave" />
    <Tail />
    <Breast />
    <FoldedWing />
    <Head tilt={0} singing />
  </>
);

/** Leans over his toes with his neck out: something is worth a look. */
const Curious = () => (
  <>
    <Feet />
    <g transform="rotate(24 140 225)">
      <Tail />
      <Breast />
      <FoldedWing />
      <g transform="translate(20 -20)">
        <path fill="#16498c" d="M108 92l54-4 14 40-66 8Z" />
        <path fill="#f9e1bd" d="M146 96l38 2-8 36-28-8Z" />
        <Head tilt={-34} eye="wide" />
      </g>
    </g>
  </>
);

/** A wing cupped behind his head, which leans into it. */
const Listening = () => (
  <>
    <Feet />
    <Tail />
    <g transform="translate(300 0) scale(-1 1)">
      <g transform="translate(18 0)">
        <OpenWing turn={-14} className="ori-cup" />
      </g>
    </g>
    <Breast />
    <g transform="translate(6 6)">
      <Head tilt={-16} eye="shut" />
    </g>
  </>
);

/** Bent over the board, tail up. Still: the learner is thinking too. */
function Thinking() {
  return (
    <>
      <Feet />
      <path fill="#15488d" d="M125 180L21 58l77 54-37-77 101 132Z" />
      <path fill="#3983d3" d="M21 58l77 54 27 68Z" />
      <path fill={DEEP} d="M61 35l101 132-64-55Z" />
      <path fill="#1b55a6" d="M57 163l46-42 78 12 47 69-77 44-50-15Z" />
      <path fill="#fff1d9" d="M120 186l70-47 38 63-77 44-50-15Z" />
      <path fill="#efcea4" d="M120 186l31 60-50-15Z" />
      <path fill="#2466b9" d="M57 163l46-42 81 14-34 68-49 28Z" />
      <path fill="#559ce7" d="M57 163l46-42 36 41Z" />
      <path fill="#387bd1" d="M57 163l82-1-38 69Z" />
      <path fill="#154990" d="M139 162l45-27-34 68-49 28Z" />
      <path fill={DEEP} d="M146 104l68 12-44 20Z" />
      <path fill="#225eb8" d="M152 124l54-25q49 1 67 49l-14 56-40 12-49-21Z" />
      <path fill="#367cda" d="M152 124l54-25 15 47Z" />
      <path fill="#114488" d="M152 124l69 22 13 57-64-8Z" />
      <path fill="#fff0d5" d="M177 145q41 2 57 42 12-24 32-28l-7 45-40 12-42-26Z" />
      <g className="ori-eye" fill="#251f1c">
        <path d="M185 171q6-14 21-2 14 11 11 32-35-4-32-30Z" />
        <path d="M244 201q-4-16 10-26 9-5 6 18Z" />
      </g>
      <path fill="#f9a715" d="M220 203l25-3-7 32Z" />
      <path fill="#c65b0b" d="M220 203l13 5 5 24Z" />
    </>
  );
}

/** Turned towards his words, which stand to his left in a header, with one wing straight out at them. */
const Pointing = () => (
  <g transform="translate(300 0) scale(-1 1)">
    <g transform="translate(-14 17) scale(.93)">
      <Feet />
      <Tail />
      <Breast />
      <FoldedWing />
      <OpenWing turn={34} className="ori-point" />
      <Head tilt={12} eye="wide" />
    </g>
  </g>
);

/** Both wings held open, head bowed to the learner: go on, once more. */
const Encouragement = () => (
  <g transform="translate(27 50) scale(.82)">
    <Feet />
    <g transform="translate(300 0) scale(-1 1)">
      <g transform="translate(16 10)">
        <OpenWing turn={24} className="ori-open" />
      </g>
    </g>
    <g transform="translate(6 10)">
      <OpenWing turn={28} className="ori-open" />
    </g>
    <Breast />
    <g className="ori-nod">
      <Head tilt={26} eye="wide" />
    </g>
  </g>
);

/** One wing straight up: that is it. */
const Discovery = () => (
  <g transform="translate(18 42) scale(.86)">
    <Feet />
    <g transform="translate(20 8)">
      <OpenWing turn={-24} className="ori-rise" />
    </g>
    <Tail />
    <Breast />
    <FoldedWing />
    <g transform="translate(-20 4)">
      <Head tilt={-14} eye="wide" singing />
    </g>
    <path className="ori-spark" d="M216-6l-9-22m34 18 4-24m18 34 18-16" fill="none" stroke="var(--color-band-blue)" strokeWidth="8" strokeLinecap="round" />
  </g>
);

const FlyingTail = () => (
  <>
    <path fill={DEEP} d="M121 174L8 253l80-31-43 70 111-100Z" />
    <path fill="#317bd7" d="M45 292l74-100 37 0Z" />
    <path fill="#559cec" d="M8 253l113-79-33 48Z" />
  </>
);

const FlyingBody = ({ children }: { children: ReactNode }) => (
  <>
    <path fill="#fff1d7" d="M78 207l76-100 66 6-26 64-57 31Z" />
    <path fill="#efcda3" d="M78 207l59-23 57-7-57 31Z" />
    <path fill="#174e9e" d="M127 88l37-22q39-18 57 11l-9 45-41 25-39-39Z" />
    <path fill="#3276cd" d="M127 88l37-22q39-18 57 11l-50-2Z" />
    <path fill="#fff1d7" d="M155 107q15-26 32-22l18-8 13 19-8 36-35 15Z" />
    {children}
    <path fill="#743020" d="M210 88l24-20-10 26 7 14-21-9Z" />
    <path fill="#ffaf16" d="M210 88l29-23-21 28Z" />
    <path fill="#ed8708" d="M210 97l21 11-20-3Z" />
  </>
);

const NearWing = () => (
  <g className="ori-near-wing">
    <path fill="#1c55a7" d="M155 140L7 11l33 131 59 54 64-21Z" />
    <path fill="#438bdf" d="M7 11l90 114-57 17Z" />
    <path fill="#2a69c2" d="M7 11l148 129-58-15Z" />
    <path fill="#134289" d="M40 142l57-17 66 50Z" />
    <path fill="#3172cb" d="M40 142l123 33-64 21Z" />
    <path fill="#61a8f2" d="M97 125l58 15 8 35Z" />
  </g>
);

const FarWing = () => (
  <g className="ori-far-wing">
    <path fill="#2d6fc8" d="M166 153L297 74l-63 92-68 37Z" />
    <path fill="#519bec" d="M166 153L297 74l-84 83Z" />
    <path fill="#113d84" d="M166 153l47 4-47 46Z" />
  </g>
);

/** Up in the air with both wings wide, eyes closed in joy. */
const Celebration = () => (
  <>
    <FlyingTail />
    <FarWing />
    <FlyingBody>
      <path d="M162 104q8-25 23-5m12-19q3-9 10-6" fill="none" stroke="#20202a" strokeWidth="6" strokeLinecap="round" />
    </FlyingBody>
    <NearWing />
    <path d="M242 49l5-23 8 2Zm9 7 19-20 6 7Z" fill="var(--color-band-blue)" />
  </>
);

/** Level with the band, tail straight behind and one wing on the downstroke. */
const Travel = () => (
  <g transform="translate(16 -8) rotate(32 150 150)">
    <FlyingTail />
    <FlyingBody>
      <path fill="#20202a" d="M168 108q0-22 14-20 10 3 8 18Z" />
    </FlyingBody>
    <g transform="rotate(-36 152 164)">
      <NearWing />
    </g>
  </g>
);

/** Down on the band, feet under him, beak on his breast and eyes closed. */
const Rest = () => (
  <>
    <path fill={DEEP} d="M104 208L4 232l64 6-44 30 110-14Z" />
    <path fill="#367bd0" d="M24 268l80-36 40 20Z" />
    <path fill="#16498c" d="M86 178l60-46 84 24 24 62-34 54H106l-34-38Z" />
    <path fill="#fff1d9" d="M176 150l54 6 24 62-34 54h-74Z" />
    <path fill="#efd5ad" d="M254 218l-34 54h-74l62-22Z" />
    <path fill="#235db0" d="M66 210l50-50 70 6 6 50-46 56h-40l-34-38Z" />
    <path fill="#397bd1" d="M66 210l50-50 70 6-58 32Z" />
    <path fill="#589bea" d="M128 198l58-32 6 50-46 20Z" />
    <path fill="#134485" d="M72 234l56-36 18 38v36h-40Z" />
    <g transform="translate(22 72)">
      <Head tilt={36} eye="shut" />
    </g>
  </>
);

/** Wrapped in his own wings along the creases, back to a packet of paper. */
const Folding = () => (
  <>
    <path fill={DEEP} d="M112 214L62 288l42-16 8 22 46-62Z" />
    <g transform="translate(-4 34)">
      <Head tilt={17} eye="shut" />
    </g>
    <path fill="#16498c" d="M150 108l88 78-88 92-88-92Z" />
    <path fill="#fff1d9" d="M150 146l34 34-34 40-34-40Z" />
    <g className="ori-flap-far">
      <path fill="#2b6bc0" d="M238 186l-88 92v-58Z" />
      <path fill="#579eeb" d="M238 186l-88 34 16-88Z" />
    </g>
    <g className="ori-flap-near">
      <path fill="#235db0" d="M62 186l88 92 22-62Z" />
      <path fill="#397bd1" d="M62 186l110 30-38-82Z" />
      <path fill="#589bea" d="M62 186l72-52 14 34Z" />
    </g>
  </>
);

const POSES: Record<Mood, () => ReactNode> = {
  wave: Wave,
  idle: Idle,
  curious: Curious,
  listening: Listening,
  thinking: Thinking,
  pointing: Pointing,
  encouragement: Encouragement,
  discovery: Discovery,
  celebration: Celebration,
  travel: Travel,
  rest: Rest,
  folding: Folding,
};

/** Versado's guide. Decorative: every state he shows is also on the board and in the text (DESIGN.md, Ori). */
export function Ori({ mood }: { mood: Mood }) {
  const Pose = POSES[mood];
  return (
    <svg className="ori" data-mood={mood} viewBox="0 0 300 300" aria-hidden>
      <Pose />
    </svg>
  );
}
