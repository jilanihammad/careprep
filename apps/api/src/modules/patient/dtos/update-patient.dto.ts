import { z } from "zod";
import { PatientStatus } from "@careprep/db";

export const updatePatientSchema = z
  .object({
    name: z.string().min(1).max(200).optional(),
    roomNumber: z.string().max(20).optional(),
    status: z.nativeEnum(PatientStatus).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export type UpdatePatientDto = z.infer<typeof updatePatientSchema>;
