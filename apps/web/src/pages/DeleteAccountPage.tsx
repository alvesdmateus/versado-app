import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { requestAccountDeletionSchema } from "@versado/validation";
import { cn, Input } from "@versado/ui";
import { LegalList, LegalPage, LegalText, legalLink } from "@/components/legal/LegalPage";
import { PrimaryButton } from "@/components/learning/ui";
import { useAuth } from "@/hooks/useAuth";
import { accountDeletionApi } from "@/lib/account-deletion-api";
import { ApiError } from "@/lib/api-client";
import { clearLocalData } from "@/lib/clear-local-data";
import { DEVELOPER_NAME, PRIVACY_EMAIL } from "@/lib/legal";

/**
 * Public: delete an account without the app or a password. Asking only sends an email; the
 * link in it comes back here as `#token=…` and still needs a press to delete anything.
 */
export function DeleteAccountPage() {
  const { t } = useTranslation("legal");
  const { hash } = useLocation();
  const token = new URLSearchParams(hash.slice(1)).get("token");
  const [isDeleted, setIsDeleted] = useState(false);

  const values = { developer: DEVELOPER_NAME, email: PRIVACY_EMAIL };
  const list = (key: string) => t(key, { returnObjects: true, ...values }) as string[];

  if (isDeleted) {
    return (
      <LegalPage title={t("delete.done.title")}>
        <p role="status" className="mt-4 text-pretty">
          {t("delete.done.body")}
        </p>
        <p className="mt-4">
          <Link to="/privacy#retention" className={legalLink}>
            {t("delete.privacyLink")}
          </Link>
        </p>
      </LegalPage>
    );
  }

  return (
    <LegalPage title={token ? t("delete.confirm.title") : t("delete.title")}>
      {token ? (
        <ConfirmStep key={token} token={token} onDeleted={() => setIsDeleted(true)} />
      ) : (
        <RequestStep intro={t("delete.intro", values)} />
      )}

      <Block title={t("delete.removed.title")}>
        <LegalList items={list("delete.removed.items")} />
      </Block>
      <Block title={t("delete.kept.title")}>
        <LegalList items={list("delete.kept.items")} />
        <p className="mt-3">
          <Link to="/privacy" className={legalLink}>
            {t("delete.privacyLink")}
          </Link>
        </p>
      </Block>
      {!token && (
        <Block title={t("delete.inApp.title")}>
          <p className="mt-3 text-pretty">{t("delete.inApp.body")}</p>
        </Block>
      )}
      <Block title={t("delete.help.title")}>
        <p className="mt-3 text-pretty">
          <LegalText>{t("delete.help.body", values)}</LegalText>
        </p>
      </Block>
    </LegalPage>
  );
}

function RequestStep({ intro }: { intro: string }) {
  const { t } = useTranslation("legal");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSending) return;
    const result = requestAccountDeletionSchema.safeParse({ email });
    if (!result.success) {
      setError(t("delete.errors.email"));
      return;
    }

    setError("");
    setIsSending(true);
    try {
      await accountDeletionApi.request(result.data.email);
      setSentTo(result.data.email);
    } catch (err) {
      setError(t(isRateLimit(err) ? "delete.errors.tooMany" : "delete.errors.request"));
    } finally {
      setIsSending(false);
    }
  }

  if (sentTo) {
    return (
      <Panel>
        <div role="status">
          <h2 className="text-lg font-extrabold leading-tight">{t("delete.sent.title")}</h2>
          <p className="mt-2 text-pretty [overflow-wrap:anywhere]">{t("delete.sent.body", { email: sentTo })}</p>
        </div>
        <button type="button" onClick={() => setSentTo(null)} className={cn(legalLink, "mt-2 min-h-11")}>
          {t("delete.sent.again")}
        </button>
      </Panel>
    );
  }

  return (
    <>
      <p className="mt-4 text-pretty">{intro}</p>
      <Panel>
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            label={t("delete.emailLabel")}
            type="email"
            autoComplete="email"
            className="h-12 text-base"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error}
          />
          <PrimaryButton type="submit" disabled={isSending}>
            {isSending ? t("delete.sending") : t("delete.send")}
          </PrimaryButton>
        </form>
      </Panel>
    </>
  );
}

function ConfirmStep({ token, onDeleted }: { token: string; onDeleted: () => void }) {
  const { t } = useTranslation("legal");
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [error, setError] = useState<"expired" | "billing" | "tooMany" | "failed" | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleDelete() {
    setError(null);
    setIsDeleting(true);
    try {
      await accountDeletionApi.confirm(token);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === "INVALID_DELETION_TOKEN") setError("expired");
      else if (code === "BILLING_CANCEL_FAILED") setError("billing");
      else setError(isRateLimit(err) ? "tooMany" : "failed");
      setIsDeleting(false);
      return;
    }
    // The link may have been opened where the account is still signed in.
    await logout();
    await clearLocalData();
    onDeleted();
  }

  if (error === "expired") {
    return (
      <Panel>
        <p role="alert" className="text-pretty">
          {t("delete.errors.expired")}
        </p>
        <PrimaryButton className="mt-4" onClick={() => navigate("/delete-account", { replace: true })}>
          {t("delete.confirm.newLink")}
        </PrimaryButton>
      </Panel>
    );
  }

  return (
    <>
      <p className="mt-4 text-pretty">{t("delete.confirm.body")}</p>
      <Panel>
        <PrimaryButton onClick={handleDelete} disabled={isDeleting} className="bg-band-red">
          {isDeleting ? t("delete.confirm.deleting") : t("delete.confirm.button")}
        </PrimaryButton>
        {error && (
          <p role="alert" className="mt-3 text-pretty text-sm font-semibold text-band-red">
            {t(`delete.errors.${error}`)}
          </p>
        )}
      </Panel>
    </>
  );
}

function isRateLimit(err: unknown) {
  return err instanceof ApiError && err.status === 429;
}

function Panel({ children }: { children: ReactNode }) {
  return <div className="mt-6 rounded-[6px] border border-gb-seam bg-gb-panel p-4">{children}</div>;
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="pt-9">
      <h2 className="text-balance text-lg font-extrabold leading-tight">{title}</h2>
      {children}
    </section>
  );
}
