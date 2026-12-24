import { OriPerch } from "@/components/ori";

/** The welcome: Ori lands between two shapes on a band. */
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
      <OriPerch pose="wave" className="ori-arrive" />
    </div>
  );
}
