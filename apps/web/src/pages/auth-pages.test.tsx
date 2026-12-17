import { describe, test, expect, beforeAll, beforeEach, afterEach, spyOn, type Mock } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import type { PublicProfile } from "@versado/auth";
import i18n from "@/i18n";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { useAuth } from "@/hooks/useAuth";
import { setSignedIn } from "@/lib/signed-out";
import errors from "@/i18n/locales/en/errors.json";
import { authApi } from "@/lib/auth-api";
import { ApiError, setAccessToken } from "@/lib/api-client";
import en from "@/i18n/locales/en/auth.json";
import de from "@/i18n/locales/de/auth.json";
import es from "@/i18n/locales/es/auth.json";
import fr from "@/i18n/locales/fr/auth.json";
import pt from "@/i18n/locales/pt/auth.json";
import { AuthCallbackPage } from "./AuthCallbackPage";
import { LoginPage } from "./LoginPage";
import { ResetPasswordPage } from "./ResetPasswordPage";
import { VerifyEmailPage } from "./VerifyEmailPage";

const profile: PublicProfile = {
  id: "u1",
  email: "learner@example.com",
  displayName: "Learner",
  avatarUrl: null,
  emailVerified: false,
  tier: "free",
  createdAt: new Date(0),
};
const noSession = () => new ApiError(401, "No refresh token provided", "NO_REFRESH_TOKEN");

type Method = "refresh" | "getMe" | "login" | "logout" | "verifyEmail" | "resendVerification" | "resetPassword" | "getGoogleAuthUrl";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let api: Record<Method, Mock<any>>;

beforeAll(() => i18n.changeLanguage("en"));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setAccessToken(null);
  const ok = { success: true };
  api = {
    refresh: spyOn(authApi, "refresh").mockRejectedValue(noSession()),
    getMe: spyOn(authApi, "getMe").mockResolvedValue(profile),
    login: spyOn(authApi, "login").mockResolvedValue({ accessToken: "a", user: profile }),
    logout: spyOn(authApi, "logout").mockResolvedValue(ok),
    verifyEmail: spyOn(authApi, "verifyEmail").mockResolvedValue(ok),
    resendVerification: spyOn(authApi, "resendVerification").mockResolvedValue(ok),
    resetPassword: spyOn(authApi, "resetPassword").mockResolvedValue(ok),
    getGoogleAuthUrl: spyOn(authApi, "getGoogleAuthUrl").mockRejectedValue(new ApiError(501, "Not configured")),
  };
});

afterEach(() => {
  cleanup();
  for (const spy of Object.values(api)) spy.mockRestore();
});

function open(url: string) {
  const router = createMemoryRouter(
    [
      { path: "/", element: <p>Learn hub</p> },
      { path: "/lesson", element: <ProtectedRoute><LessonStub /></ProtectedRoute> },
      { path: "/auth/login", element: <LoginPage /> },
      { path: "/auth/callback", element: <AuthCallbackPage /> },
      { path: "/auth/verify-email", element: <VerifyEmailPage /> },
      { path: "/auth/reset-password", element: <ResetPasswordPage /> },
      { path: "/auth/forgot-password", element: <p>Ask for a link</p> },
    ],
    { initialEntries: [url] }
  );
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}

function LessonStub() {
  const { search, hash } = useLocation();
  const { logout } = useAuth();
  return <button onClick={() => void logout()}>{`Lesson${search}${hash}`}</button>;
}

const button = (name: string) => screen.findByRole("button", { name });

