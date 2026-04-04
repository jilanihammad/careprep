import { z } from "zod";

export const createSessionSchema = z.object({
  patientId: z.string().uuid("Invalid patient ID"),
  chiefComplaintText: z.string().min(1).max(2000).default("General assessment"),
  mode: z.enum(["RAPID", "FULL"]).default("RAPID"),
  priority: z.enum(["ROUTINE", "URGENT", "STAT"]).default("ROUTINE"),
  idempotencyKey: z.string().min(1, "Idempotency key is required").max(128),
});

export type CreateSessionDto = z.infer<typeof createSessionSchema>;
