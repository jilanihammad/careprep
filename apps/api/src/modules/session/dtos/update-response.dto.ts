import { z } from "zod";

export const updateResponseSchema = z.object({
  questionId: z.string().min(1, "Question ID is required"),
  value: z.unknown(),
  skipped: z.boolean().optional(),
});

export type UpdateResponseDto = z.infer<typeof updateResponseSchema>;
