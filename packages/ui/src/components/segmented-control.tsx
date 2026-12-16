import { useId } from "react";
import { cn } from "../lib/cn";

export interface SegmentedControlProps<T extends string> {
  /** Accessible name of the group, usually the setting's label. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}

/** Two to four exclusive choices in one well. Native radios, so arrow keys and screen readers work as expected. */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  className,
}: SegmentedControlProps<T>) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex rounded-control bg-gb-sunk p-0.5", className)}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <label
            key={option.value}
            className={cn(
              "relative flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-md border px-3 text-sm transition-colors",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-band-blue",
              on ? "border-gb-ink bg-gb-panel font-bold text-gb-ink" : "border-transparent font-semibold text-gb-mute hover:text-gb-ink",
              disabled && "cursor-not-allowed opacity-60"
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={on}
              disabled={disabled}
              onChange={() => onChange(option.value)}
              className="absolute inset-0 cursor-[inherit] appearance-none"
              // The ring is drawn on the segment; inline, because the app-wide focus rule beats utilities
              style={{ outline: "none" }}
            />
            {option.label}
          </label>
        );
      })}
    </div>
  );
}
