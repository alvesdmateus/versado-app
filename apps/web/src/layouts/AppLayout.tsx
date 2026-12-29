import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Layers, Repeat2, Spline, UserRound, type LucideIcon } from "lucide-react";
import { cn } from "@versado/ui";
import { SyncStatusIndicator } from "@/components/shared/SyncStatusIndicator";
import { UpdatePrompt } from "@/components/shared/UpdatePrompt";
import { OfflineBanner } from "@/components/shared/OfflineBanner";
import { EmailVerificationBanner } from "@/components/shared/EmailVerificationBanner";
import { TelemetryConsentPrompt } from "@/components/telemetry/TelemetryConsent";
import { useAuth } from "@/hooks/useAuth";
import { useTrack } from "@/hooks/useTrack";
import { useOnResume } from "@/hooks/useOnResume";
import { useWideScreen } from "@/hooks/useWideScreen";
import { useTheme, type ThemePreference } from "@/contexts/ThemeContext";
import { profileApi } from "@/lib/profile-api";
import { learningApi } from "@/lib/learning-api";
import { motionPreference, setMotionPreference } from "@/lib/motion";
import { endFirstRun, useFirstRun } from "@/lib/first-run";
import { TIER_LIMITS } from "@/lib/feature-limits";
import type { UserTier } from "@versado/core/entities";
import i18n from "@/i18n";

/** What the layout offers its pages through the router outlet. */
export interface AppLayoutContext {
  /** Re-read the due-check count from the server (after a check is saved). */
  refreshDue: () => void;
}

type NavKey = "learn" | "review" | "flashcards" | "profile";

const FLASHCARD_PATHS = ["/flashcards", "/decks", "/discover", "/community", "/history", "/stats", "/billing", "/fluent"];

