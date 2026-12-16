import { cn } from "../lib/cn";

export interface CircularProgressProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export function CircularProgress({ value, size = 40, strokeWidth = 3, className }: CircularProgressProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;
  const percent = Math.round(value);

  return (
    <div
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`${percent}%`}
      className={cn("relative inline-flex items-center justify-center rounded-full bg-gb-panel", className)}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          className="text-gb-seam"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          className="text-gb-ink"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap={percent > 0 ? "round" : "butt"}
        />
      </svg>
      {/* Small rings drop the sign: the number has to stay at 11px to be read at all */}
      <span className="absolute font-bold tabular-nums text-gb-ink" style={{ fontSize: Math.max(11, size * 0.26) }}>
        {size < 44 ? percent : `${percent}%`}
      </span>
    </div>
  );
}