describe("Google callback", () => {
  test("signs in with the returned token and opens the app", async () => {
    open("/auth/callback#token=abc");
    expect(await screen.findByText("Learn hub")).toBeTruthy();
  });

  test("signs in even when the session cookie was refused", async () => {
    // The restore answers 401 late; it must not undo the sign-in.
    api.refresh.mockImplementation(() => Bun.sleep(20).then(() => Promise.reject(noSession())));
    open("/auth/callback#token=abc");
    await screen.findByText("Learn hub");
    await Bun.sleep(40);
    expect(screen.getByText("Learn hub")).toBeTruthy();
  });

  test("without a token, keeps the reason on screen and offers Google again", async () => {
    open("/auth/callback");
    expect(await screen.findByText(en.callback.reasons.incomplete)).toBeTruthy();
    fireEvent.click(await button(en.callback.retryGoogle));
    expect(await screen.findByText(en.callback.reasons.unavailable)).toBeTruthy();
    expect(api.getGoogleAuthUrl).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: en.callback.useEmail })).toBeTruthy();
  });

  test("tells a cancelled sign-in from an expired one", async () => {
    open("/auth/callback?error=oauth_denied");
    expect(await screen.findByText(en.callback.reasons.cancelled)).toBeTruthy();
    cleanup();
    open("/auth/callback?error=oauth_state_mismatch");
    expect(await screen.findByText(en.callback.reasons.expired)).toBeTruthy();
  });

  test("reopened without a token while signed in, goes to the app", async () => {
    api.refresh.mockResolvedValue({ accessToken: "restored" });
    open("/auth/callback");
    expect(await screen.findByText("Learn hub")).toBeTruthy();
  });

  test("a token the API refuses asks for a new sign-in", async () => {
    api.getMe.mockRejectedValue(new ApiError(401, "Invalid or expired token"));
    open("/auth/callback#token=old");
    expect(await screen.findByText(en.callback.reasons.expired)).toBeTruthy();
  });
});

describe("verify email", () => {
  test("confirms a valid link", async () => {
    open("/auth/verify-email?token=abc");
    expect(await screen.findByText(en.verifyEmail.success)).toBeTruthy();
  });

  test("a link without a token offers a new one", async () => {
    open("/auth/verify-email");
    expect(await screen.findByText(en.verifyEmail.noToken)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(en.login.emailLabel), { target: { value: "me@example.com" } });
    fireEvent.click(await button(en.verifyEmail.resend));
    expect((await screen.findByRole("status")).textContent).toContain("me@example.com");
    expect(api.resendVerification).toHaveBeenCalledWith("me@example.com");
  });

  test("an expired link offers a new one to the signed-in learner's address", async () => {
    api.refresh.mockResolvedValue({ accessToken: "restored" });
    api.verifyEmail.mockRejectedValue(new ApiError(400, "Expired", "INVALID_VERIFICATION_TOKEN"));
    open("/auth/verify-email?token=old");
    await screen.findByText(en.verifyEmail.invalidLink);
    await waitFor(() =>
      expect((screen.getByLabelText(en.login.emailLabel) as HTMLInputElement).value).toBe(profile.email)
    );
  });

  test("an unreachable server is not reported as a bad link", async () => {
    api.verifyEmail.mockRejectedValueOnce(new ApiError(0, "Network request failed", "NETWORK_ERROR"));
    open("/auth/verify-email?token=abc");
    expect(await screen.findByText(en.errors.network)).toBeTruthy();
    fireEvent.click(await button(en.callback.retry));
    expect(await screen.findByText(en.verifyEmail.success)).toBeTruthy();
  });
});

describe("reset password", () => {
  function submit() {
    fireEvent.change(screen.getByLabelText(en.resetPassword.newPasswordLabel), { target: { value: "NewPassword2" } });
    fireEvent.change(screen.getByLabelText(en.resetPassword.confirmPasswordLabel), { target: { value: "NewPassword2" } });
    fireEvent.click(screen.getByRole("button", { name: en.resetPassword.resetPassword }));
  }

  test("a token that expires on submit offers the same recovery as an invalid link", async () => {
    open("/auth/reset-password");
    const invalidLink = (await screen.findByRole("alert")).innerHTML;
    cleanup();

    api.resetPassword.mockRejectedValue(new ApiError(400, "Expired", "INVALID_RESET_TOKEN"));
    open("/auth/reset-password?token=old");
    submit();
    expect((await screen.findByRole("alert")).innerHTML).toBe(invalidLink);
    expect(screen.getByRole("link", { name: en.resetPassword.requestNewLink }).getAttribute("href")).toBe(
      "/auth/forgot-password"
    );
  });

  test("succeeding ends the session open in this window", async () => {
    api.refresh.mockResolvedValue({ accessToken: "restored" });
    open("/auth/reset-password?token=abc");
    await waitFor(() => expect(api.getMe).toHaveBeenCalled());
    await Bun.sleep(10);
    submit();
    expect(await screen.findByText(en.resetPassword.success)).toBeTruthy();
    expect(api.logout).toHaveBeenCalledTimes(1);
  });
});