function getActiveKey(pathname: string): NavKey {
  if (pathname.startsWith("/review")) return "review";
  if (pathname.startsWith("/profile")) return "profile";
  if (FLASHCARD_PATHS.some((p) => pathname.startsWith(p))) return "flashcards";
  return "learn";
}

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { initFromPreferences } = useTrack();
  const { setDarkMode, setThemePreference } = useTheme();
  const { t } = useTranslation(["common", "learn"]);
  const hasSyncedPrefs = useRef(false);
  const [dueCount, setDueCount] = useState(0);

  const showSync = user?.tier && TIER_LIMITS[user.tier as UserTier]?.canUseOffline;

  useEffect(() => {
    if (!user || hasSyncedPrefs.current) return;
    hasSyncedPrefs.current = true;
    const motionBefore = motionPreference();
    profileApi
      .getPreferences()
      .then((prefs) => {
        // Apply only a theme the user actually chose. `darkMode: false` is the stored default
        // for every account, so treating it as a choice forced Light on phones set to dark.
        if (prefs.themePreference) {
          setThemePreference(prefs.themePreference as ThemePreference);
        } else if (prefs.darkMode === true) {
          setDarkMode(true);
        }
        // Belongs to the account, so one without it goes back to the device, whoever used this browser before.
        // A switch turned while the answer was on its way is newer than the answer.
        if (motionPreference() === motionBefore) setMotionPreference(prefs.motion ?? "system");
        if (prefs.nativeLanguage && prefs.nativeLanguage !== i18n.language) {
          i18n.changeLanguage(prefs.nativeLanguage);
        }
        // Legacy flashcard tracks are folded into "custom".
        initFromPreferences("custom");
        if (!prefs.activeLearningTrackId && !prefs.onboardingCompleted) {
          navigate("/onboarding", { replace: true });
        }
      })
      .catch(() => {});
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // The due-check count always comes from the server: when moving between tabs, when the app wakes
  // up, and when the review page has a check confirmed. Only the latest answer counts.
  const dueRequest = useRef(0);
  const refreshDue = () => {
    if (!user) return;
    const id = ++dueRequest.current;
    learningApi
      .listDueReviews()
      .then((r) => id === dueRequest.current && setDueCount(r.length))
      .catch(() => {});
  };
  useEffect(refreshDue, [user?.id, location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useOnResume(refreshDue);

  const active = getActiveKey(location.pathname);
  const firstRun = useFirstRun(user?.id);
  const wide = useWideScreen();

  // The first run ends once a lesson is completed, or when the learner opens flashcards on purpose.
  useEffect(() => {
    if (!firstRun) return;
    if (active === "flashcards") {
      endFirstRun();
      return;
    }
    learningApi
      .listTracks()
      .then((tracks) => tracks.some((track) => track.completedCount > 0) && endFirstRun())
      .catch(() => {});
  }, [firstRun, active]);

  const items: { key: NavKey; label: string; href: string; icon: LucideIcon; badge?: number }[] = [
    { key: "learn", label: t("learn:nav.learn"), href: "/", icon: Spline },
    { key: "review", label: t("learn:nav.review"), href: "/review", icon: Repeat2, badge: dueCount },
    // A new learner finds flashcards as a quiet link on the Learn hub; the tab joins after their first lesson.
    ...(firstRun ? [] : [{ key: "flashcards" as const, label: t("learn:nav.flashcards"), href: "/flashcards", icon: Layers }]),
    { key: "profile", label: t("common:nav.profile"), href: "/profile", icon: UserRound },
  ];

  // Drawn at the side it comes first for the keyboard too; as a bottom bar it comes last.
  const nav = (
    <nav
      aria-label={t("learn:nav.label")}
      data-tab-bar={wide ? undefined : ""}
      className={cn(
        "gb-surface fixed z-50 border-gb-seam bg-gb-panel",
        wide
          ? "inset-y-0 left-0 overflow-y-auto border-r pl-[env(safe-area-inset-left)]"
          : "inset-x-0 bottom-0 border-t pb-[env(safe-area-inset-bottom)]"
      )}
    >
      <ul className={wide ? "flex w-22 flex-col gap-1 px-1 pt-2" : "mx-auto flex h-16 max-w-md"}>
        {items.map(({ key, label, href, icon: Icon, badge }) => {
          const on = key === active;
          return (
            <li key={key} className={wide ? "h-16" : "flex-1"}>
              <button
                type="button"
                onClick={() => navigate(href)}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative flex h-full w-full flex-col items-center justify-center gap-1 text-2xs transition-colors",
                  on ? "font-bold text-gb-ink" : "font-semibold text-gb-mute hover:text-gb-ink"
                )}
              >
                <Icon className="h-[22px] w-[22px]" strokeWidth={on ? 2.4 : 1.9} aria-hidden />
                <span>{label}</span>
                {/* The active tab is marked by a solid peg, like the current lesson on a chapter path */}
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-1.5 h-1.5 w-1.5 rounded-full transition-opacity",
                    on ? "bg-gb-ink opacity-100" : "opacity-0"
                  )}
                />
                {badge ? (
                  <span className="absolute right-[calc(50%-22px)] top-2 min-w-[18px] rounded-full border-2 border-gb-panel bg-band-blue px-1 text-2xs font-bold text-gb-panel tabular-nums">
                    {badge}
                    <span className="sr-only"> {t("learn:nav.due")}</span>
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );

  return (
    <div
      className={cn(
        "min-h-screen bg-gb-ground",
        // What a page pinning something to the bottom has to stay above.
        wide
          ? "pl-[calc(5.5rem+env(safe-area-inset-left))] [--tab-bar:env(safe-area-inset-bottom)]"
          : "[--tab-bar:calc(4rem+env(safe-area-inset-bottom))]"
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-gb-panel focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-gb-ink"
      >
        {t("common:skipToContent")}
      </a>
      {wide && nav}
      <UpdatePrompt />
      <OfflineBanner />
      {/* Verification is never required to learn, so it waits until the first lesson is done. */}
      {!firstRun && <EmailVerificationBanner />}
      {/* Asked during the first run too: whoever leaves the first lesson is who we need to hear from. */}
      <TelemetryConsentPrompt />
      {showSync && active === "flashcards" && (
        <div className="flex justify-end px-4 pt-2">
          <SyncStatusIndicator />
        </div>
      )}
      <main id="main-content" className={wide ? undefined : "pb-20"}>
        <Outlet context={{ refreshDue } satisfies AppLayoutContext} />
      </main>
      {!wide && nav}
    </div>
  );
}
