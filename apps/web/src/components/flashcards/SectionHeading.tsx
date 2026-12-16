import type { ComponentProps } from "react";
import { cn } from "@versado/ui";
import { PegDivider } from "@/components/learning/ui";

/** The app's peg divider, with a heading that wraps: German and French at 200% text outgrow one line. */
export function SectionHeading({ className, ...props }: ComponentProps<typeof PegDivider>) {
  return <PegDivider className={cn("[&>h2]:shrink", className)} {...props} />;
}
