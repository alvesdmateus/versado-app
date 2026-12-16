import { createApp } from "./app";
import { env } from "./env";
import { reportFatalErrors, startErrorReporting } from "./lib/error-reporting";
import { startReminderJob } from "./jobs/reminder.job";

startErrorReporting();
reportFatalErrors();

const app = createApp();

console.log(`Versado API starting on port ${env.PORT}...`);
startReminderJob();

export default {
  port: env.PORT,
  fetch: app.fetch,
};
