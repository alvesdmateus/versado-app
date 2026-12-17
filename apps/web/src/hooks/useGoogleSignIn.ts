import { useCallback, useEffect, useState } from "react";
import { authApi } from "@/lib/auth-api";
import { keepReturnPath } from "@/lib/return-path";

/**
 * Leaves the app for Google's account chooser. `start` resolves to false when Google sign-in
 * is unavailable; otherwise the page navigates away and comes back at /auth/callback, which then
 * opens `next`.
 */
export function useGoogleSignIn() {
  const [isLeaving, setIsLeaving] = useState(false);

  // Going back from Google can restore this page exactly as it was left, with the button
  // still busy.
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setIsLeaving(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  const start = useCallback(async (next = "/"): Promise<boolean> => {
    setIsLeaving(true);
    keepReturnPath(next);
    try {
      const { url } = await authApi.getGoogleAuthUrl();
      window.location.href = url;
      return true;
    } catch {
      setIsLeaving(false);
      return false;
    }
  }, []);

  return { start, isLeaving };
}
