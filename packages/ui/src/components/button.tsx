import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary: the screen's one main action. secondary: beside it. ghost: quiet text action. danger: confirms what cannot be undone. */
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
  children: ReactNode;
}

/** The button's look, for a link that acts as one (`<Link className={buttonClass({ size: "lg" })}>`). */
export function buttonClass({ variant = "primary", size = "md", fullWidth = false, className }: Pick<ButtonProps, "variant" | "size" | "fullWidth" | "className"> = {}) {
  return cn(
    "inline-flex cursor-pointer select-none items-center justify-center rounded-control border border-transparent text-center",
    "transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.985] motion-reduce:active:scale-100",
    "disabled:cursor-not-allowed disabled:active:scale-100",
    variant === "primary" &&
      "bg-gb-ink font-semibold text-gb-ground hover:bg-primary-600 disabled:bg-gb-seam disabled:text-gb-mute",
    variant === "secondary" &&
      "border-gb-seam font-semibold text-gb-ink hover:border-gb-mute active:bg-gb-sunk disabled:border-dashed disabled:border-gb-seam disabled:bg-transparent disabled:text-gb-mute",
    variant === "ghost" &&
      "font-semibold text-gb-mute hover:text-gb-ink active:bg-gb-sunk disabled:bg-transparent disabled:text-gb-mute disabled:opacity-60",
    variant === "danger" &&
      "bg-band-red font-semibold text-gb-ground hover:bg-error-600 disabled:bg-gb-seam disabled:text-gb-mute",
    size === "sm" && "min-h-11 gap-1.5 px-3.5 text-sm",
    size === "md" && "min-h-11 gap-2 px-4 text-sm",
    size === "lg" && "min-h-12 gap-2 px-5 text-base",
    fullWidth && "w-full",
    className
  );
}

/** Graphite, 5px corners. Focus comes from the app-wide `:focus-visible` rule. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant, size, fullWidth, children, className, ...props }, ref) => (
    <button ref={ref} className={buttonClass({ variant, size, fullWidth, className })} {...props}>
      {children}
    </button>
  )
);

Button.displayName = "Button";
