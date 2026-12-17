import {
  createContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";
import type { PublicProfile } from "@versado/auth";
import { ACCESS_TOKEN_EXPIRY } from "@versado/auth";
import { authApi } from "@/lib/auth-api";
import { ApiError, setAccessToken, setUnauthorizedHandler } from "@/lib/api-client";
import { withRetry } from "@/lib/retry";
import { clearCachedUserData, isLogoutPending, setLogoutPending, setSignedIn } from "@/lib/signed-out";

export interface AuthContextValue {
  user: PublicProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithToken: (accessToken: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    displayName: string,
    acceptedTerms: true,
    turnstileToken?: string
  ) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

/** Only an explicit rejection ends a session; outages and rate limits do not. */
function sessionRejected(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 401 || err.status === 403);
}

/** Renew the access token this long before it expires. */
const REFRESH_LEAD_MS = 60_000;
/** After a failed renewal that did not end the session, try again after this long. */
const RETRY_REFRESH_MS = 30_000;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** When the current access token was issued (ms), to renew after the app was asleep. */
  const issuedAtRef = useRef(0);
  /**
   * Bumped by every explicit sign-in / sign-out. Async work started under an older epoch
   * (the start-up session restore, a background renewal) must not overwrite what the
   * user just did — e.g. a late 401 from the restore logging out a fresh login.
   */
  const epochRef = useRef(0);
  const userRef = useRef<PublicProfile | null>(null);
  userRef.current = user;
  /** The server could not be reached at start-up, so whether there is a session is unknown. */
  const restoreFailedRef = useRef(false);
  /** A logout being completed in the background; a new sign-in must wait for it. */
  const logoutRef = useRef<Promise<void>>(Promise.resolve());

  const clearRefreshTimer = useCallback(() => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
  }, []);

  const endSession = useCallback(() => {
    clearRefreshTimer();
    setAccessToken(null);
    setUser(null);
    setSignedIn(false);
    clearCachedUserData();
  }, [clearRefreshTimer]);

  const acceptToken = useCallback((token: string) => {
    setAccessToken(token);
    issuedAtRef.current = Date.now();
  }, []);

  /**
   * Renew the access token now. Returns the new token, or null when the session is over
   * (in which case the user is signed out). Transient failures keep the session and are
   * retried on a timer.
   */
  const renewSession = useCallback(async (): Promise<string | null> => {
    if (isLogoutPending()) return null;
    const epoch = epochRef.current;
    try {
      const { accessToken } = await withRetry(() => authApi.refresh());
      if (epoch !== epochRef.current) return null;
      acceptToken(accessToken);
      scheduleRefreshRef.current(ACCESS_TOKEN_EXPIRY * 1000 - REFRESH_LEAD_MS);
      return accessToken;
    } catch (err) {
      if (epoch !== epochRef.current) return null;
      if (sessionRejected(err)) {
        endSession();
      } else {
        scheduleRefreshRef.current(RETRY_REFRESH_MS);
      }
      return null;
    }
  }, [acceptToken, endSession]);

  const scheduleRefreshRef = useRef<(inMs: number) => void>(() => {});
  scheduleRefreshRef.current = (inMs: number) => {
    clearRefreshTimer();
    refreshTimerRef.current = setTimeout(() => {
      void renewSession();
    }, Math.max(0, inMs));
  };

  const startSession = useCallback(
    (accessToken: string, profile: PublicProfile) => {
      acceptToken(accessToken);
      setUser(profile);
      setIsLoading(false);
      setSignedIn(true);
      setLogoutPending(false); // The new session's cookie replaced the old one.
      restoreFailedRef.current = false;
      scheduleRefreshRef.current(ACCESS_TOKEN_EXPIRY * 1000 - REFRESH_LEAD_MS);
    },
    [acceptToken]
  );

  /** Tell the API to end the session, keeping a mark until it has. */
  const sendLogout = useCallback((): Promise<void> => {
    setLogoutPending(true);
    logoutRef.current = authApi.logout().then(
      () => setLogoutPending(false),
      () => {} // Out of reach: finished on the next start.
    );
    return logoutRef.current;
  }, []);

  /** Before any sign-in: a logout still under way would delete the new session's cookie. */
  const beginSignIn = useCallback(async (): Promise<number> => {
    const epoch = ++epochRef.current;
    await logoutRef.current;
    return epoch;
  }, []);

  // Restore the session on mount, and again when the connection returns if it was down.
  useEffect(() => {
    let cancelled = false;

    async function tryRestore() {
      // The Google callback page signs in from its own effect, which runs before this one.
      // Its token is the newest; a restore could only fail and undo it.
      if (epochRef.current > 0) return;
      const stale = () => cancelled || epochRef.current > 0;
      restoreFailedRef.current = false;

      if (isLogoutPending()) {
        setIsLoading(false);
        await sendLogout();
        return;
      }

      try {
        const { accessToken } = await withRetry(() => authApi.refresh());
        if (stale()) return;
        acceptToken(accessToken);
        const profile = await withRetry(() => authApi.getMe());
        if (stale()) return;
        startSession(accessToken, profile);
      } catch (err) {
        if (stale()) return;
        // Signed out for now either way, but only a rejection means there is no session.
        setAccessToken(null);
        setUser(null);
        if (sessionRejected(err)) {
          setSignedIn(false);
          clearCachedUserData();
        } else restoreFailedRef.current = true;
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    function retryRestore() {
      if (document.visibilityState === "visible" && restoreFailedRef.current) void tryRestore();
    }

    void tryRestore();
    window.addEventListener("online", retryRestore);
    document.addEventListener("visibilitychange", retryRestore);
    return () => {
      cancelled = true;
      clearRefreshTimer();
      window.removeEventListener("online", retryRestore);
      document.removeEventListener("visibilitychange", retryRestore);
    };
  }, [acceptToken, startSession, sendLogout, clearRefreshTimer]);

  // Any API call that comes back 401 (token expired while the app slept, timer throttled)
  // renews the session once and is retried by the client.
  useEffect(() => {
    setUnauthorizedHandler(() => (userRef.current ? renewSession() : Promise.resolve(null)));
    return () => setUnauthorizedHandler(null);
  }, [renewSession]);

  // Phones pause timers in the background: renew on return if the token is about to lapse.
  // The learner may also be back from verifying their email in another app.
  useEffect(() => {
    async function onVisible() {
      if (document.visibilityState !== "visible" || !userRef.current) return;
      const epoch = epochRef.current;
      const age = Date.now() - issuedAtRef.current;
      if (age > ACCESS_TOKEN_EXPIRY * 1000 - REFRESH_LEAD_MS * 2) await renewSession();
      if (!userRef.current || userRef.current.emailVerified || epoch !== epochRef.current) return;
      const profile = await authApi.getMe().catch(() => null);
      if (profile && epoch === epochRef.current) setUser(profile);
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [renewSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const epoch = await beginSignIn();
      const { accessToken, user: profile } = await authApi.login(email, password);
      if (epoch !== epochRef.current) return;
      startSession(accessToken, profile);
    },
    [startSession, beginSignIn]
  );

  const loginWithToken = useCallback(
    async (accessToken: string) => {
      const epoch = await beginSignIn();
      setLogoutPending(false); // Google's redirect already set the new session's cookie.
      acceptToken(accessToken);
      try {
        const profile = await withRetry(() => authApi.getMe());
        if (epoch !== epochRef.current) return;
        startSession(accessToken, profile);
      } catch (err) {
        if (epoch === epochRef.current) {
          setAccessToken(null);
          setIsLoading(false);
        }
        throw err;
      }
    },
    [acceptToken, startSession, beginSignIn]
  );

  const register = useCallback(
    async (email: string, password: string, displayName: string, acceptedTerms: true, turnstileToken?: string) => {
      const epoch = await beginSignIn();
      const { accessToken, user: profile } = await authApi.register(
        email,
        password,
        displayName,
        acceptedTerms,
        turnstileToken
      );
      if (epoch !== epochRef.current) return;
      startSession(accessToken, profile);
    },
    [startSession, beginSignIn]
  );

  const refreshUser = useCallback(async () => {
    const epoch = epochRef.current;
    try {
      const token = await renewSession();
      if (!token || epoch !== epochRef.current) return;
      const profile = await authApi.getMe();
      if (epoch !== epochRef.current) return;
      setUser(profile);
    } catch {
      // ignore: the session state is handled by renewSession
    }
  }, [renewSession]);

  const logout = useCallback(async () => {
    ++epochRef.current;
    clearRefreshTimer();
    await sendLogout();
    endSession();
  }, [clearRefreshTimer, sendLogout, endSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: user !== null,
        isLoading,
        login,
        loginWithToken,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
