import { useRef } from "react";
import { ChevronRight, RotateCcw } from "lucide-react";

export interface SettingRowProps {
  icon: React.ReactNode;
  label: string;
  value?: string;
  rightElement?: React.ReactNode;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** Shown under the row when its last change was not saved. */
  /** A control too wide for the row's right side: it sits under the label. */
  children?: React.ReactNode;
  failure?: { message: string; retryLabel: string; onRetry: () => void };
}

export function SettingRow({ icon, label, value, rightElement, onClick, danger, disabled, children, failure }: SettingRowProps) {
  const controlRef = useRef<HTMLDivElement>(null);
  const content = (
    <>
      <span className={danger ? "text-error-600" : "text-neutral-500"}>{icon}</span>
      <span className={`flex-1 text-sm ${danger ? "font-medium text-error-600" : "text-neutral-900"}`}>{label}</span>
      {rightElement ?? (
        <>
          {value && <span className="text-sm text-neutral-500">{value}</span>}
          {onClick && <ChevronRight className="h-4 w-4 text-neutral-400" />}
        </>
      )}
    </>
  );

  // A row is a button only when the whole row is the control. Rows that hold their own
  // controls (switches, segmented buttons) are plain containers: a button inside a button
  // is invalid HTML and confuses screen readers and keyboard focus.
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-neutral-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500 active:bg-neutral-100 disabled:opacity-50"
      >
        {content}
      </button>
    );
  }

  function retry() {
    // The retry button goes away with the message, so hand focus back to the setting itself.
    controlRef.current
      ?.querySelector<HTMLElement>('[role="switch"], [aria-pressed="true"], input:checked, button')
      ?.focus({ preventScroll: true });
    failure?.onRetry();
  }

  return (
    <div>
      <div ref={controlRef}>
        <div className="flex w-full items-center gap-3 px-4 py-3.5">{content}</div>
        {children && <div className="-mt-2 pb-2 pl-12 pr-4">{children}</div>}
      </div>
      {/* Always present: screen readers announce text added to a live region, not a new region. */}
      <div role="alert">
        {failure && (
          <div className="pb-1 pl-12 pr-4">
            <p className="text-sm text-error-600">{failure.message}</p>
            <button
              type="button"
              onClick={retry}
              className="-ml-3 flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {failure.retryLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
