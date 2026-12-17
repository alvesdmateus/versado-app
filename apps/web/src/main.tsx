import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import "./i18n";
import { ThemeProvider } from "./contexts/ThemeContext";
import { AuthProvider } from "./contexts/AuthContext";
import { SyncProvider } from "./contexts/SyncContext";
import { ToastProvider } from "./contexts/ToastContext";
import { ErrorNotificationProvider } from "./contexts/ErrorNotificationContext";
import { TrackProvider } from "./contexts/TrackContext";
import { ErrorBoundary } from "./components/shared/ErrorBoundary";
import { router } from "./router";
import { watchForUpdates } from "./lib/app-update";
import { reportError, startTelemetry } from "./lib/telemetry";
import "./index.css";

startTelemetry();

const root = document.getElementById("root");
if (!root) throw new Error("Root element not found");

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
        <TrackProvider>
        <SyncProvider>
          <ToastProvider>
            <ErrorNotificationProvider>
              {/* The router catches page crashes before ErrorBoundary can, so it reports them itself. */}
              <RouterProvider router={router} onError={reportError} />
            </ErrorNotificationProvider>
          </ToastProvider>
        </SyncProvider>
        </TrackProvider>
      </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  </StrictMode>
);

// The service worker exists only in a build. It waits for the page, so its downloads never slow the first screen.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  const watch = () => void watchForUpdates().catch(() => {}); // Blocked, or no connection: the next start tries again.
  if (document.readyState === "complete") watch();
  else window.addEventListener("load", watch, { once: true });
}
