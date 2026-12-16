import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { resendVerificationSchema } from "@versado/validation";
import { Button, Input } from "@versado/ui";
import { authApi } from "@/lib/auth-api";
import { authErrorMessage } from "@/lib/auth-errors";

/** Ask for a new verification link; works signed out, when the link was opened elsewhere. */
export function ResendVerificationForm({ defaultEmail = "" }: { defaultEmail?: string }) {
  const { t } = useTranslation("auth");
  const [typedEmail, setTypedEmail] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sentTo, setSentTo] = useState("");

  // The session may finish restoring after this form appears.
  const email = typedEmail ?? defaultEmail;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const result = resendVerificationSchema.safeParse({ email });
    if (!result.success) {
      setError(t("forgotPassword.invalidEmail"));
      return;
    }

    setError("");
    setIsSending(true);
    try {
      await authApi.resendVerification(result.data.email);
      setSentTo(result.data.email);
    } catch (err) {
      setError(authErrorMessage(t, err));
    } finally {
      setIsSending(false);
    }
  }

  if (sentTo) {
    return (
      <p role="status" className="mt-6 w-full break-words rounded-lg bg-success-50 px-4 py-3 text-sm text-success-700">
        {t("verifyEmail.resent", { email: sentTo })}
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-6 w-full space-y-4 text-left">
      <Input
        label={t("login.emailLabel")}
        type="email"
        placeholder={t("login.emailPlaceholder")}
        value={email}
        onChange={(e) => setTypedEmail(e.target.value)}
        error={error}
        autoComplete="email"
      />
      <Button type="submit" variant="primary" size="lg" fullWidth disabled={isSending}>
        {isSending ? t("verifyEmail.resending") : t("verifyEmail.resend")}
      </Button>
    </form>
  );
}
