import { useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Eye, EyeOff } from "lucide-react";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { useTranslation, Trans } from "react-i18next";
import { registerSchema } from "@versado/validation";
import { Button, Input, Logo, Divider, SocialButton } from "@versado/ui";
import { useAuth } from "@/hooks/useAuth";
import { useGoogleSignIn } from "@/hooks/useGoogleSignIn";
import { GoogleIcon } from "@/components/auth/GoogleIcon";
import { authErrorMessage } from "@/lib/auth-errors";

const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;

interface FormErrors {
  displayName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  general?: string;
}

export function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const google = useGoogleSignIn();
  const { t } = useTranslation("auth");

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileInstance>(null);

  async function handleGoogleSignIn() {
    if (!acceptedTerms) {
      setErrors({ general: t("register.acceptTermsRequired") });
      return;
    }
    setErrors({});
    if (!(await google.start())) setErrors({ general: t("register.googleUnavailable") });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    const result = registerSchema.safeParse({ email, password, displayName, acceptedTerms: acceptedTerms || undefined });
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

    if (password !== confirmPassword) {
      setErrors({ confirmPassword: t("register.passwordsMismatch") });
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      await register(result.data.email, result.data.password, result.data.displayName, true, turnstileToken ?? undefined);
      navigate("/onboarding", { replace: true });
    } catch (err) {
      setErrors({ general: authErrorMessage(t, err) });
      // A captcha answer is valid for one request only.
      setTurnstileToken(null);
      turnstileRef.current?.reset();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col items-center">
      <Logo size="lg" className="mb-4" />

      <h1 className="text-2xl font-bold text-neutral-900">{t("register.heading")}</h1>
      <p className="mt-1 text-sm text-neutral-500">
        {t("register.subheading")}
      </p>

      {errors.general && (
        <div role="alert" className="mt-4 w-full rounded-lg bg-error-50 px-4 py-3 text-sm text-error-700">
          {errors.general}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-8 w-full space-y-5">
        <Input
          label={t("register.displayNameLabel")}
          type="text"
          placeholder={t("register.displayNamePlaceholder")}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          error={errors.displayName}
          autoComplete="name"
        />

        <Input
          label={t("register.emailLabel")}
          type="email"
          placeholder={t("register.emailPlaceholder")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          autoComplete="email"
        />

        <Input
          label={t("register.passwordLabel")}
          type={showPassword ? "text" : "password"}
          placeholder={t("register.passwordPlaceholder")}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          autoComplete="new-password"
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

        <Input
          label={t("register.confirmPasswordLabel")}
          type={showPassword ? "text" : "password"}
          placeholder={t("register.confirmPasswordPlaceholder")}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={errors.confirmPassword}
          autoComplete="new-password"
        />

        {TURNSTILE_SITE_KEY && (
          <Turnstile
            ref={turnstileRef}
            siteKey={TURNSTILE_SITE_KEY}
            onSuccess={(token) => setTurnstileToken(token)}
            onExpire={() => setTurnstileToken(null)}
          />
        )}

        {/* flow-root keeps the label's taller touch area from moving its neighbours. */}
        <div className="flow-root">
          <label className="-my-3.5 flex cursor-pointer items-start gap-2.5 py-3.5">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-neutral-300 text-primary-500 focus:ring-primary-500"
            />
            <span className="text-xs text-neutral-500">
              <Trans
                i18nKey="register.acceptTerms"
                ns="auth"
                components={{
                  terms: <Link to="/terms" className="text-primary-500 hover:text-primary-600 underline" />,
                  privacy: <Link to="/privacy" className="text-primary-500 hover:text-primary-600 underline" />,
                }}
              />
            </span>
          </label>
        </div>

        <Button type="submit" variant="primary" size="lg" fullWidth disabled={isSubmitting}>
          {isSubmitting ? t("register.creatingAccount") : t("register.createAccount")}
        </Button>
      </form>

      <Divider label={t("register.orContinueWith")} className="my-6 w-full" />
      <SocialButton
        icon={<GoogleIcon />}
        onClick={handleGoogleSignIn}
        disabled={google.isLeaving || isSubmitting}
      >
        {google.isLeaving ? t("register.redirecting") : t("register.signUpGoogle")}
      </SocialButton>

      <div className="self-stretch -mx-8 -mb-8 mt-8 rounded-b-2xl border-t border-neutral-200 bg-neutral-50/40 px-8 py-5 text-center">
        <p className="text-sm text-neutral-500">
          {t("register.alreadyHaveAccount")}{" "}
          <Link
            to="/auth/login"
            className="font-medium text-primary-500 hover:text-primary-600"
          >
            {t("register.signIn")}
          </Link>
        </p>
      </div>
    </div>
  );
}
