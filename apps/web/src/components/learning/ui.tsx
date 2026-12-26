import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Button, ProgressBar, cn } from "@versado/ui";

/** The scene's one action: the shared primary button at full width. */
/**
 * With enlarged text its longest word can be wider than the room beside an icon button. It then wraps
 * inside the button instead of pushing it off the screen: side padding stays at 20px, words may break.
 */
export function PrimaryButton({ children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <Button
      type="button"
      size="lg"
      fullWidth
      className={cn(
        "min-w-0 px-[min(1.25rem,20px)] wrap-anywhere",
        // Off for a moment but still focused, so the keyboard is where it was when the button is back.
        "aria-disabled:cursor-default aria-disabled:bg-gb-seam aria-disabled:text-gb-mute aria-disabled:active:scale-100",
        className
      )}
      {...rest}
    >
      {children}
    </Button>
  );
}

export function SecondaryButton({ children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <Button type="button" variant="secondary" size="lg" {...rest}>
      {children}
    </Button>
  );
}

/**
 * Four hairline segments: the lesson blueprint as a progress rail. The current one is twice as thick, so the place
 * shows without colour. Enlarged, the stage name takes its own line.
 */
export function StageRail({ stage, labels }: { stage: number; labels: string[] }) {
  return (
    <div className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1">
      <ol className="flex h-2 flex-1 basis-16 items-center gap-1" aria-label={`${stage} / ${labels.length}`}>
        {labels.map((label, i) => (
          <li key={label} className="flex-1">
            <span
              className={cn(
                "block rounded-full transition-colors duration-200",
                i + 1 === stage ? "h-2" : "h-1",
                i + 1 <= stage ? "bg-gb-ink" : "bg-gb-seam"
              )}
            />
            <span className="sr-only">
              {label}
              {i + 1 === stage ? " (current)" : ""}
            </span>
          </li>
        ))}
      </ol>
      <span className="min-w-0 truncate text-xs font-semibold text-gb-mute">{labels[stage - 1]}</span>
    </div>
  );
}

/** The board sits on a hairline-seamed panel; no shadows anywhere in this world. */
export function BoardPanel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div data-board className={cn("overflow-hidden rounded-panel border border-gb-seam bg-gb-ground p-2", className)}>
      {children}
    </div>
  );
}

export function Spinner() {
  return (
    <span
      className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-gb-seam border-t-gb-ink motion-reduce:animate-none"
      aria-hidden
    />
  );
}

/**
 * A seam stretched between two pegs, with its label hooked on the left:
 * the board's way of dividing a list into groups.
 */
export function PegDivider({ label, count, id, className }: { label: string; count?: number; id?: string; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-gb-peg" />
      <h2 id={id} className="min-w-0 text-xs font-semibold text-gb-mute">
        {label}
      </h2>
      <span aria-hidden className="h-px flex-1 bg-gb-seam" />
      {count !== undefined && (
        <span aria-hidden className="shrink-0 text-xs font-semibold tabular-nums text-gb-mute">
          {count}
        </span>
      )}
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-gb-peg" />
    </div>
  );
}

/** A track's mark: one band hooked across a 3×3 peg square. */
export function TrackGlyph({ color, className }: { color: string; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn("h-12 w-12 shrink-0", className)} aria-hidden>
      {[8, 24, 40].map((x) => [8, 24, 40].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r={2} fill="var(--color-gb-peg)" />))}
      <polyline
        points="8,40 24,8 40,24 8,40"
        fill="none"
        stroke={color}
        strokeWidth={3.5}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Modules done, as an ink band on a seam rail. The caption beside it carries the count for screen readers. */
export function ProgressRail({ done, total, className }: { done: number; total: number; className?: string }) {
  return <ProgressBar value={done} max={total} className={className} />;
}

/** "Due" as a pill: blue tinted from the band, matching the dashed ring on the peg and the due links. */
export function DuePill({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
        // Pulled a little to ink: plain band blue on its own tint is 4.2:1 in light
        "text-[color-mix(in_srgb,var(--color-band-blue)_80%,var(--color-gb-ink))]",
        "bg-[color-mix(in_srgb,var(--color-band-blue)_14%,transparent)]",
        className
      )}
    >
      {children}
    </span>
  );
}

/**
 * Progress under a track or chapter title: "N of M modules" (or a state such as Locked / Done), plus due
 * checks as the blue pill. Shared by every card and panel so the rail is never the only progress cue.
 */
export function ProgressCaption({ label, due = 0, dueLabel, className }: { label: string; due?: number; dueLabel?: string; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2 text-xs font-semibold tabular-nums text-gb-mute", className)}>
      <span>{label}</span>
      {due > 0 && dueLabel && <DuePill>{dueLabel}</DuePill>}
    </span>
  );
}
