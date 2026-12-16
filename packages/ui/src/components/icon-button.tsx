import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** The icon has no text of its own, so its name is required. */
  "aria-label": string;
  /** Adds the seam border a control needs when it stands beside other bordered controls. */
  bordered?: boolean;
  children: ReactNode;
}

/** A 44px square target for an icon: back, close, more, steppers. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ bordered = false, className, children, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-gb-ink transition-colors",
        "hover:bg-gb-sunk active:bg-gb-seam disabled:cursor-not-allowed disabled:bg-transparent disabled:text-gb-mute disabled:opacity-60",
        bordered && "border border-gb-seam hover:border-gb-mute hover:bg-transparent",
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
);

IconButton.displayName = "IconButton";
