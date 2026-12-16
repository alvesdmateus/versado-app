import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export interface BottomNavItem {
  key: string;
  label: string;
  icon: ReactNode;
  href: string;
}

export interface BottomNavProps {
  items: BottomNavItem[];
  activeKey: string;
  onNavigate: (href: string) => void;
  className?: string;
}

export function BottomNav({
  items,
  activeKey,
  onNavigate,
  className,
}: BottomNavProps) {
  return (
    <nav
      aria-label="Main navigation"
      className={cn(
        "fixed bottom-0 left-0 right-0 z-50 border-t border-gb-seam bg-gb-panel",
        className
      )}
    >
      <div className="flex h-16 items-center justify-around">
        {items.map((item) => {
          const isActive = item.key === activeKey;
          return (
            <button
              key={item.key}
              onClick={() => onNavigate(item.href)}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex h-full flex-1 flex-col items-center justify-center gap-1 text-2xs transition-colors",
                isActive ? "font-bold text-gb-ink" : "font-semibold text-gb-mute"
              )}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
