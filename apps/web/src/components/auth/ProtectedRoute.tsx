import { Navigate, useLocation } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { LoadingScreen } from "@/components/shared";
import { wasSignedIn } from "@/lib/signed-out";
import { isTwaSession } from "@/lib/twa";

/** Pages that need an account. `publicHome` is what a signed-out visitor gets at `/` instead of the login screen. */
export function ProtectedRoute({ children, publicHome }: { children: React.ReactNode; publicHome?: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const { pathname } = useLocation();
  const home = pathname === "/" ? publicHome : undefined;

  if (isLoading) {
    // The Android app is opened by people who installed it: likely signed in, so it waits for the answer.
    return home && !wasSignedIn() && !isTwaSession() ? <>{home}</> : <LoadingScreen />;
  }

  if (!isAuthenticated) {
    return home ? <>{home}</> : <Navigate to="/auth/login" replace />;
  }

  return <>{children}</>;
}
