import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** The one panel that holds the screen's next step takes the ink border. */
  current?: boolean;
  children: ReactNode;
}

/** A panel: one tone above the ground, 6px corners, a hairline seam, no shadow. */
export function Card({ children, className, current = false, ...props }: CardProps) {
  return (
    <div
      className={cn("rounded-panel border bg-gb-panel", current ? "border-gb-ink" : "border-gb-seam", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className, ...props }: Omit<CardProps, "current">) {
  return (
    <div className={cn("text-lg font-extrabold text-gb-ink", className)} {...props}>
      {children}
    </div>
  );
}

export function CardContent({ children, className, ...props }: Omit<CardProps, "current">) {
  return (
    <div className={cn("text-gb-mute", className)} {...props}>
      {children}
    </div>
  );
}
