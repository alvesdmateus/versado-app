import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { Eye, EyeOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { loginSchema } from "@versado/validation";
import { Button, Input, Logo, Divider, SocialButton } from "@versado/ui";
import { useAuth } from "@/hooks/useAuth";
import { useGoogleSignIn } from "@/hooks/useGoogleSignIn";
import { GoogleIcon } from "@/components/auth/GoogleIcon";
import { authErrorMessage } from "@/lib/auth-errors";
import { returnPath } from "@/lib/return-path";

interface FormErrors {
  email?: string;
  password?: string;
  general?: string;
}

export function LoginPage() {
  const navigate = useNavigate();
  const next = returnPath(useSearchParams()[0].get("next"));
  const { login, isAuthenticated } = useAuth();
  const google = useGoogleSignIn();
  const { t } = useTranslation("auth");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleGoogleSignIn() {
    setErrors({});
    if (!(await google.start(next))) setErrors({ general: t("login.googleUnavailable") });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    const result = loginSchema.safeParse({ email, password });
    if (!result.success) {
      const fieldErrors: FormErrors = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0] as keyof FormErrors;
        if (!fieldErrors[field]) {
          fieldErrors[field] = issue.message;
        }
      }
      setErrors(fieldErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      await login(result.data.email, result.data.password);
      navigate(next, { replace: true });
    } catch (err) {
      setErrors({ general: authErrorMessage(t, err) });
    } finally {
      setIsSubmitting(false);
    }
  }

  // The session was restored meanwhile, or Android's back button returned here.
  if (isAuthenticated) return <Navigate to={next} replace />;

  return (
    <div className="flex flex-col items-center">
      <Logo size="lg" className="mb-4" />

      <h1 className="text-2xl font-bold text-neutral-900">{t("login.heading")}</h1>
      <p className="mt-1 text-sm text-neutral-500">
        {t("login.subheading")}
      </p>

      {errors.general && (
        <div role="alert" className="mt-4 w-full rounded-lg bg-error-50 px-4 py-3 text-sm text-error-700">
          {errors.general}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-8 w-full space-y-5">
        <Input
          label={t("login.emailLabel")}
          type="email"
          placeholder={t("login.emailPlaceholder")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          autoComplete="email"
        />

        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3">
            <label
              htmlFor="password"
              className="block text-sm font-medium text-neutral-700"
            >
              {t("login.passwordLabel")}
            </label>
            <Link
              to="/auth/forgot-password"
              className="-my-3 py-3 text-sm font-medium text-primary-500 hover:text-primary-600"
            >
              {t("login.forgot")}
            </Link>
          </div>
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            placeholder={t("login.passwordPlaceholder")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            autoComplete="current-password"
            rightElement={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="-mr-3 grid size-11 place-items-center rounded-full text-gb-mute transition-colors hover:text-gb-ink"
                aria-label={showPassword ? t("login.hidePassword") : t("login.showPassword")}
              >
                {showPassword ? (
                  <EyeOff className="h-4.5 w-4.5" />
                ) : (
                  <Eye className="h-4.5 w-4.5" />
                )}
              </button>
            }
          />
        </div>

        <Button type="submit" variant="primary" size="lg" fullWidth disabled={isSubmitting}>
          {isSubmitting ? t("login.signingIn") : t("login.signIn")}
        </Button>
      </form>

      <Divider label={t("login.orContinueWith")} className="my-6 w-full" />

      <div className="flex w-full justify-center">
        <SocialButton
          icon={<GoogleIcon />}
          onClick={handleGoogleSignIn}
          disabled={google.isLeaving || isSubmitting}
        >
          {google.isLeaving ? t("login.redirecting") : t("login.google")}
        </SocialButton>
      </div>

      <div className="self-stretch -mx-8 -mb-8 mt-8 rounded-b-2xl border-t border-neutral-200 bg-neutral-50/40 px-8 py-5 text-center">
        <p className="text-sm text-neutral-500">
          {t("login.noAccount")}{" "}
          <Link
            to="/auth/register"
            className="font-medium text-primary-500 hover:text-primary-600"
          >
            {t("login.createAccount")}
          </Link>
        </p>
        <div className="-mb-3 flex justify-center gap-1">
          <Link to="/terms" className="px-3 py-3.5 text-xs text-neutral-400 hover:text-neutral-600">{t("login.terms")}</Link>
          <Link to="/privacy" className="px-3 py-3.5 text-xs text-neutral-400 hover:text-neutral-600">{t("login.privacy")}</Link>
        </div>
      </div>
    </div>
  );
}
