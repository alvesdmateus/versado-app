import { z } from "zod";

export const createCheckoutSchema = z.object({
  priceId: z.string().startsWith("price_", "Invalid price ID"),
  /** Reopen this learner's unfinished checkout for the same plan. */
  resume: z.boolean().optional(),
});

export const confirmCheckoutSchema = z.object({
  sessionId: z.string().startsWith("cs_", "Invalid session ID"),
});

export type CreateCheckoutInput = z.infer<typeof createCheckoutSchema>;
