import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { logger } from "hono/logger";
import { env } from "./env";
import { errorHandler } from "./middleware/error-handler";
import { withErrorReporting } from "./lib/error-reporting";
import { RATE_LIMITS, rateLimitMiddleware } from "./middleware/rate-limit";
import { createReadinessCheck } from "./lib/readiness";
import { authMiddleware } from "./middleware/auth";
import { authRoutes } from "./routes/auth.routes";
import { accountDeletionRoutes } from "./routes/account-deletion.routes";
import { deckRoutes } from "./routes/decks.routes";
import { flashcardRoutes } from "./routes/flashcards.routes";
import { studyRoutes } from "./routes/study.routes";
import { dashboardRoutes } from "./routes/dashboard.routes";
import { profileRoutes } from "./routes/profile.routes";
import { marketplaceRoutes } from "./routes/marketplace.routes";
import { syncRoutes } from "./routes/sync.routes";
import { billingRoutes } from "./routes/billing.routes";
import { webhookRoutes } from "./routes/webhook.routes";
import { aiRoutes } from "./routes/ai.routes";
import { socialRoutes } from "./routes/social.routes";
import { pushRoutes } from "./routes/push.routes";
import { onboardingRoutes } from "./routes/onboarding.routes";
import { blocksRoutes } from "./routes/blocks.routes";
import { moderationRoutes } from "./routes/moderation.routes";
import { examRoutes } from "./routes/exam.routes";
import { learningRoutes } from "./routes/learning.routes";
import { eventRoutes } from "./routes/events.routes";
import { visitRoutes } from "./routes/visits.routes";

export function createApp() {
  const app = new Hono();

  // Global middleware
  app.use("*", logger());
  app.use(
    "*",
    cors({
      origin: env.WEB_URL,
      credentials: true,
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization"],
      maxAge: 86400,
    })
  );
  app.use("*", secureHeaders());
  app.onError(withErrorReporting(errorHandler));

  // Liveness: Render probes this every few seconds and restarts the instance when it fails,
  // so it must not touch the database (that would also keep Neon awake around the clock).
  app.get("/health", (c) => c.json({ status: "ok" }));
  // Readiness: for the uptime monitor and for checking a deploy by hand.
  const checkReadiness = createReadinessCheck();
  app.get("/health/ready", async (c) => {
    const readiness = await checkReadiness();
    return c.json(readiness, readiness.status === "ok" ? 200 : 503);
  });

  // Public routes
  app.route("/auth", authRoutes);
  app.route("/account-deletion", accountDeletionRoutes);
  app.route("/webhooks", webhookRoutes);
  app.route("/visits", visitRoutes);

  // Protected routes
  const api = new Hono();
  api.use("*", rateLimitMiddleware(RATE_LIMITS.apiPerIp, 60_000));
  api.use("*", authMiddleware());
  api.use(
    "*",
    rateLimitMiddleware({
      maxRequests: RATE_LIMITS.apiPerUser,
      windowMs: 60_000,
      keyExtractor: (c) => `user:${c.get("user").id}`,
    })
  );
  api.route("/decks", deckRoutes);
  api.route("/flashcards", flashcardRoutes);
  api.route("/study", studyRoutes);
  api.route("/dashboard", dashboardRoutes);
  api.route("/profile", profileRoutes);
  api.route("/marketplace", marketplaceRoutes);
  api.route("/sync", syncRoutes);
  api.route("/billing", billingRoutes);
  api.route("/ai", aiRoutes);
  api.route("/social", socialRoutes);
  api.route("/push", pushRoutes);
  api.route("/onboarding", onboardingRoutes);
  api.route("/blocks", blocksRoutes);
  api.route("/moderation", moderationRoutes);
  api.route("/exam", examRoutes);
  api.route("/learn", learningRoutes);
  api.route("/events", eventRoutes);

  app.route("/api", api);

  return app;
}
