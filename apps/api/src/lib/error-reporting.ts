import type { ErrorHandler } from "hono";
import { captureException, flush, initWithoutDefaultIntegrations } from "@sentry/bun";
import { stripCrashEvent, toError } from "@versado/validation";
import { version } from "../../package.json";
import { env } from "../env";
import { AppError } from "../middleware/error-handler";

// Render sets the commit; same format as the web app's release tag.
const commit = process.env.RENDER_GIT_COMMIT?.slice(0, 7);
export const RELEASE = `versado@${version}${commit ? `+${commit}` : ""}`;

/**
 * Starts Sentry with nothing automatic: no request, header, body, query or log capture. The only
 * thing that leaves is what `stripCrashEvent` keeps from errors passed to `reportServerError`.
 * Bun runs the TypeScript directly, so positions already name source lines without source maps.
 * Does nothing without a DSN.
 */
export function startErrorReporting(dsn: string = env.SENTRY_DSN): void {
  if (!dsn) return;
  initWithoutDefaultIntegrations({
    dsn,
    release: RELEASE,
    environment: env.NODE_ENV,
    sendClientReports: false,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend: stripCrashEvent,
  });
}

/** Never throws, and does nothing before `startErrorReporting`. */
export function reportServerError(error: unknown, path: string): void {
  captureException(toError(error), { tags: { path } });
}

/** Wraps the app's error handler: unexpected errors are reported, expected ones (4xx) are not. */
export function withErrorReporting(handler: ErrorHandler): ErrorHandler {
  return (err, c) => {
    if (!(err instanceof AppError) || err.statusCode >= 500) reportServerError(err, c.req.path);
    return handler(err, c);
  };
}

/** Reports errors that would stop the process, then stops it as Bun would have. */
export function reportFatalErrors(): void {
  const fail = async (error: unknown) => {
    console.error("Fatal error:", error);
    reportServerError(error, "/");
    await flush(3000);
    process.exit(1);
  };
  process.on("uncaughtException", fail);
  process.on("unhandledRejection", fail);
}
