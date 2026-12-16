import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  children: ReactNode;
}

/** A filter that is on or off. Squared like every control; round shapes are kept for status pills. */
export function Chip({ selected = false, className, children, type = "button", ...props }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        "inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-control border px-3.5 text-sm font-semibold transition-colors",
        "disabled:cursor-not-allowed disabled:border-dashed",
        selected
          ? "border-gb-ink bg-gb-ink text-gb-ground disabled:border-gb-seam disabled:bg-gb-seam disabled:text-gb-mute"
          : "border-gb-seam text-gb-mute hover:border-gb-mute hover:text-gb-ink",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
