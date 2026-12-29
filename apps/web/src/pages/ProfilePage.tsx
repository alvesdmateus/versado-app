import { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "react-router";
import { useTranslation } from "react-i18next";
import {
  Moon,
  Palette,
  CreditCard,
  Target,
  Clock,
  ArrowUpDown,
  Bell,
  Bird,
  Brain,
  Vibrate,
  Volume2,
  Lock,
  Download,
  Trash2,
  LogOut,
  Languages,
  Wind,
  Route,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useTheme, type ThemePreference } from "@/contexts/ThemeContext";
import { PRIVACY_EMAIL } from "@/lib/legal";
import { motionPreference, setMotionPreference, usePrefersReducedMotion } from "@/lib/motion";
import { profileApi, type UserPreferences } from "@/lib/profile-api";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import { UserInfoCard } from "@/components/profile/UserInfoCard";
import { UpgradeBanner } from "@/components/profile/UpgradeBanner";
import { SettingsSection } from "@/components/profile/SettingsSection";
import { SettingRow } from "@/components/profile/SettingRow";
import { ToggleSwitch } from "@/components/profile/ToggleSwitch";
import { DailyGoalModal } from "@/components/profile/DailyGoalModal";
import { ThemeColorModal } from "@/components/profile/ThemeColorModal";
import { CardSortingModal } from "@/components/profile/CardSortingModal";
import { ReminderTimesModal } from "@/components/profile/ReminderTimesModal";
import { ChangePasswordModal } from "@/components/profile/ChangePasswordModal";
import { ExportDataModal } from "@/components/profile/ExportDataModal";
import { CardThemeModal } from "@/components/profile/CardThemeModal";
import { DeleteAccountModal } from "@/components/profile/DeleteAccountModal";
import { LanguageModal } from "@/components/profile/LanguageModal";
import { SubscriptionSection } from "@/components/profile/SubscriptionSection";
import { TelemetrySettingRow } from "@/components/telemetry/TelemetryConsent";
import { COMPANION_MODES, useOri } from "@/components/ori";
import { muteCues, setCuesEnabled } from "@/components/learning/feedback";
import { getCardTheme } from "@/lib/card-themes";
import { useErrorNotification } from "@/contexts/ErrorNotificationContext";
import { useToast } from "@/contexts/ToastContext";
import { subscribeToPush, unsubscribeFromPush } from "@/lib/push-manager";

import { SUPPORTED_LANGUAGES } from "@/i18n/supported-languages";

const LANGUAGE_LABELS: Record<string, string> = Object.fromEntries(
  SUPPORTED_LANGUAGES.map((l) => [l.code, l.label])
);

/** Settings saved the moment they are tapped, without a dialog. */
type InstantSetting = "themePreference" | "motion" | "pushAlerts" | "hapticFeedback" | "soundFeedback" | "oriCompanion";

export function ProfilePage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { themePreference, setThemePreference } = useTheme();
  const { showErrorNotification } = useErrorNotification();
  const { showToast } = useToast();
  const ori = useOri();
  const { t, i18n } = useTranslation("profile");
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);

  // Modal states
  const [isDailyGoalOpen, setIsDailyGoalOpen] = useState(false);
  const [isThemeColorOpen, setIsThemeColorOpen] = useState(false);
  const [isCardThemeOpen, setIsCardThemeOpen] = useState(false);
  const [isCardSortingOpen, setIsCardSortingOpen] = useState(false);
  const [isReminderTimesOpen, setIsReminderTimesOpen] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isLanguageOpen, setIsLanguageOpen] = useState(false);

  // What the server last confirmed: the value a failed save goes back to.
  const confirmed = useRef<Partial<UserPreferences>>({});
  const [failures, setFailures] = useState<Partial<Record<InstantSetting, () => void>>>({});

  function loadPreferences() {
    profileApi.getPreferences().then((prefs) => {
      confirmed.current = { ...prefs };
      setPreferences(prefs);
    }).catch((err) => showErrorNotification(err, { onRetry: loadPreferences }));
  }

  useEffect(loadPreferences, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Settings that apply on tap. The control moves at once; if the save fails it goes back to the
  // confirmed value and the row says so. The per-setting counter drops answers that arrive after a
  // newer change, so a slow failure cannot undo it.
  const saveSeq = useRef<Partial<Record<InstantSetting, number>>>({});

  async function saveSetting<K extends InstantSetting>(
    key: K,
    value: NonNullable<UserPreferences[K]>,
    /** Value on screen now: the one to go back to when the server has never stored this setting. */
    current: NonNullable<UserPreferences[K]>,
    options: {
      /** Applies the value outside this page. */
      apply?: (value: NonNullable<UserPreferences[K]>) => void;
      /** Runs before the save; false cancels the change. */
      before?: () => Promise<boolean>;
      after?: () => void;
    } = {}
  ) {
    const { apply, before, after } = options;
    const seq = (saveSeq.current[key] = (saveSeq.current[key] ?? 0) + 1);
    const isLatest = () => saveSeq.current[key] === seq;
    confirmed.current[key] ??= current;
    const show = (v: NonNullable<UserPreferences[K]>) => {
      apply?.(v);
      setPreferences((p) => (p ? { ...p, [key]: v } : p));
    };

    const goBack = () => {
      const saved = confirmed.current[key] as NonNullable<UserPreferences[K]>;
      show(saved);
      return saved !== value;
    };

    setFailures((f) => ({ ...f, [key]: undefined }));
    show(value);
    try {
      if (before && !(await before())) {
        if (isLatest()) goBack();
        return;
      }
      if (!isLatest()) return;
      await profileApi.updatePreferences({ [key]: value });
      confirmed.current[key] = value;
      if (isLatest()) after?.();
    } catch {
      if (isLatest() && goBack()) {
        setFailures((f) => ({ ...f, [key]: () => void saveSetting(key, value, current, options) }));
      }
    }
  }

  function failureFor(key: InstantSetting) {
    const onRetry = failures[key];
    return onRetry && { message: t("settings.notSaved"), retryLabel: t("settings.tryAgain"), onRetry };
  }

  function handlePushToggle(value: boolean) {
    if (value) {
      void saveSetting("pushAlerts", true, false, {
        before: async () => {
          const allowed = await subscribeToPush();
          if (!allowed) showToast(t("settings.pushDenied"), "error");
          return allowed;
        },
      });
      return;
    }
    // Save first: the server stops sending once the setting is off, so if the save fails this
    // browser must stay subscribed. Removing the subscription afterwards is only clean-up.
    void saveSetting("pushAlerts", false, true, { after: () => void unsubscribeFromPush().catch(() => {}) });
  }

  async function handleLogout() {
    await logout();
    navigate("/auth/login");
  }

  const isLoaded = preferences !== null;
  const activeTheme = preferences?.themePreference ?? themePreference;
  const companion = preferences?.oriCompanion ?? ori?.mode ?? "full";
  const reducedMotion = usePrefersReducedMotion();
  const motion = preferences?.motion ?? motionPreference();
  const language = i18n.language.split("-")[0]!;

  return (
    <div className="mx-auto max-w-xl pb-4">
      <ProfileHeader />

      <UserInfoCard
        displayName={user?.displayName ?? ""}
        email={user?.email ?? ""}
        avatarUrl={user?.avatarUrl ?? null}
        tier={user?.tier ?? "free"}
      />

      {user?.tier === "free" && <UpgradeBanner className="mx-5 mt-4" />}
      {user?.tier === "fluent" && <SubscriptionSection />}

      {/* Learning */}
      <SettingsSection label={t("understanding:profile.section")}>
        <SettingRow
          icon={<Brain className="h-5 w-5" />}
          label={t("understanding:profile.row")}
          onClick={() => navigate("/profile/understanding")}
        />
      </SettingsSection>

      {/* Appearance */}
      <SettingsSection label={t("sections.appearance")}>
        <SettingRow
          icon={<Moon className="h-5 w-5" />}
          label={t("settings.theme")}
          failure={failureFor("themePreference")}
          rightElement={
            <div role="group" aria-label={t("settings.theme")} className="flex min-w-0 flex-wrap justify-end gap-x-0.5 gap-y-5 rounded-lg bg-neutral-100 p-0.5">
              {(["system", "light", "dark"] as ThemePreference[]).map((pref) => (
                <button
                  key={pref}
                  type="button"
                  aria-pressed={activeTheme === pref}
                  onClick={() => void saveSetting("themePreference", pref, activeTheme, { apply: setThemePreference })}
                  className={`relative min-w-11 rounded-md px-2 py-1 min-[360px]:px-3 text-xs font-medium capitalize transition-all before:absolute before:inset-x-0 before:-inset-y-2.5 focus-visible:outline-2 focus-visible:outline-primary-500 ${
                    activeTheme === pref
                      ? "bg-neutral-0 text-neutral-900 shadow-sm"
                      : "text-neutral-600 hover:text-neutral-900"
                  }`}
                >
                  {t(`settings.${pref}`)}
                </button>
              ))}
            </div>
          }
        />
        <SettingRow
          icon={<Wind className="h-5 w-5" />}
          label={t("settings.reduceMotion")}
          failure={failureFor("motion")}
          rightElement={
            // A device that already asks for stillness is always followed: nothing to switch here.
            reducedMotion && motion === "system" ? (
              <span className="text-right text-sm text-neutral-500">{t("settings.reduceMotionDevice")}</span>
            ) : (
              <ToggleSwitch
                checked={motion === "still"}
                label={t("settings.reduceMotion")}
                disabled={!isLoaded}
                onChange={(on) => void saveSetting("motion", on ? "still" : "system", motion, { apply: setMotionPreference })}
              />
            )
          }
        />
        <SettingRow
          icon={<Palette className="h-5 w-5" />}
          label={t("settings.themeColor")}
          value={preferences?.themeColor}
          disabled={!isLoaded}
          onClick={() => setIsThemeColorOpen(true)}
        />
        <SettingRow
          icon={<CreditCard className="h-5 w-5" />}
          label={t("settings.cardTheme")}
          value={preferences ? getCardTheme(preferences.cardTheme).name : undefined}
          disabled={!isLoaded}
          onClick={() => setIsCardThemeOpen(true)}
        />
        <SettingRow
          icon={<Languages className="h-5 w-5" />}
          label={t("settings.language")}
          value={LANGUAGE_LABELS[language] ?? i18n.language}
          onClick={() => setIsLanguageOpen(true)}
        />
      </SettingsSection>

      {/* Study Preferences */}
      <SettingsSection label={t("sections.studyPreferences")}>
        <SettingRow
          icon={<Route className="h-5 w-5" />}
          label={t("onboarding:guide.replay")}
          onClick={() => navigate("/onboarding?replay=1")}
        />
        <SettingRow icon={<Bird className="h-5 w-5" />} label={t("ori.title")} failure={failureFor("oriCompanion")}>
          <fieldset disabled={!isLoaded}>
            <legend className="sr-only">{t("ori.title")}</legend>
            {COMPANION_MODES.map((mode) => (
              <label key={mode} className="flex min-h-11 cursor-pointer items-start gap-3 py-2 has-disabled:cursor-default">
                <input
                  type="radio"
                  name="ori-companion"
                  value={mode}
                  checked={companion === mode}
                  aria-describedby={`ori-${mode}`}
                  onChange={() => void saveSetting("oriCompanion", mode, companion, { apply: ori?.setMode })}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-gb-ink"
                />
                <span className="text-sm">
                  <span className="block font-semibold text-gb-ink">{t(`ori.${mode}`)}</span>
                  <span id={`ori-${mode}`} className="block text-gb-mute">
                    {t(`ori.${mode}Desc`)}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
        </SettingRow>
        <SettingRow
          icon={<Target className="h-5 w-5" />}
          label={t("settings.dailyGoal")}
          value={preferences ? t("settings.cards", { count: preferences.dailyGoal }) : undefined}
          disabled={!isLoaded}
          onClick={() => setIsDailyGoalOpen(true)}
        />
        <SettingRow
          icon={<Clock className="h-5 w-5" />}
          label={t("settings.reminderTimes")}
          value={
            preferences?.reminderTimes?.length
              ? t("settings.remindersSet", { count: preferences.reminderTimes.length })
              : preferences ? t("settings.remindersNone") : undefined
          }
          disabled={!isLoaded}
          onClick={() => setIsReminderTimesOpen(true)}
        />
        <SettingRow
          icon={<ArrowUpDown className="h-5 w-5" />}
          label={t("settings.cardSorting")}
          value={
            preferences
              ? t(`sorting.${
                  preferences.cardSortingLogic === "random"
                    ? "random"
                    : preferences.cardSortingLogic === "difficulty"
                      ? "byDifficulty"
                      : "dueFirst"
                }`)
              : undefined
          }
          disabled={!isLoaded}
          onClick={() => setIsCardSortingOpen(true)}
        />
      </SettingsSection>

      {/* Notifications & Feedback */}
      <SettingsSection label={t("sections.notifications")}>
        <SettingRow
          icon={<Bell className="h-5 w-5" />}
          label={t("settings.pushAlerts")}
          failure={failureFor("pushAlerts")}
          rightElement={
            <ToggleSwitch
              checked={preferences?.pushAlerts ?? true}
              label={t("settings.pushAlerts")}
              disabled={!isLoaded}
              onChange={(v) => handlePushToggle(v)}
            />
          }
        />
        <SettingRow
          icon={<Vibrate className="h-5 w-5" />}
          label={t("settings.hapticFeedback")}
          failure={failureFor("hapticFeedback")}
          rightElement={
            <ToggleSwitch
              checked={preferences?.hapticFeedback ?? true}
              label={t("settings.hapticFeedback")}
              disabled={!isLoaded}
              onChange={(v) => void saveSetting("hapticFeedback", v, !v)}
            />
          }
        />
        <SettingRow
          icon={<Volume2 className="h-5 w-5" />}
          label={t("settings.soundFeedback")}
          failure={failureFor("soundFeedback")}
          rightElement={
            <ToggleSwitch
              checked={preferences?.soundFeedback ?? true}
              label={t("settings.soundFeedback")}
              disabled={!isLoaded}
              onChange={(v) => void saveSetting("soundFeedback", v, !v, { apply: (on) => (on ? setCuesEnabled(true) : muteCues()) })}
            />
          }
        />
      </SettingsSection>

      {/* Account */}
      <SettingsSection label={t("sections.account")}>
        <SettingRow
          icon={<Lock className="h-5 w-5" />}
          label={t("settings.changePassword")}
          onClick={() => setIsPasswordOpen(true)}
        />
        <TelemetrySettingRow />
        <SettingRow
          icon={<Download className="h-5 w-5" />}
          label={t("settings.exportData")}
          onClick={() => setIsExportOpen(true)}
        />
        <SettingRow
          icon={<Trash2 className="h-5 w-5" />}
          label={t("settings.deleteAccount")}
          danger
          onClick={() => setIsDeleteOpen(true)}
        />
        <SettingRow
          icon={<LogOut className="h-5 w-5" />}
          label={t("settings.logOut")}
          danger
          onClick={handleLogout}
        />
      </SettingsSection>

      {/* Footer */}
      <div className="mt-8 mb-2 flex flex-col items-center px-5">
        <p className="text-xs text-neutral-600">Versado v{__APP_VERSION__}</p>
        <div className="flex gap-3">
          <Link to="/terms" className="min-w-11 py-3.5 text-center text-xs text-neutral-600 hover:text-neutral-900">{t("footer.terms")}</Link>
          <Link to="/privacy" className="min-w-11 py-3.5 text-center text-xs text-neutral-600 hover:text-neutral-900">{t("footer.privacy")}</Link>
          <a href={`mailto:${PRIVACY_EMAIL}`} className="min-w-11 py-3.5 text-center text-xs text-neutral-600 hover:text-neutral-900">{t("footer.support")}</a>
        </div>
      </div>

      {/* Dialogs. The ones that edit a saved value are mounted on open, so they start from the
          value on screen instead of the default that was there before preferences loaded. */}
      {isDailyGoalOpen && (
        <DailyGoalModal
          isOpen
          onClose={() => setIsDailyGoalOpen(false)}
          currentGoal={preferences?.dailyGoal ?? 50}
          onSaved={(goal) =>
            setPreferences((prev) => (prev ? { ...prev, dailyGoal: goal } : prev))
          }
        />
      )}
      {isThemeColorOpen && (
        <ThemeColorModal
          isOpen
          onClose={() => setIsThemeColorOpen(false)}
          currentColor={preferences?.themeColor ?? "sky"}
          onSaved={(color) =>
            setPreferences((prev) =>
              prev ? { ...prev, themeColor: color } : prev
            )
          }
        />
      )}
      {isCardSortingOpen && (
        <CardSortingModal
          isOpen
          onClose={() => setIsCardSortingOpen(false)}
          currentSorting={preferences?.cardSortingLogic ?? "due_first"}
          onSaved={(sorting) =>
            setPreferences((prev) =>
              prev ? { ...prev, cardSortingLogic: sorting as UserPreferences["cardSortingLogic"] } : prev
            )
          }
        />
      )}
      {isReminderTimesOpen && (
        <ReminderTimesModal
          isOpen
          onClose={() => setIsReminderTimesOpen(false)}
          currentTimes={preferences?.reminderTimes ?? []}
          onSaved={(times) =>
            setPreferences((prev) =>
              prev ? { ...prev, reminderTimes: times } : prev
            )
          }
        />
      )}
      {isCardThemeOpen && (
        <CardThemeModal
          isOpen
          onClose={() => setIsCardThemeOpen(false)}
          currentTheme={preferences?.cardTheme ?? "classic"}
          onSaved={(theme) =>
            setPreferences((prev) =>
              prev ? { ...prev, cardTheme: theme } : prev
            )
          }
        />
      )}
      <ChangePasswordModal
        isOpen={isPasswordOpen}
        onClose={() => setIsPasswordOpen(false)}
      />
      <ExportDataModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
      />
      {isLanguageOpen && (
        <LanguageModal
          isOpen
          onClose={() => setIsLanguageOpen(false)}
          currentLanguage={language}
          onSaved={(lang) =>
            setPreferences((prev) => (prev ? { ...prev, nativeLanguage: lang } : prev))
          }
        />
      )}
      <DeleteAccountModal
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
      />
    </div>
  );
}
