import { BrowserClient, Scope, defaultStackParser, makeFetchTransport } from "@sentry/browser";
import { stripCrashEvent } from "@versado/validation";

export type CrashReporter = (error: Error, path: string) => void;

/**
 * A bare Sentry client: no integrations, so no breadcrumbs, sessions, replays, tracing or global
 * handlers. It sends only the errors it is given, cut down by `stripCrashEvent`. Import this file
 * lazily: the SDK is downloaded only once a learner agrees to share.
 */
export function createCrashReporter(dsn: string, release: string): CrashReporter {
  const client = new BrowserClient({
    dsn,
    release,
    environment: import.meta.env.MODE,
    integrations: [],
    stackParser: defaultStackParser,
    transport: makeFetchTransport,
    sendClientReports: false,
    // Without userInfo the SDK also tells Sentry not to look up the sender's IP address.
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    beforeSend: stripCrashEvent,
  });
  const scope = new Scope();
  scope.setClient(client);
  client.init();
  return (error, path) => {
    client.captureException(error, { captureContext: { tags: { path } } }, scope);
  };
}
