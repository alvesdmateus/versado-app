import { useState, useEffect, useRef, useCallback, type ReactNode } from "react";
import { cn } from "@versado/ui";

export interface DropdownMenuItem {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  variant?: "default" | "danger";
}

interface DropdownMenuProps {
  trigger: ReactNode;
  items: DropdownMenuItem[];
  align?: "left" | "right";
  /** Accessible name, for a trigger that is only an icon. */
  label?: string;
  triggerClassName?: string;
}

export function DropdownMenu({
  trigger,
  items,
  align = "right",
  label,
  triggerClassName,
}: DropdownMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const close = useCallback(() => {
    setIsOpen(false);
    setActiveIndex(-1);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        close();
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, close]);

  function handleTriggerKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setIsOpen(true);
      setActiveIndex(0);
    }
  }

  function handleMenuKeyDown(e: React.KeyboardEvent) {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % items.length);
        break;
      case "ArrowUp":
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
        break;
      case "Home":
        e.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        e.preventDefault();
        setActiveIndex(items.length - 1);
        break;
      case "Escape":
        e.preventDefault();
        close();
        triggerRef.current?.focus();
        break;
      case "Tab":
        close();
        triggerRef.current?.focus(); // Tab moves on from the trigger, not from a menu that is gone
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        if (activeIndex >= 0 && items[activeIndex]) {
          close();
          items[activeIndex].onClick();
        }
        break;
    }
  }

  useEffect(() => {
    if (isOpen && activeIndex >= 0) {
      itemRefs.current[activeIndex]?.focus();
    }
  }, [isOpen, activeIndex]);

  useEffect(() => {
    // Opened low on the page it would end behind the tab bar
    if (isOpen) menuRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        className={triggerClassName}
        onClick={() => {
          if (isOpen) {
            close();
          } else {
            setIsOpen(true);
            setActiveIndex(0);
          }
        }}
        onKeyDown={handleTriggerKeyDown}
        aria-haspopup="menu"
        aria-expanded={isOpen}
      >
        {trigger}
      </button>
      {isOpen && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          onKeyDown={handleMenuKeyDown}
          className={cn(
            "absolute top-full z-40 mt-1 scroll-mb-24 w-max min-w-40 max-w-[min(18rem,80vw)] rounded-panel border border-gb-edge bg-gb-panel py-1 animate-in fade-in zoom-in-95 duration-100",
            align === "right" ? "right-0" : "left-0"
          )}
        >
          {items.map((item, index) => (
            <button
              key={item.label}
              ref={(el) => { itemRefs.current[index] = el; }}
              role="menuitem"
              tabIndex={activeIndex === index ? 0 : -1}
              onClick={() => {
                close();
                item.onClick();
              }}
              className={cn(
                "flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left text-sm font-semibold transition-colors",
                item.variant === "danger"
                  ? "text-band-red hover:bg-gb-sunk"
                  : "text-gb-ink hover:bg-gb-sunk"
              )}
            >
              {item.icon && <span aria-hidden className="shrink-0">{item.icon}</span>}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
