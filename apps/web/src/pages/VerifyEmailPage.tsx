import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { CheckCircle, XCircle, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, Logo } from "@versado/ui";
import { authApi } from "@/lib/auth-api";
import { isTransient } from "@/lib/retry";
import { useAuth } from "@/hooks/useAuth";
import { ResendVerificationForm } from "@/components/auth/ResendVerificationForm";

type Status = "verifying" | "success" | "missing" | "invalid" | "unreachable";

export function VerifyEmailPage() {
  const { t } = useTranslation("auth");
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const { user, refreshUser } = useAuth();
  const [result, setResult] = useState<Status>(token ? "verifying" : "missing");

  const verify = useCallback(async () => {
    if (!token) return;
    setResult("verifying");
    try {
      await authApi.verifyEmail(token);
      setResult("success");
      refreshUser().catch(() => {});
    } catch (err) {
      setResult(isTransient(err) ? "unreachable" : "invalid");
    }
  }, [token, refreshUser]);

  useEffect(() => {
    void verify();
  }, [verify]);

  // An old link for an account that is verified by now needs nothing from the learner.
  const status =
    user?.emailVerified && (result === "missing" || result === "invalid") ? "success" : result;

  return (
    <div className="flex flex-col items-center text-center">
      <Logo size="lg" className="mb-4" />

      {status === "verifying" && (
        <div role="status" className="flex flex-col items-center">
          <Loader2 aria-hidden className="mb-4 h-10 w-10 animate-spin text-primary-500 motion-reduce:animate-none" />
          <h1 className="text-2xl font-bold text-neutral-900">
            {t("verifyEmail.verifying")}
          </h1>
          <p className="mt-2 text-sm text-neutral-600">
            {t("verifyEmail.verifyingDescription")}
          </p>
        </div>
      )}

      {status === "success" && (
        <>
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-success-50">
            <CheckCircle aria-hidden className="h-8 w-8 text-success-500" />
          </div>
          <div role="status">
            <h1 className="text-2xl font-bold text-neutral-900">
              {t("verifyEmail.success")}
            </h1>
            <p className="mt-2 text-sm text-neutral-600">
              {t("verifyEmail.successDescription")}
            </p>
          </div>
          <Link
            to="/"
            replace
            className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-primary-600 hover:text-primary-700"
          >
            {t("verifyEmail.continueToApp")}
          </Link>
        </>
      )}

      {(status === "missing" || status === "invalid" || status === "unreachable") && (
        <>
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-error-50">
            <XCircle aria-hidden className="h-8 w-8 text-error-500" />
          </div>
          <div role="alert">
            <h1 className="text-2xl font-bold text-neutral-900">
              {t("verifyEmail.failed")}
            </h1>
            <p className="mt-2 text-sm text-neutral-600">
              {status === "unreachable"
                ? t("errors.network")
                : t(status === "missing" ? "verifyEmail.noToken" : "verifyEmail.invalidLink")}
            </p>
          </div>
          {status === "unreachable" ? (
            <Button variant="primary" size="lg" fullWidth className="mt-6" onClick={() => void verify()}>
              {t("callback.retry")}
            </Button>
          ) : (
            <ResendVerificationForm defaultEmail={user?.email} />
          )}
          <Link
            to={user ? "/" : "/auth/login"}
            className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary-600 hover:text-primary-700"
          >
            {user ? t("verifyEmail.continueToApp") : t("verifyEmail.goToLogin")}
          </Link>
        </>
      )}
    </div>
  );
}
