import { z } from "zod";

export const selectComplaintSchema = z.object({
  complaintCategoryId: z.string().uuid("Invalid complaint category ID"),
  chiefComplaintText: z.string().min(1).max(2000).optional(),
});

export type SelectComplaintDto = z.infer<typeof selectComplaintSchema>;
