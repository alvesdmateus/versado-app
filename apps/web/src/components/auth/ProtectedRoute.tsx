import { Navigate, useLocation } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { LoadingScreen, OfflineScreen } from "@/components/shared";
import { loginPath } from "@/lib/return-path";
import { wasSignedIn } from "@/lib/signed-out";
import { isTwaSession } from "@/lib/twa";

/** Pages that need an account. `publicHome` is what a signed-out visitor gets at `/` instead of the login screen. */
export function ProtectedRoute({ children, publicHome }: { children: React.ReactNode; publicHome?: React.ReactNode }) {
  const { isAuthenticated, isLoading, isUnreachable, hasSignedOut, retryRestore } = useAuth();
  const { pathname, search, hash } = useLocation();
  const home = pathname === "/" ? publicHome : undefined;

  if (isLoading) {
    // The Android app is opened by people who installed it: likely signed in, so it waits for the answer.
    return home && !wasSignedIn() && !isTwaSession() ? <>{home}</> : <LoadingScreen />;
  }

  if (!isAuthenticated) {
    if (isUnreachable && wasSignedIn()) return <OfflineScreen onRetry={retryRestore} />;
    if (home) return <>{home}</>;
    // Whoever signs in after a sign-out may be someone else: they start at home.
    return <Navigate to={hasSignedOut ? "/auth/login" : loginPath(pathname + search + hash)} replace />;
  }

  return <>{children}</>;
}
