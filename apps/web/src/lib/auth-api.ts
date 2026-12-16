import type { AuthResponse, RefreshResponse, PublicProfile } from "@versado/auth";
import { apiClient, getAccessToken } from "./api-client";
import { endTelemetrySession, trackEvent } from "./telemetry";

/**
 * Google creates the account on the server and returns here with a token, so a new account shows
 * as one created moments before its token was issued. Both times are the server's clock.
 */
function isNewGoogleAccount(profile: PublicProfile): boolean {
  if (window.location.pathname !== "/auth/callback") return false;
  try {
    const payload = getAccessToken()!.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/");
    const { iat } = JSON.parse(atob(payload)) as { iat: number };
    return iat * 1000 - new Date(profile.createdAt).getTime() < 60_000;
  } catch {
    return false;
  }
}

let inFlightRefresh: Promise<RefreshResponse> | null = null;

export const authApi = {
  login(email: string, password: string) {
    return apiClient<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  register(email: string, password: string, displayName: string, acceptedTerms: true, turnstileToken?: string) {
    return apiClient<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, displayName, acceptedTerms, turnstileToken }),
    }).then((auth) => {
      trackEvent({ name: "sign_up", method: "email" });
      return auth;
    });
  },

  // Refresh tokens rotate on every use, so concurrent calls (StrictMode double
  // effects, timer + refreshUser) must share one request; a second request would
  // present the already-rotated token, get 401 and log the user out.
  refresh() {
    inFlightRefresh ??= apiClient<RefreshResponse>("/auth/refresh", {
      method: "POST",
    }).finally(() => {
      inFlightRefresh = null;
    });
    return inFlightRefresh;
  },

  /** Gives up after a few seconds: signing out must not hang on a slow connection. */
  logout() {
    endTelemetrySession();
    return apiClient<{ success: boolean }>("/auth/logout", {
      method: "POST",
      signal: AbortSignal.timeout(5_000),
    });
  },

  getMe() {
    return apiClient<PublicProfile>("/auth/me").then((profile) => {
      if (isNewGoogleAccount(profile)) trackEvent({ name: "sign_up", method: "google" });
      return profile;
    });
  },

  forgotPassword(email: string, turnstileToken?: string) {
    return apiClient<{ success: boolean }>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email, turnstileToken }),
    });
  },

  resetPassword(token: string, newPassword: string, confirmPassword: string) {
    return apiClient<{ success: boolean }>("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, newPassword, confirmPassword }),
    });
  },

  verifyEmail(token: string) {
    return apiClient<{ success: boolean }>("/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  },

  resendVerification(email: string) {
    return apiClient<{ success: boolean }>("/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  },

  getGoogleAuthUrl() {
    return apiClient<{ url: string }>("/auth/google");
  },
};
