import { z } from "zod";

export const selectionRequestSchema = z.object({
  complaintCategoryCode: z.string().min(1, "Complaint category code is required"),
  mode: z.enum(["RAPID", "FULL"]),
});

export type SelectionRequestDto = z.infer<typeof selectionRequestSchema>;
