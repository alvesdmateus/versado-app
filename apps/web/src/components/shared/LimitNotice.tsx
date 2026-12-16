import { useTranslation } from "react-i18next";
import { Button } from "@versado/ui";
import type { LimitKind } from "@/lib/error-messages";
import { Modal } from "./Modal";

interface LimitNoticeProps {
  limit: LimitKind;
  onClose: () => void;
}

/**
 * Says which limit was reached and what the learner can still do, with no upgrade offer.
 * Used in the Android app, where Google Play forbids steering to our own checkout.
 */
export function LimitNotice({ limit, onClose }: LimitNoticeProps) {
  const { t } = useTranslation(["errors", "common"]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="font-semibold text-neutral-900">{t(`errors:limits.${limit}.title`)}</h3>
        <p className="mt-1 text-sm text-neutral-600">{t(`errors:limits.${limit}.description`)}</p>
      </div>
      <Button fullWidth onClick={onClose}>
        {t("common:actions.close")}
      </Button>
    </div>
  );
}

export function LimitNoticeModal({ limit, isOpen, onClose }: LimitNoticeProps & { isOpen: boolean }) {
  const { t } = useTranslation(["errors", "common"]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t(`errors:limits.${limit}.title`)}
      size="sm"
      showCloseButton={false}
    >
      <p className="text-sm text-neutral-600">{t(`errors:limits.${limit}.description`)}</p>
      <Button fullWidth className="mt-5" onClick={onClose}>
        {t("common:actions.close")}
      </Button>
    </Modal>
  );
}
