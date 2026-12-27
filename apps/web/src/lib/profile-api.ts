import type { PublicProfile } from "@versado/auth";
import type { CompanionMode } from "@/components/ori";
import { apiClient } from "./api-client";
import type { MotionPreference } from "./motion";
import { trackEvent } from "./telemetry";

export interface UserPreferences {
  darkMode: boolean;
  themePreference?: "light" | "dark" | "system";
  themeColor: string;
  dailyGoal: number;
  reminderTimes: string[];
  cardSortingLogic: "due_first" | "random" | "difficulty";
  cardTheme: string;
  pushAlerts: boolean;
  favoriteDeckIds: string[];
  onboardingCompleted?: boolean;
  nativeLanguage?: string;
  hapticFeedback: boolean;
  soundFeedback: boolean;
  /** Absent until they choose, which means the device decides. */
  motion?: MotionPreference;
  /** How much of Ori the learner wants; absent until they choose, which means full. */
  oriCompanion?: CompanionMode;
  activeTrackId?: string;
  activeLearningTrackId?: string;
}

export const profileApi = {
  update(data: { displayName?: string; avatarUrl?: string | null }) {
    return apiClient<PublicProfile>("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },

  changePassword(data: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) {
    return apiClient<{ success: boolean }>("/api/profile/change-password", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  getPreferences() {
    return apiClient<UserPreferences>("/api/profile/preferences");
  },

  updatePreferences(data: Partial<UserPreferences>) {
    return apiClient<UserPreferences>("/api/profile/preferences", {
      method: "PATCH",
      body: JSON.stringify(data),
    }).then((prefs) => {
      if (data.activeLearningTrackId) trackEvent({ name: "track_selected", trackId: data.activeLearningTrackId });
      return prefs;
    });
  },

  deleteAccount() {
    return apiClient<{ success: boolean }>("/api/profile", {
      method: "DELETE",
    });
  },
};
