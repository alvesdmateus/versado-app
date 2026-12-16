import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { Button } from "@versado/ui";
import { FluentDialog } from "@/components/billing/FluentDialog";
import { OriArt, type OriPose } from "@/components/billing/FluentStage";
import { LeaveDialog } from "@/components/billing/LeaveDialog";
import { PlanPicker } from "@/components/billing/PlanPicker";
import { useAuth } from "@/hooks/useAuth";
import type { LimitKind } from "@/lib/error-messages";
import { wasAskedToStay } from "@/lib/fluent-leave";
import { isTwaSession } from "@/lib/twa";
import { LimitNoticeModal } from "./LimitNotice";

interface GoFluentModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The limit that opened the dialog: named in the text, and picks Ori's scene. */
  limit?: LimitKind;
}

const OFFERS: Record<LimitKind, { pose: OriPose; reason: string }> = {
  ai: { pose: "spark", reason: "aiLimitReached" },
  review: { pose: "endless", reason: "reviewLimitReached" },
  deck: { pose: "endless", reason: "deckLimitReached" },
  card: { pose: "endless", reason: "cardLimitReached" },
  exam: { pose: "crown", reason: "tierLimit" },
  generic: { pose: "crown", reason: "tierLimit" },
};

/** Opens when the free plan stops something the learner asked for, never on its own. */
export function GoFluentModal({ limit = "generic", isOpen, onClose }: GoFluentModalProps) {
  if (isTwaSession()) return <LimitNoticeModal limit={limit} isOpen={isOpen} onClose={onClose} />;
  return isOpen ? <UpgradeDialog {...OFFERS[limit]} onClose={onClose} /> : null;
}

function UpgradeDialog({ pose, reason, onClose }: { pose: OriPose; reason: string; onClose: () => void }) {
  const { t } = useTranslation(["billing", "common", "errors"]);
  const { user } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const titleId = useId();
  const reasonId = useId();

  function close() {
    if (user?.tier === "fluent" || wasAskedToStay()) onClose();
    else setLeaving(true);
  }

  return (
    <>
      <FluentDialog titleId={titleId} describedBy={reasonId} onClose={close}>
        <div className="fluent-stage relative flex items-center gap-1 pl-5">
          <div className="min-w-0 flex-1 py-5">
            <h2 id={titleId} className="text-[22px] font-extrabold leading-tight tracking-tight">{t("fluentPlanName")}</h2>
            <p id={reasonId} className="mt-1.5 text-sm text-blue-100">{t(`errors:codes.${reason}.description`)}</p>
          </div>
          <OriArt pose={pose} className="mr-9 mt-2 w-32 shrink-0 self-end" />
          <button
            type="button"
            onClick={close}
            aria-label={t("common:actions.close")}
            className="absolute right-0 top-0 grid size-11 cursor-pointer place-items-center hover:bg-white/10 focus-visible:-outline-offset-2! focus-visible:outline-white!"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="px-5 pb-3 pt-4">
          <PlanPicker paused={leaving} />
          <Button variant="ghost" fullWidth className="mt-1" onClick={close}>{t("goFluent.maybeLater")}</Button>
        </div>
      </FluentDialog>
      {leaving && <LeaveDialog onStay={() => setLeaving(false)} onLeave={onClose} />}
    </>
  );
}
