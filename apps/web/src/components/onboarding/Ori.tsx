type Mood = "wave" | "ready" | "think" | "hint" | "cheer";

function Feet() {
  return (
    <g fill="none" stroke="var(--color-gb-mute)" strokeWidth="4.5" strokeLinecap="round">
      <path d="M118 230l12 38m-13 6q12-9 27 0m-14-5 4 5" />
      <path d="M150 220l19 48m-10 6q11-10 29 0m-19-6 7 6" />
    </g>
  );
}

/** The wing rotates about the shoulder, independently of the head and tail. */
function Perched({ mood }: { mood: "wave" | "ready" }) {
  const hello = mood === "wave";
  return (
    <>
      <Feet />
      {hello && (
        <g className="ori-wave">
          <path fill="#205ab1" d="M173 135L290 38l-30 93-65 58Z" />
          <path fill="#579eeb" d="M173 135L290 38l-66 88Z" />
          <path fill="#3375d2" d="M290 38l-30 93-36-5Z" />
          <path fill="#113e89" d="M173 135l51-9-29 63Z" />
        </g>
      )}
      {/* Split tail, breast, then the near folded wing. */}
      <path fill="#0f326c" d="M112 164L11 239l62-23-34 61 103-75Z" />
      <path fill="#275eb0" d="M11 239l89-56-27 33Z" />
      <path fill="#367bd0" d="M39 277l60-80 43 5Z" />
      <path fill="#16498c" d="M113 78l81 24 23 37-32 77-66 32-35-54Z" />
      <path fill="#fff1d9" d="M138 83l56 19 23 37-32 77-66 32 29-55 17-63Z" />
      <path fill="#efd5ad" d="M217 139l-32 77-66 32 62-50Z" />
      <path fill="#f9e1bd" d="M138 83l56 19-29 28Z" />
      <path fill="#235db0" d="M76 140l42-31 47 21-17 63-29 55-49-31Z" />
      <path fill="#397bd1" d="M76 140l42-31 47 21-55 24Z" />
      <path fill="#2b6bc0" d="M76 140l34 14-40 63Z" />
      <path fill="#134485" d="M70 217l40-63 38 39-29 55Z" />
      <path fill="#589bea" d="M110 154l55-24-17 63-78 24Z" />
      <path fill="#3276cf" d="M110 154l38 39-78 24Z" />
      <g transform={hello ? undefined : "rotate(17 155 98)"}>
        <path fill="#0c306d" d="M92 82l38-28 38-10-40 45Z" />
        <path fill="#164790" d="M109 73Q133 28 177 36q25 4 29 24l-13 51-55 15-28-23Z" />
        <path fill="#3478cd" d="M109 73Q133 28 177 36l-15 15Z" />
        <path fill="#205cba" d="M177 36q25 4 29 24l-44-9Z" />
        <path fill="#123971" d="M109 73l53-22-24 75-28-23Z" />
        <path fill="#fff1d9" d="M138 83q2-19 24-26l26-7 17 16-10 43-30 21Z" />
        <g className="ori-eye">
          <path fill="#231e1d" d="M140 85c-5-18 9-31 19-22q5 5 7 13Z" />
        </g>
        <path fill="#141c2b" d="M188 60q0-13 9-12l6 7Z" />
        <path fill="#813013" d="M194 62l22-9-17 18 9 11-15-5Z" />
        <path fill="#ffae19" d="M194 62l25-10-21 18Z" />
        <path fill="#e66b09" d="M219 52l-15 16-6 2Z" />
        {hello && <path fill="#f79410" d="M193 72l15 10-16-5Z" />}
      </g>
    </>
  );
}

function Studying({ hint }: { hint: boolean }) {
  return (
    <>
      <Feet />
      <path fill="#15488d" d="M125 180L21 58l77 54-37-77 101 132Z" />
      <path fill="#3983d3" d="M21 58l77 54 27 68Z" />
      <path fill="#0d3165" d="M61 35l101 132-64-55Z" />
      <path fill="#1b55a6" d="M57 163l46-42 78 12 47 69-77 44-50-15Z" />
      <path fill="#fff1d9" d="M120 186l70-47 38 63-77 44-50-15Z" />
      <path fill="#efcea4" d="M120 186l31 60-50-15Z" />
      <path fill="#2466b9" d="M57 163l46-42 81 14-34 68-49 28Z" />
      <path fill="#559ce7" d="M57 163l46-42 36 41Z" />
      <path fill="#387bd1" d="M57 163l82-1-38 69Z" />
      <path fill="#154990" d="M139 162l45-27-34 68-49 28Z" />
      <g transform={hint ? "rotate(-17 205 166)" : undefined}>
        <g className="ori-nod">
          <path fill="#133b78" d="M146 104l68 12-44 20Z" />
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
        </g>
      </g>
    </>
  );
}

