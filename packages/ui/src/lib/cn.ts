import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge has to know the app's own sizes and radii, or it takes `text-2xs` for a text
// colour and drops it next to `text-gb-mute`.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["2xs", "display", "prompt", "hint", "reading"],
      radius: ["control", "panel"],
      shadow: ["card", "card-hover", "card-lg"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
