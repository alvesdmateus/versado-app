import { useEffect, useState, type ComponentProps } from "react";
import { useBlocker } from "react-router";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Modal } from "@/components/shared/Modal";

interface DraftModalProps extends ComponentProps<typeof Modal> {
  /** True while the form holds text that has not been saved. */
  isDirty: boolean;
}

interface BlockedNavigation {
  proceed: () => void;
  reset: () => void;
}

/**
 * A dialog around a form the learner writes in. Closing it, going back or leaving the page with
 * unsaved text asks first. `onClose` runs once the learner agrees to lose the text, or at once when
 * there is none. The text stays protected while the dialog is hidden behind a limit notice.
 */
export function DraftModal({ isDirty, onClose, ...modal }: DraftModalProps) {
  const { t } = useTranslation("decks");
  const [isAsking, setIsAsking] = useState(false);
  const [blocked, setBlocked] = useState<BlockedNavigation | null>(null);

  // Saved while the question was on screen: there is nothing left to ask about.
  useEffect(() => {
    if (isDirty) return;
    setIsAsking(false);
    setBlocked(null);
  }, [isDirty]);

  function keep() {
    setIsAsking(false);
    setBlocked(null);
    blocked?.reset();
  }

  function discard() {
    setIsAsking(false);
    setBlocked(null);
    blocked?.proceed();
    onClose();
  }

  return (
    <>
      <Modal {...modal} onClose={() => (isDirty ? setIsAsking(true) : onClose())} />
      {isDirty && <LeaveGuard onBlocked={setBlocked} />}
      <ConfirmDialog
        isOpen={isDirty && (isAsking || blocked !== null)}
        onClose={keep}
        onConfirm={discard}
        title={t("draft.title")}
        message={t("draft.message")}
        confirmLabel={t("draft.discard")}
        cancelLabel={t("draft.keep")}
        variant="danger"
      />
    </>
  );
}

/** Mounted only while there is a draft: the router supports one active blocker at a time. */
function LeaveGuard({ onBlocked }: { onBlocked: (navigation: BlockedNavigation) => void }) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname
  );

  useEffect(() => {
    if (blocker.state === "blocked") onBlocked(blocker);
  }, [blocker, onBlocked]);

  useEffect(() => {
    // Reloading or closing the tab: only the browser can ask.
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, []);

  return null;
}
