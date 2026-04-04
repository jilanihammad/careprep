import { z } from "zod";

export const bulkCreateSchema = z.object({
  patients: z
    .array(
      z.object({
        name: z.string().min(1, "Name is required").max(200),
        mrn: z.string().min(1, "MRN is required").max(50),
        dob: z.string().min(1, "Date of birth is required"),
        roomNumber: z.string().max(20).optional(),
      }),
    )
    .min(1, "At least one patient is required")
    .max(50, "Bulk create limited to 50 patients"),
});

export type BulkCreatePatientDto = z.infer<typeof bulkCreateSchema>;
