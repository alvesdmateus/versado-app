import { Hono } from "hono";
import { funnelBatchSchema } from "@versado/validation";
import { db } from "../db";
import { funnelEvents } from "../db/schema";
import { validate } from "../lib/validate";

/**
 * POST /api/events: funnel steps from learners who agreed to share them. The app sends nothing
 * without that consent. Only the fields in `funnelEventSchema` are stored, under the signed-in account.
 */
export const eventRoutes = new Hono();

eventRoutes.post("/", async (c) => {
  const { events } = validate(funnelBatchSchema, await c.req.json().catch(() => null));
  const userId = c.get("user").id;
  await db
    .insert(funnelEvents)
    .values(
      events.map(({ id, at, release, event: { name, ...details } }) => ({
        id,
        userId,
        name,
        details,
        release,
        occurredAt: new Date(at),
      }))
    )
    .onConflictDoNothing();
  return c.json({ success: true });
});
