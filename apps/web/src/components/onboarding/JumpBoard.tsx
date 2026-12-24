import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { OriPerch } from "@/components/ori";
import { usePrefersReducedMotion } from "@/components/learning/controls";

export const START = 3;
export const LANDING = START + 2;
const pegs = [1, 2, 3, 4, 5, 6];
const x = (n: number) => 60 * n - 30;
/** One hop, as long as `ori-jump` in guide.css. */
const HOP_MS = 260;

/** The peg he is still flying from, or null once he has landed; always null when motion is off. */
function useFlight(peg: number, hops: number) {
  const still = usePrefersReducedMotion();
  const [landed, setLanded] = useState(peg);
  useEffect(() => {
    if (landed === peg) return;
    const timer = setTimeout(() => setLanded(peg), HOP_MS * hops);
    return () => clearTimeout(timer);
  }, [landed, peg, hops]);
  return still || landed === peg ? null : landed;
}

interface JumpBoardProps {
  stage: "explore" | "predict" | "reveal";
  position: number;
  guess: number | null;
  missed: boolean;
  onMove: (n: number) => void;
}

export function JumpBoard({ stage, position, guess, missed, onMove }: JumpBoardProps) {
  const { t } = useTranslation("onboarding", { keyPrefix: "guide" });
  const explore = stage === "explore";
  const revealed = stage === "reveal";
  const current = explore ? position : revealed ? LANDING : START;
  const from = useFlight(current, revealed ? LANDING - START : 1);
  const mood = stage === "predict" ? (missed ? "encouragement" : "thinking")
    : from !== null ? "travel"
    : revealed ? "celebration"
    : position === START ? "discovery" : "idle";

  return (
    <div className="ori-board" data-reveal={revealed || undefined}>
      <svg viewBox="0 0 360 218" fill="none" aria-hidden>
        <path d="M30 158H330" stroke="var(--color-gb-peg)" strokeWidth="3" />
        {pegs.map(n => {
          const color = n < START || explore ? "var(--color-band-blue)" : "var(--color-band-emerald)";
          return (
            <g key={n} style={{ "--arc-delay": n > START ? ".26s" : "0s" } as React.CSSProperties}>
              {n < current && (
                <path className="ori-draw" d={`M${x(n)} 158q30-58 60 0`}
                  stroke={color} strokeWidth="4" strokeLinecap="round" />
              )}
              <circle cx={x(n)} cy="158" r={n === current ? 9 : 5}
                fill={n === current ? "var(--color-gb-ink)" : n <= current ? color : "var(--color-gb-mute)"}
                stroke="var(--color-gb-ground)" strokeWidth="2" />
              {explore && n === START && current !== n && (
                <circle cx={x(n)} cy="158" r="11" stroke="var(--color-band-blue)" strokeWidth="3" />
              )}
            </g>
          );
        })}
        {missed && guess !== null && (
          <g stroke="var(--color-band-red)" strokeWidth="3" strokeLinecap="round">
            <path d={`M${x(guess)} 158H${x(LANDING)}`} className="gb-march" strokeDasharray="4 4" />
            <path d={`M${x(LANDING) + Math.sign(guess - LANDING) * 9} 150L${x(LANDING)} 158l${Math.sign(guess - LANDING) * 9} 8`} />
          </g>
        )}
      </svg>
      <div className="ori-rider" data-back={(from !== null && from > current) || undefined} style={{ left: `${x(current) / 3.6}%` }}>
        <OriPerch key={current} pose={mood} className="ori-jump" />
      </div>
      <div className="ori-numbers" role={stage === "predict" ? "group" : undefined}
        aria-label={stage === "predict" ? t("choosePeg") : undefined}>
        {pegs.map(n => stage === "predict"
          ? <button key={n} type="button" aria-pressed={guess === n}
              className={missed && guess === n ? "ori-missed" : ""}
              onClick={() => onMove(n)}>{n}</button>
          : <span key={n} data-active={n === current}>{n}</span>
        )}
      </div>
      {explore && <input type="range" min="1" max="6" step="1" value={position}
        aria-label={t("move")} aria-valuetext={t("position", { n: position })}
        onChange={event => onMove(event.currentTarget.valueAsNumber)} />}
    </div>
  );
}
