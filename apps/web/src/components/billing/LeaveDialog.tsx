import { useEffect, useId } from "react";
import { useTranslation } from "react-i18next";
import { Layers, Repeat2, Sparkles, WifiOff } from "lucide-react";
import { Button } from "@versado/ui";
import { rememberAskedToStay } from "@/lib/fluent-leave";
import { FluentDialog } from "./FluentDialog";
import { OriArt } from "./FluentStage";

/** What the free plan really lacks (`feature-limits.ts`). */
const MISSING = [
  ["unlimitedDecks", Layers],
  ["unlimitedReviews", Repeat2],
  ["unlimitedAI", Sparkles],
  ["offlineSync", WifiOff],
] as const;

interface LeaveDialogProps {
  onStay: () => void;
  onLeave: () => void;
}

/** Asked once, when a learner turns away from the checkout. Both answers are one tap. */
export function LeaveDialog({ onStay, onLeave }: LeaveDialogProps) {
  const { t } = useTranslation("billing");
  const titleId = useId();
  const leadId = useId();
  useEffect(rememberAskedToStay, []);

  return (
    <FluentDialog titleId={titleId} describedBy={leadId} onClose={onStay}>
      <div className="fluent-stage px-5 pb-4 pt-3 text-center">
        <OriArt pose="sad" className="mx-auto w-40 [@media(max-height:700px)]:w-32" />
        <h2 id={titleId} className="mt-1 text-[22px] font-extrabold leading-tight tracking-tight text-balance">
          {t("leave.title")}
        </h2>
        <p id={leadId} className="mt-1 text-sm text-blue-100">{t("leave.lead")}</p>
      </div>
      <div className="px-5 pb-3 pt-3">
        <ul>
          {MISSING.map(([feature, Icon]) => (
            <li key={feature} className="flex min-h-10 items-center gap-3 font-bold leading-tight">
              <Icon className="size-5 shrink-0 text-gb-mute" aria-hidden />
              {t(`fluentFeatures.${feature}`)}
            </li>
          ))}
        </ul>
        <Button size="lg" fullWidth className="mt-3" onClick={onStay}>{t("goFluent")}</Button>
        <Button variant="ghost" fullWidth className="mt-1" onClick={onLeave}>{t("leave.confirm")}</Button>
      </div>
    </FluentDialog>
  );
}
