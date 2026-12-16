import { GoFluentModal } from "./GoFluentModal";

interface LimitReachedModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/** The daily review limit. */
export function LimitReachedModal(props: LimitReachedModalProps) {
  return <GoFluentModal limit="review" {...props} />;
}
