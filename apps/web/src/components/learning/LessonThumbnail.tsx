import { bandColor, GROUND, INK, MUTE, PEG } from "./bands";
import { GRID_STEPS, hasThumbnail, THUMBNAILS, type GridPoint, type ThumbnailSpec } from "./thumbnails";

const SIZE = 64;
const STEP = 8;
const INSET = (SIZE - GRID_STEPS * STEP) / 2;

const at = ([x, y]: GridPoint) => `${INSET + x * STEP} ${INSET + y * STEP}`;
const path = (points: readonly GridPoint[]) => `M${points.map(at).join("L")}`;

/**
 * A lesson's board as one still picture on a peg grid. Always beside the lesson's title, so it is hidden from
 * assistive tech, and it never shows progress: a finished lesson keeps the same picture. A lesson without a
 * drawing gets four bare pegs, never its interactive. Its card is a `@container` and drops the picture below
 * 13rem, so large text keeps the room for the title.
 */
export function LessonThumbnail({ moduleId, className }: { moduleId: string; className?: string }) {
  const spec: ThumbnailSpec | undefined = hasThumbnail(moduleId) ? THUMBNAILS[moduleId] : undefined;
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className={className} aria-hidden data-thumbnail={spec ? moduleId : "none"}>
      <rect width={SIZE} height={SIZE} rx={6} fill={GROUND} />
      {spec ? (
        <Drawing spec={spec} />
      ) : (
        [2, 4].flatMap((x) => [2, 4].map((y) => <circle key={`${x}${y}`} cx={INSET + x * STEP} cy={INSET + y * STEP} r={2.5} fill={PEG} />))
      )}
    </svg>
  );
}

function Drawing({ spec: { fills = [], guides = [], curves = [], bands = [], pegs = [] } }: { spec: ThumbnailSpec }) {
  return (
    <g fill="none" strokeWidth={2.5} strokeLinejoin="round">
      {fills.map((f, i) => (
        <path key={i} d={`${path(f.points)}Z`} fill={bandColor(f.color)} fillOpacity={0.17} />
      ))}
      {guides.map((g, i) => (
        <path key={i} d={path(g.points)} stroke={MUTE} strokeWidth={1.5} strokeDasharray={g.dashed ? "3 3" : undefined} />
      ))}
      {curves.map((c, i) => (
        <path
          key={i}
          d={`M${at(c.from)}Q${at(c.bend)} ${at(c.to)}`}
          stroke={c.color ? bandColor(c.color) : MUTE}
          strokeWidth={c.color ? 2.5 : 1.5}
          strokeDasharray={c.color ? undefined : "3 3"}
        />
      ))}
      {bands.map((b, i) => (
        <path key={i} d={path(b.points)} stroke={bandColor(b.color)} strokeDasharray={b.dashed ? "4 4" : undefined} />
      ))}
      {pegs.map(([x, y]) => (
        <circle key={`${x},${y}`} cx={INSET + x * STEP} cy={INSET + y * STEP} r={2.5} fill={INK} stroke={GROUND} strokeWidth={1} />
      ))}
    </g>
  );
}
