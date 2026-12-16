import type { ButtonHTMLAttributes } from "react";
import { cn } from "../lib/cn";

export interface SwitchProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "value"> {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible name, usually the setting's label. */
  label?: string;
}

/** On is ink-filled with the peg to the right; off is an empty outline, so the state never rests on tone alone. */
export function Switch({ checked, onChange, label, className, ...props }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-150",
        // The track is 24px tall; the target around it is 44px.
        "before:absolute before:-inset-2.5 before:content-['']",
        "disabled:cursor-not-allowed disabled:opacity-60",
        checked ? "border-gb-ink bg-gb-ink" : "border-gb-edge bg-gb-panel",
        className
      )}
      {...props}
    >
      <span
        className={cn(
          "absolute left-0.5 top-0.5 h-[18px] w-[18px] rounded-full transition-transform duration-150 motion-reduce:transition-none",
          checked ? "translate-x-5 bg-gb-ground" : "translate-x-0 bg-gb-edge"
        )}
      />
    </button>
  );
}
