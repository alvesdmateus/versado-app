import { useSyncExternalStore } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Activity } from "lucide-react";
import { SecondaryButton } from "@/components/learning/ui";
import { SettingRow } from "@/components/profile/SettingRow";
import { ToggleSwitch } from "@/components/profile/ToggleSwitch";
import { getConsent, onConsentChange, setConsent, telemetryConfigured } from "@/lib/telemetry";

function useConsent() {
  return useSyncExternalStore(onConsentChange, getConsent);
}

/**
 * Asks once, in the page flow, whether to share crash reports and usage. Both answers carry the
 * same weight, and ignoring it counts as no. Hidden in builds that cannot send anything.
 */
export function TelemetryConsentPrompt() {
  const { t } = useTranslation("profile");
  const consent = useConsent();
  if (!telemetryConfigured() || consent !== "unset") return null;

  return (
    <section aria-labelledby="telemetry-title" className="gb-surface border-b border-gb-seam">
      <div className="mx-auto flex max-w-xl flex-col gap-3 px-5 py-4">
        <div>
          <h2 id="telemetry-title" className="text-base font-bold">
            {t("telemetry.title")}
          </h2>
          <p className="mt-1 text-sm text-gb-mute">
            {t("telemetry.body")}{" "}
            <Link to="/privacy" className="font-semibold text-gb-ink underline underline-offset-2">
              {t("footer.privacy")}
            </Link>
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <SecondaryButton className="px-3 text-sm" onClick={() => setConsent("denied")}>{t("telemetry.decline")}</SecondaryButton>
          <SecondaryButton className="px-3 text-sm" onClick={() => setConsent("granted")}>{t("telemetry.accept")}</SecondaryButton>
        </div>
      </div>
    </section>
  );
}

/** The same choice in Profile, so it can be changed at any time. */
export function TelemetrySettingRow() {
  const { t } = useTranslation("profile");
  const consent = useConsent();
  if (!telemetryConfigured()) return null;

  return (
    <SettingRow
      icon={<Activity className="h-5 w-5" />}
      label={t("telemetry.setting")}
      rightElement={
        <ToggleSwitch
          checked={consent === "granted"}
          label={t("telemetry.setting")}
          onChange={(on) => setConsent(on ? "granted" : "denied")}
        />
      }
    />
  );
}
