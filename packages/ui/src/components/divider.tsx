import { cn } from "../lib/cn";

export interface DividerProps {
  label?: string;
  className?: string;
}

export function Divider({ label, className }: DividerProps) {
  if (!label) {
    return <hr className={cn("border-gb-seam", className)} />;
  }

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="h-px flex-1 bg-gb-seam" />
      <span className="text-xs font-semibold text-gb-mute">{label}</span>
      <div className="h-px flex-1 bg-gb-seam" />
    </div>
  );
}
