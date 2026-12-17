import { describe, test, expect, beforeEach, afterEach, spyOn, type Mock } from "bun:test";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import type { PublicProfile } from "@versado/auth";
import { AuthProvider } from "./AuthContext";
import { useAuth } from "@/hooks/useAuth";
import { authApi } from "@/lib/auth-api";
import { ApiError, getAccessToken, setAccessToken } from "@/lib/api-client";
import { isLogoutPending, setLogoutPending, wasSignedIn } from "@/lib/signed-out";

const profile: PublicProfile = {
  id: "u1",
  email: "learner@example.com",
  displayName: "Learner",
  avatarUrl: null,
  emailVerified: true,
  tier: "free",
  createdAt: new Date(0),
};
const rejected = () => new ApiError(401, "Invalid or expired refresh token", "INVALID_REFRESH");
// 400 is neither a rejected session nor retried with a delay, so tests stay fast.
const outage = () => new ApiError(400, "Unreachable");

let auth: ReturnType<typeof useAuth>;
function Probe() {
  auth = useAuth();
  return null;
}
const mount = () => render(<AuthProvider><Probe /></AuthProvider>);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let api: Record<"refresh" | "getMe" | "logout" | "login", Mock<any>>;

beforeEach(() => {
  localStorage.clear();
  setAccessToken(null);
  api = {
    refresh: spyOn(authApi, "refresh").mockResolvedValue({ accessToken: "restored" }),
    getMe: spyOn(authApi, "getMe").mockResolvedValue(profile),
    logout: spyOn(authApi, "logout").mockResolvedValue({ success: true }),
    login: spyOn(authApi, "login").mockResolvedValue({ accessToken: "fresh", user: profile }),
  };
});

afterEach(() => {
  cleanup();
  for (const spy of Object.values(api)) spy.mockRestore();
});

describe("reopening the app", () => {
  test("remembers whether this device was signed in, through an outage but not past a rejection", async () => {
    mount();
    await waitFor(() => expect(auth.isAuthenticated).toBe(true));
    expect(wasSignedIn()).toBe(true);
    cleanup();

    api.refresh.mockRejectedValue(outage());
    mount();
    await waitFor(() => expect(auth.isLoading).toBe(false));
    expect(wasSignedIn()).toBe(true);
    cleanup();

    api.refresh.mockRejectedValue(rejected());
    mount();
    await waitFor(() => expect(auth.isLoading).toBe(false));
    expect(wasSignedIn()).toBe(false);
  });

  test("restores the session from the refresh cookie", async () => {
    mount();
    await waitFor(() => expect(auth.isAuthenticated).toBe(true));
    expect(getAccessToken()).toBe("restored");
    expect(auth.isLoading).toBe(false);
  });

  test("without a session, ends up signed out", async () => {
    api.refresh.mockRejectedValue(rejected());
    mount();
    await waitFor(() => expect(auth.isLoading).toBe(false));
    expect(auth.isAuthenticated).toBe(false);
  });

  test("restores the session once the connection is back", async () => {
    api.refresh.mockRejectedValueOnce(outage());
    mount();
    await waitFor(() => expect(auth.isLoading).toBe(false));
    expect(auth.isAuthenticated).toBe(false);

    act(() => void window.dispatchEvent(new Event("online")));
    await waitFor(() => expect(auth.isAuthenticated).toBe(true));
  });

  test("does not ask again when the server said there is no session", async () => {
    api.refresh.mockRejectedValue(rejected());
    mount();
    await waitFor(() => expect(auth.isLoading).toBe(false));
    act(() => void window.dispatchEvent(new Event("online")));
    expect(api.refresh).toHaveBeenCalledTimes(1);
  });
});

describe("logout", () => {
  test("ends the session and drops answers cached for this learner", async () => {
    mount();
    await waitFor(() => expect(auth.isAuthenticated).toBe(true));
    localStorage.setItem("versado:dashboard-stats", "{}");

    await act(() => auth.logout());
    expect(auth.isAuthenticated).toBe(false);
    expect(getAccessToken()).toBeNull();
    expect(localStorage.getItem("versado:dashboard-stats")).toBeNull();
    expect(isLogoutPending()).toBe(false);
  });

  test("made offline, is finished on the next start instead of signing back in", async () => {
    const view = mount();
    await waitFor(() => expect(auth.isAuthenticated).toBe(true));
    api.logout.mockRejectedValueOnce(new ApiError(0, "Network request failed", "NETWORK_ERROR"));
    await act(() => auth.logout());
    expect(auth.isAuthenticated).toBe(false);
    expect(isLogoutPending()).toBe(true);

    view.unmount();
    api.refresh.mockClear();
    mount();
    await waitFor(() => expect(isLogoutPending()).toBe(false));
    expect(api.refresh).not.toHaveBeenCalled();
    expect(api.logout).toHaveBeenCalledTimes(2);
    expect(auth.isAuthenticated).toBe(false);
  });

  test("a sign-in waits for an unfinished logout, whose reply would delete its cookie", async () => {
    setLogoutPending(true);
    let finishLogout!: (value: { success: boolean }) => void;
    api.logout.mockReturnValue(new Promise((resolve) => (finishLogout = resolve)));
    mount();

    let signIn!: Promise<void>;
    act(() => void (signIn = auth.login("learner@example.com", "Password1")));
    await act(() => Bun.sleep(5));
    expect(api.login).not.toHaveBeenCalled();

    await act(async () => {
      finishLogout({ success: true });
      await signIn;
    });
    expect(auth.isAuthenticated).toBe(true);
    expect(isLogoutPending()).toBe(false);
  });

  test("a failed sign-in does not bring back the session that was logged out", async () => {
    setLogoutPending(true);
    api.logout.mockRejectedValue(new ApiError(0, "Network request failed", "NETWORK_ERROR"));
    api.login.mockRejectedValue(new ApiError(401, "Invalid", "INVALID_CREDENTIALS"));
    mount();
    await act(() => auth.login("learner@example.com", "nope").catch(() => {}));
    expect(isLogoutPending()).toBe(true);
  });
});

test("coming back from verifying the email elsewhere updates the profile", async () => {
  api.getMe.mockResolvedValueOnce({ ...profile, emailVerified: false });
  mount();
  await waitFor(() => expect(auth.user?.emailVerified).toBe(false));
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  await waitFor(() => expect(auth.user?.emailVerified).toBe(true));
});
