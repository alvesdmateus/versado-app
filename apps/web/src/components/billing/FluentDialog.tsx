import { useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDialogFocus } from "@/components/shared/use-dialog-focus";

interface FluentDialogProps {
  titleId: string;
  describedBy: string;
  onClose: () => void;
  children: ReactNode;
}

/** The frame of every Fluent dialog: a sheet on phones, a centred panel on larger screens. */
export function FluentDialog({ titleId, describedBy, onClose, children }: FluentDialogProps) {
  const content = useRef<HTMLDivElement>(null);
  useDialogFocus(true, content, onClose);

  return createPortal(
    <div
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 animate-in fade-in duration-150 sm:items-center sm:p-4"
    >
      <div
        ref={content}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describedBy}
        className="fluent-settle gb-surface max-h-full w-full max-w-md overflow-y-auto rounded-t-panel bg-gb-panel pb-[env(safe-area-inset-bottom)] outline-none sm:rounded-panel"
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
