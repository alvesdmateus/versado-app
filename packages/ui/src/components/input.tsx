import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  /** Decorative icon inside the field, before the text (a search glass). */
  leftElement?: ReactNode;
  rightElement?: ReactNode;
}

/** 16px text, so iOS does not zoom the page on focus. The edge is 3:1 against every surface. */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    { label, error, leftElement, rightElement, className, id: externalId, "aria-describedby": describedBy, ...props },
    ref
  ) => {
    const generatedId = useId();
    const id = externalId ?? generatedId;
    const errorId = `${id}-error`;

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-gb-ink">
            {label}
          </label>
        )}
        <div className="relative">
          {leftElement && (
            <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-gb-mute">
              {leftElement}
            </span>
          )}
          <input
            ref={ref}
            id={id}
            aria-invalid={error ? true : undefined}
            aria-describedby={[describedBy, error && errorId].filter(Boolean).join(" ") || undefined}
            className={cn(
              "min-h-12 w-full rounded-control border border-gb-edge bg-gb-panel px-3.5 text-base text-gb-ink transition-colors",
              "placeholder:text-gb-soft hover:border-gb-mute",
              "disabled:cursor-not-allowed disabled:border-dashed disabled:bg-transparent disabled:text-gb-mute",
              error && "border-band-red hover:border-band-red",
              leftElement && "pl-10",
              rightElement && "pr-12",
              className
            )}
            {...props}
          />
          {rightElement && <div className="absolute inset-y-0 right-0 flex items-center pr-3">{rightElement}</div>}
        </div>
        {error && (
          <p id={errorId} className="mt-1.5 text-sm font-medium text-band-red" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
