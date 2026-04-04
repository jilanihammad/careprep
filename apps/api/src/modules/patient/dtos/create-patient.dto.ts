import { z } from "zod";

export const createPatientSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  mrn: z.string().min(1, "MRN is required").max(50),
  dob: z.string().min(1, "Date of birth is required"),
  roomNumber: z.string().max(20).optional(),
  facilityId: z.string().uuid("Invalid facility ID"),
});

export type CreatePatientDto = z.infer<typeof createPatientSchema>;
