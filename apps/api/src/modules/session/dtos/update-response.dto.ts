import { z } from "zod";

const responseAnswerSchema = z.object({
  value: z.unknown(),
  answeredAt: z.string(),
  skipped: z.boolean().optional(),
});

export const updateResponseSchema = z.union([
  z.object({
    questionId: z.string().min(1, "Question ID is required"),
    value: z.unknown(),
    skipped: z.boolean().optional(),
  }),
  z.object({
    version: z.number().int().positive().optional(),
    answers: z.record(z.string(), responseAnswerSchema),
  }),
]);

export type UpdateResponseDto = z.infer<typeof updateResponseSchema>;
