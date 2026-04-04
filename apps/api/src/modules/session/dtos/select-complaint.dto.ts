import { z } from "zod";

export const selectComplaintSchema = z.object({
  complaintCategoryId: z.string().uuid("Invalid complaint category ID"),
});

export type SelectComplaintDto = z.infer<typeof selectComplaintSchema>;
