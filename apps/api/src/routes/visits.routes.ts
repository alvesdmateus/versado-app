import { Hono } from "hono";
import { sql } from "drizzle-orm";
import { visitEventSchema } from "@versado/validation";
import { db } from "../db";
import { visitorCounts } from "../db/schema";
import { env } from "../env";
import { validate } from "../lib/validate";
import { AppError } from "../middleware/error-handler";
import { RATE_LIMITS, rateLimitMiddleware } from "../middleware/rate-limit";

/**
 * POST /visits: adds one to today's total for a step of the public sample lesson. The body is the step's
 * name as plain text, which spares the browser a preflight request. Nothing about the visitor is stored.
 */
export const visitRoutes = new Hono();

visitRoutes.post(
  "/",
  rateLimitMiddleware(RATE_LIMITS.visitsPerIpPerHour, 60 * 60_000),
  async (c) => {
    // Keeps previews and other people's pages out of the totals. A script can fake it; the limit above holds then.
    if (c.req.header("origin") !== env.WEB_URL) throw new AppError(403, "Unknown origin", "UNKNOWN_ORIGIN");
    const name = validate(visitEventSchema, await c.req.text());
    const day = new Date().toISOString().slice(0, 10);
    await db
      .insert(visitorCounts)
      .values({ day, name, total: 1 })
      .onConflictDoUpdate({
        target: [visitorCounts.day, visitorCounts.name],
        set: { total: sql`${visitorCounts.total} + 1` },
      });
    return c.body(null, 204);
  }
);
