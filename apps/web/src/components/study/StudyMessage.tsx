import type { ReactNode } from "react";

export interface StudyAction {
  label: string;
  onClick: () => void;
}

interface StudyMessageProps {
  heading: string;
  children: ReactNode;
  /** The first action is the main one. */
  actions: StudyAction[];
}

/** A full-screen state of the study session with nothing to flip. */
export function StudyMessage({ heading, children, actions }: StudyMessageProps) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-gb-ground px-5 text-gb-ink">
      <div className="w-full max-w-sm">
        <h1 className="text-[22px] font-bold tracking-tight text-balance">{heading}</h1>
        <div className="mt-2 flex flex-col gap-2 text-base text-gb-mute">{children}</div>
        <div className="mt-6 flex flex-col gap-2">
          {actions.map((action, index) => (
            <StudyButton key={action.label} primary={index === 0} onClick={action.onClick}>
              {action.label}
            </StudyButton>
          ))}
        </div>
      </div>
    </main>
  );
}

export function StudyButton({
  primary = false,
  onClick,
  children,
}: {
  primary?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-12 w-full rounded-[5px] px-5 py-2 text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-band-blue ${
        primary
          ? "bg-gb-ink text-gb-ground active:opacity-90"
          : "border border-gb-seam text-gb-ink hover:border-gb-ink active:bg-gb-seam"
      }`}
    >
      {children}
    </button>
  );
}
