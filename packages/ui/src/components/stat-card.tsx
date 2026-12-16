import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { Card } from "./card";

export interface StatCardProps {
  label: string;
  value: string;
  trend?: string;
  trendIcon?: ReactNode;
  className?: string;
}

export function StatCard({ label, value, trend, trendIcon, className }: StatCardProps) {
  return (
    <Card className={cn("min-w-0 flex-1 p-3", className)}>
      <p className="truncate text-xs font-semibold text-gb-mute">{label}</p>
      <p className="text-xl font-extrabold tabular-nums text-gb-ink">{value}</p>
      {trend && (
        <div className="flex items-center gap-1 text-xs font-medium text-gb-mute">
          {trendIcon}
          <span>{trend}</span>
        </div>
      )}
    </Card>
  );
}
