import { z } from "zod";

export const updateQuestionSchema = z.object({
  questionText: z.string().min(1).max(1000).optional(),
  answerType: z.enum(["FREE_TEXT", "NUMERIC", "YES_NO", "MULTI_SELECT", "TIMESTAMP"]).optional(),
  importanceWeight: z.number().min(0).max(1).optional(),
  isActive: z.boolean().optional(),
  isRequired: z.boolean().optional(),
  applicableModes: z
    .array(z.enum(["RAPID", "FULL"]))
    .min(1)
    .optional(),
  units: z.string().max(50).optional(),
});

export type UpdateQuestionDto = z.infer<typeof updateQuestionSchema>;
