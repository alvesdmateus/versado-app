import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/contexts/ToastContext";
import { useErrorNotification } from "@/contexts/ErrorNotificationContext";
import { ApiError } from "@/lib/api-client";
import { marketplaceApi } from "@/lib/marketplace-api";

/** Adds a shared deck to the library and says how it went. False when the deck is still not there. */
export function useAddSharedDeck() {
  const { t } = useTranslation("community");
  const { showToast } = useToast();
  const { showErrorNotification } = useErrorNotification();
  return useCallback(
    async (deckId: string): Promise<boolean> => {
      try {
        await marketplaceApi.addToLibrary(deckId);
        showToast(t("addedToLibrary"));
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.code === "ALREADY_PURCHASED") {
          showToast(t("alreadyInLibraryToast"), "info");
          return true;
        }
        showErrorNotification(err);
        return false;
      }
    },
    [showErrorNotification, showToast, t]
  );
}
