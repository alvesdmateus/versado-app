import { Hono } from "hono";
import { sql } from "drizzle-orm";
import { confirmAccountDeletionSchema, requestAccountDeletionSchema } from "@versado/validation";
import { db } from "../db";
import { users } from "../db/schema";
import { sendAccountDeletionEmail } from "../lib/email";
import { signDeletionToken, verifyDeletionToken } from "../lib/deletion-token";
import { validate } from "../lib/validate";
import { AppError } from "../middleware/error-handler";
import { rateLimitMiddleware } from "../middleware/rate-limit";
import { deleteAccount } from "../services/profile-service";

/** Deletion without the app: ask with an email address, confirm from the link sent to it. */
export const accountDeletionRoutes = new Hono<{ Variables: { deletionEmail: string } }>();

accountDeletionRoutes.post(
  "/request",
  rateLimitMiddleware(5, 10 * 60_000),
  async (c, next) => {
    const { email } = validate(requestAccountDeletionSchema, await c.req.json().catch(() => null));
    c.set("deletionEmail", email);
    await next();
  },
  // Counted for every address, registered or not, so hitting the limit reveals nothing.
  rateLimitMiddleware({
    maxRequests: 3,
    windowMs: 60 * 60_000,
    keyExtractor: (c) => `account-deletion:${c.get("deletionEmail" as never)}`,
  }),
  (c) => {
    // Not awaited: a slower answer for registered addresses would reveal them.
    sendDeletionLinks(c.get("deletionEmail")).catch((err) =>
      console.error("Account deletion email failed:", err)
    );
    return c.json({ success: true });
  }
);

accountDeletionRoutes.post("/confirm", rateLimitMiddleware(10, 60_000), async (c) => {
  const { token } = validate(confirmAccountDeletionSchema, await c.req.json().catch(() => null));
  const userId = verifyDeletionToken(token);
  if (!userId) {
    throw new AppError(400, "Invalid or expired deletion link", "INVALID_DELETION_TOKEN");
  }
  await deleteAccount(userId);
  return c.json({ success: true });
});

async function sendDeletionLinks(email: string): Promise<void> {
  // Google accounts keep the address as Google spells it, so compare without case.
  const matches = await db
    .select({ id: users.id, email: users.email, preferences: users.preferences })
    .from(users)
    .where(sql`lower(${users.email}) = ${email}`);

  for (const user of matches) {
    const { nativeLanguage } = user.preferences as { nativeLanguage?: string };
    await sendAccountDeletionEmail(user.email, signDeletionToken(user.id), nativeLanguage);
  }
}
