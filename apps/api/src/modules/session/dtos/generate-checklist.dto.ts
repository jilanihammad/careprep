import { z } from "zod";

export const generateChecklistSchema = z.object({
  idempotencyKey: z.string().min(1, "Idempotency key is required").max(128),
});

export type GenerateChecklistDto = z.infer<typeof generateChecklistSchema>;
