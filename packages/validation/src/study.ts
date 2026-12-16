import { z } from "zod";
import { idSchema } from "./common";

export const reviewRatingSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);

export const submitReviewSchema = z.object({
  progressId: idSchema,
  rating: reviewRatingSchema,
  responseTimeMs: z.number().int().min(0).max(300_000).default(0),
  sessionId: idSchema.optional(),
  forceMaster: z.boolean().optional(),
  /** The card's version when it was shown. A rating for an older version is a duplicate or stale. */
  version: z.number().int().min(1).optional(),
  /** Names this answer, so that sending it again is recognized. Needs `sessionId`. */
  reviewId: idSchema.optional(),
  /** When the learner answered, for ratings that waited offline. */
  answeredAt: z.string().datetime().optional(),
  /** Practice ahead of time: logged in the session, the card's schedule stays untouched. */
  practice: z.boolean().optional(),
});

export const startSessionSchema = z.object({
  /** Chosen by the client, so answers given before the server knows the session still belong to it. */
  id: idSchema.optional(),
  deckId: idSchema,
  cardsPerSession: z.number().int().min(1).max(100).default(20),
  includeNew: z.boolean().default(true),
});

export const startExamSchema = z.object({
  trackId: z.string().min(1),
});

export const submitExamAnswerSchema = z.object({
  examSessionId: idSchema,
  cardId: idSchema,
  knew: z.boolean(),
});

export const completeExamSchema = z.object({
  examSessionId: idSchema,
  timeSpentSeconds: z.number().int().min(0),
});

export type SubmitReviewInput = z.input<typeof submitReviewSchema>;
export type StartSessionInput = z.infer<typeof startSessionSchema>;
export type StartExamInput = z.infer<typeof startExamSchema>;
export type SubmitExamAnswerInput = z.infer<typeof submitExamAnswerSchema>;
export type CompleteExamInput = z.infer<typeof completeExamSchema>;
