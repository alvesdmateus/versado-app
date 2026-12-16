import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Button, Input } from "@versado/ui";
import { Modal } from "@/components/shared/Modal";
import { useToast } from "@/contexts/ToastContext";
import { useAuth } from "@/hooks/useAuth";
import { profileApi } from "@/lib/profile-api";
import { ApiError } from "@/lib/api-client";
import { clearLocalData } from "@/lib/clear-local-data";

interface DeleteAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function DeleteAccountModal({ isOpen, onClose }: DeleteAccountModalProps) {
  const { t } = useTranslation("profile");
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [confirmText, setConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");

  const canDelete = confirmText === "DELETE";

  async function handleDelete(e: FormEvent) {
    e.preventDefault();
    if (!canDelete) return;

    setIsDeleting(true);
    setError("");

    try {
      await profileApi.deleteAccount();
    } catch (err) {
      const isBilling = err instanceof ApiError && err.code === "BILLING_CANCEL_FAILED";
      setError(t(isBilling ? "deleteAccountModal.billingFailed" : "deleteAccountModal.failed"));
      setIsDeleting(false);
      return;
    }

    await logout();
    await clearLocalData();
    showToast(t("deleteAccountModal.deleted"));
    navigate("/auth/login");
  }

  function handleClose() {
    setConfirmText("");
    setError("");
    onClose();
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={t("deleteAccountModal.title")} size="sm">
      <div className="space-y-4">
        <div className="rounded-lg bg-error-50 p-3">
          <p className="text-sm font-medium text-error-700">
            {t("deleteAccountModal.warning")}
          </p>
          <p className="mt-1 text-sm text-error-600">
            {t("deleteAccountModal.details")}
            {user?.tier === "fluent" && ` ${t("deleteAccountModal.subscription")}`}
          </p>
          <Link
            to="/privacy#retention"
            className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-error-700 underline underline-offset-4"
          >
            {t("deleteAccountModal.keptLink")}
          </Link>
        </div>

        <form onSubmit={handleDelete}>
          <Input
            label={t("deleteAccountModal.confirmLabel")}
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={t("deleteAccountModal.placeholder")}
          />

          {error && <p role="alert" className="mt-2 text-sm text-error-500">{error}</p>}

          <div className="mt-4 flex gap-3">
            <Button
              type="button"
              variant="secondary"
              className="flex-1"
              onClick={handleClose}
              disabled={isDeleting}
            >
              {t("deleteAccountModal.cancel")}
            </Button>
            <button
              type="submit"
              disabled={!canDelete || isDeleting}
              className="flex-1 rounded-lg bg-error-500 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-error-600 disabled:opacity-50"
            >
              {isDeleting ? t("deleteAccountModal.deleting") : t("deleteAccountModal.delete")}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