function Flying() {
  return (
    <>
      <path fill="#163f81" d="M121 174L8 253l80-31-43 70 111-100Z" />
      <path fill="#317bd7" d="M45 292l74-100 37 0Z" />
      <path fill="#559cec" d="M8 253l113-79-33 48Z" />
      <g className="ori-far-wing">
        <path fill="#2d6fc8" d="M166 153L297 74l-63 92-68 37Z" />
        <path fill="#519bec" d="M166 153L297 74l-84 83Z" />
        <path fill="#113d84" d="M166 153l47 4-47 46Z" />
      </g>
      <path fill="#fff1d7" d="M78 207l76-100 66 6-26 64-57 31Z" />
      <path fill="#efcda3" d="M78 207l59-23 57-7-57 31Z" />
      <path fill="#174e9e" d="M127 88l37-22q39-18 57 11l-9 45-41 25-39-39Z" />
      <path fill="#3276cd" d="M127 88l37-22q39-18 57 11l-50-2Z" />
      <path fill="#fff1d7" d="M155 107q15-26 32-22l18-8 13 19-8 36-35 15Z" />
      <path d="M162 104q8-25 23-5m12-19q3-9 10-6" fill="none" stroke="#20202a" strokeWidth="6" strokeLinecap="round" />
      <path fill="#743020" d="M210 88l24-20-10 26 7 14-21-9Z" />
      <path fill="#ffaf16" d="M210 88l29-23-21 28Z" />
      <path fill="#ed8708" d="M210 97l21 11-20-3Z" />
      <g className="ori-near-wing">
        <path fill="#1c55a7" d="M155 140L7 11l33 131 59 54 64-21Z" />
        <path fill="#438bdf" d="M7 11l90 114-57 17Z" />
        <path fill="#2a69c2" d="M7 11l148 129-58-15Z" />
        <path fill="#134289" d="M40 142l57-17 66 50Z" />
        <path fill="#3172cb" d="M40 142l123 33-64 21Z" />
        <path fill="#61a8f2" d="M97 125l58 15 8 35Z" />
      </g>
      <path d="M242 49l5-23 8 2Zm9 7 19-20 6 7Z" fill="var(--color-band-blue)" />
    </>
  );
}

/** Versado's guide. Decorative: every state he shows is also on the board and in the text (DESIGN.md, Ori). */
export function Ori({ mood }: { mood: Mood }) {
  return (
    <svg className="ori" data-mood={mood} viewBox="0 0 300 300" aria-hidden>
      {mood === "cheer" ? <Flying /> : mood === "think" || mood === "hint"
        ? <Studying hint={mood === "hint"} /> : <Perched mood={mood} />}
    </svg>
  );
}

export function Greeting() {
  return (
    <div className="ori-greeting" aria-hidden>
      <svg viewBox="0 0 420 280" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <g strokeWidth="4">
          <path className="ori-draw" d="M42 112L70 56L98 112Z" stroke="var(--color-band-emerald)" fill="var(--color-band-emerald)" fillOpacity=".1" />
          <path className="ori-draw" d="M322 84L378 56L406 112L350 140Z" stroke="var(--color-band-blue)" fill="var(--color-band-blue)" fillOpacity=".1"/>
          <path className="ori-draw" d="M14 196L98 224H322L406 196" stroke="var(--color-band-blue)" strokeWidth="6" />
          <path d="M288 39l6-14m4 22 14-8M108 148l-12-6m9 17-15 3" stroke="var(--color-band-amber)" strokeWidth="5"/>
        </g>
        {[[42,112],[70,56],[98,112],[322,84],[378,56],[406,112],[350,140],[14,196],[98,224],[322,224],[406,196]].map(([x,y]) =>
          <circle key={x + "-" + y} cx={x} cy={y} r="5.5" fill="var(--color-gb-ink)" stroke="var(--color-gb-ground)" strokeWidth="2" />)}
      </svg>
      <div className="ori-arrive"><Ori mood="wave" /></div>
    </div>
  );
}
