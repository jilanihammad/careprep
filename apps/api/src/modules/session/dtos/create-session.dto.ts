import { z } from "zod";

export const createSessionSchema = z.object({
  patientId: z.string().uuid("Invalid patient ID"),
  chiefComplaintText: z.string().min(1, "Chief complaint is required").max(2000),
  mode: z.enum(["RAPID", "FULL"]),
  priority: z.enum(["ROUTINE", "URGENT", "STAT"]).default("ROUTINE"),
  idempotencyKey: z.string().min(1, "Idempotency key is required").max(128),
});

export type CreateSessionDto = z.infer<typeof createSessionSchema>;
