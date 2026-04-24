import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
  facilityId: z.string().trim().min(1, "Facility code is required"),
});

export type LoginDto = z.infer<typeof loginSchema>;
