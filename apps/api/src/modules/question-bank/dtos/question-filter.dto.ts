import { z } from "zod";

export const questionFilterSchema = z.object({
  category: z.string().optional(),
  mode: z.enum(["RAPID", "FULL"]).optional(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type QuestionFilterDto = z.infer<typeof questionFilterSchema>;
