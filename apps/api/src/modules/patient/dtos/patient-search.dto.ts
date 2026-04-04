import { z } from "zod";

export const patientSearchSchema = z.object({
  query: z.string().min(1, "Search query is required").max(200),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export type PatientSearchDto = z.infer<typeof patientSearchSchema>;
