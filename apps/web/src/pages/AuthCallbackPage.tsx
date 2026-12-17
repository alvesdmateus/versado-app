import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, type Location } from "react-router";
import { useTranslation } from "react-i18next";
import { Loader2, XCircle } from "lucide-react";
import { Button } from "@versado/ui";
import { useAuth } from "@/hooks/useAuth";
import { useGoogleSignIn } from "@/hooks/useGoogleSignIn";
import { isTransient } from "@/lib/retry";
import { keepReturnPath, keptReturnPath } from "@/lib/return-path";

type Failure = "cancelled" | "expired" | "unavailable" | "unreachable" | "incomplete";

/** Reasons the API puts in ?error=; anything else is "incomplete". */
const API_REASONS: Record<string, Failure> = {
  oauth_denied: "cancelled",
  oauth_state_mismatch: "expired",
  oauth_not_configured: "unavailable",
};

function readReturn({ search, hash }: Location): { token: string | null; failure: Failure | null } {
  const error = new URLSearchParams(search).get("error");
  if (error) return { token: null, failure: API_REASONS[error] ?? "incomplete" };
  const token = new URLSearchParams(hash.slice(1)).get("token");
  return { token, failure: token ? null : "incomplete" };
}

/** Where Google sign-in returns to. A failure stays on screen with a way to try again. */
export function AuthCallbackPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { loginWithToken, isAuthenticated, isLoading } = useAuth();
  const google = useGoogleSignIn();
  const { t } = useTranslation("auth");
  const [{ token, failure: returnedFailure }] = useState(() => readReturn(location));
  const [failure, setFailure] = useState(returnedFailure);
  const startedRef = useRef(false);

  const finish = useCallback(async () => {
    if (!token) return;
    setFailure(null);
    try {
      await loginWithToken(token);
      navigate(keptReturnPath(), { replace: true });
      keepReturnPath("/"); // Used once.
    } catch (err) {
      setFailure(isTransient(err) ? "unreachable" : "expired");
    }
  }, [token, loginWithToken, navigate]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void finish();
  }, [finish]);

  async function retry() {
    // Google already said yes; only our own server was out of reach.
    if (failure === "unreachable") return finish();
    if (!(await google.start(keptReturnPath()))) setFailure("unavailable");
  }

  // Reopened on this address after signing in, e.g. from Android's recent apps.
  if (!token && isAuthenticated) return <Navigate to="/" replace />;

  // With no token and no reason, a restored session may still make this page unnecessary.
  if (!failure || (!token && failure === "incomplete" && isLoading)) {
    return (
      <div role="status" className="flex flex-col items-center py-8 text-center">
        <Loader2 aria-hidden className="mb-4 h-10 w-10 animate-spin text-primary-500 motion-reduce:animate-none" />
        <p className="text-sm text-neutral-600">{t("callback.signingIn")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-error-50">
        <XCircle aria-hidden className="h-8 w-8 text-error-500" />
      </div>
      <div role="alert">
        <h1 className="text-2xl font-bold text-neutral-900">{t("callback.failed")}</h1>
        <p className="mt-2 text-sm text-neutral-600">{t(`callback.reasons.${failure}`)}</p>
      </div>
      <Button
        variant="primary"
        size="lg"
        fullWidth
        className="mt-6"
        onClick={() => void retry()}
        disabled={google.isLeaving}
      >
        {google.isLeaving
          ? t("login.redirecting")
          : failure === "unreachable"
            ? t("callback.retry")
            : t("callback.retryGoogle")}
      </Button>
      <Link
        to="/auth/login"
        replace
        className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary-600 hover:text-primary-700"
      >
        {t("callback.useEmail")}
      </Link>
    </div>
  );
}