async function submitLogin() {
  fireEvent.change(await screen.findByLabelText(en.login.emailLabel), { target: { value: "me@example.com" } });
  fireEvent.change(screen.getByPlaceholderText(en.login.passwordPlaceholder), { target: { value: "Password1" } });
  fireEvent.click(screen.getByRole("button", { name: en.login.signIn }));
}

describe("a page that needs an account", () => {
  // Not retried with a delay, so the tests stay fast; the app treats it like any answer that is not a rejection.
  const outage = () => new ApiError(400, "Unreachable");

  test("opens after signing in, exactly as it was asked for", async () => {
    open("/lesson?mode=practice#two");
    await submitLogin();
    expect(await button("Lesson?mode=practice#two")).toBeTruthy();
  });

  test("opens after signing in with Google", async () => {
    api.getGoogleAuthUrl.mockResolvedValue({ url: "#google" });
    open("/lesson");
    fireEvent.click(await button(en.login.google));
    await waitFor(() => expect(api.getGoogleAuthUrl).toHaveBeenCalled());
    cleanup();
    open("/auth/callback#token=abc");
    expect(await button("Lesson")).toBeTruthy();
    // The way back is used once.
    cleanup();
    open("/auth/callback#token=abc");
    expect(await screen.findByText("Learn hub")).toBeTruthy();
  });

  test("is not handed to whoever signs in after a sign-out", async () => {
    api.refresh.mockResolvedValue({ accessToken: "restored" });
    open("/lesson");
    fireEvent.click(await button("Lesson"));
    await submitLogin();
    expect(await screen.findByText("Learn hub")).toBeTruthy();
  });

  test("with a saved session and no connection, waits for it instead of asking to sign in", async () => {
    setSignedIn(true);
    api.refresh.mockRejectedValue(outage());
    open("/lesson");
    fireEvent.click(await button(errors.offline.retry));
    expect(await screen.findByText(errors.offline.failed)).toBeTruthy();
    expect(screen.queryByLabelText(en.login.emailLabel)).toBeNull();

    api.refresh.mockResolvedValue({ accessToken: "restored" });
    fireEvent.click(await button(errors.offline.retry));
    expect(await button("Lesson")).toBeTruthy();
  });

  test("asks for sign-in once the server says the session is over", async () => {
    setSignedIn(true);
    api.refresh.mockRejectedValueOnce(outage());
    open("/lesson");
    fireEvent.click(await button(errors.offline.retry));
    await submitLogin();
    expect(await button("Lesson")).toBeTruthy();
  });

  test("asks a device that was never signed in, connection or not", async () => {
    api.refresh.mockRejectedValue(outage());
    open("/lesson");
    expect(await screen.findByLabelText(en.login.emailLabel)).toBeTruthy();
  });
});

describe("login", () => {
  const submit = submitLogin;

  test("opens the app", async () => {
    open("/auth/login");
    await submit();
    expect(await screen.findByText("Learn hub")).toBeTruthy();
  });

  test("says what was wrong", async () => {
    api.login.mockRejectedValue(new ApiError(401, "Invalid email or password", "INVALID_CREDENTIALS"));
    open("/auth/login");
    await submit();
    expect((await screen.findByRole("alert")).textContent).toBe(en.errors.invalidCredentials);
  });

  test("is skipped while signed in, e.g. after Android's back button", async () => {
    api.refresh.mockResolvedValue({ accessToken: "restored" });
    open("/auth/login");
    expect(await screen.findByText("Learn hub")).toBeTruthy();
  });
});

test("every language has the same account texts", () => {
  const keys = (value: object, prefix = ""): string[] =>
    Object.entries(value).flatMap(([key, v]) => (typeof v === "object" ? keys(v, `${prefix}${key}.`) : `${prefix}${key}`));
  for (const locale of [de, es, fr, pt]) expect(keys(locale)).toEqual(keys(en));
});
