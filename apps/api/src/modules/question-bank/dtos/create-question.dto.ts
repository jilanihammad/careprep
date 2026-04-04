import { z } from "zod";

export const createQuestionSchema = z.object({
  questionText: z.string().min(1, "Question text is required").max(1000),
  answerType: z.enum(["FREE_TEXT", "NUMERIC", "YES_NO", "MULTI_SELECT", "TIMESTAMP"]),
  category: z.string().min(1, "Category is required").max(100),
  importanceWeight: z.number().min(0).max(1).default(0.5),
  applicableModes: z.array(z.enum(["RAPID", "FULL"])).min(1, "At least one mode required"),
  units: z.string().max(50).optional(),
  isRequired: z.boolean().default(false),
  isLlmSuggested: z.boolean().default(false),
});

export type CreateQuestionDto = z.infer<typeof createQuestionSchema>;
