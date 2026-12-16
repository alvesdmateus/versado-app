import { apiClient } from "./api-client";

/** Deletion without signing in: the link sent by email is what proves ownership. */
export const accountDeletionApi = {
  request(email: string) {
    return apiClient<{ success: boolean }>("/account-deletion/request", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  },

  confirm(token: string) {
    return apiClient<{ success: boolean }>("/account-deletion/confirm", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  },
};
