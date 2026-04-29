import { z } from "zod";

export const extractResponsesSchema = z.object({
  transcript: z.string().trim().min(3).max(4000),
  timezone: z.string().trim().max(80).optional(),
  checklistGeneratedAt: z.string().optional(),
});
