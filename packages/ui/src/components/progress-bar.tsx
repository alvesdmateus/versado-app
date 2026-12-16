import { cn } from "../lib/cn";

export interface ProgressBarProps {
  value: number;
  max?: number;
  /** Set it when no text beside the bar says the same; without it the bar is decorative. */
  label?: string;
  className?: string;
}

/** An ink band on a seam rail, 4px tall. */
export function ProgressBar({ value, max = 100, label, className }: ProgressBarProps) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const a11y = label
    ? { role: "progressbar", "aria-label": label, "aria-valuenow": value, "aria-valuemin": 0, "aria-valuemax": max }
    : { "aria-hidden": true };
  return (
    <span {...a11y} className={cn("relative block h-1 w-full overflow-hidden rounded-full bg-gb-seam", className)}>
      <span className="absolute inset-y-0 left-0 rounded-full bg-gb-ink" style={{ width: `${pct}%` }} />
    </span>
  );
}
