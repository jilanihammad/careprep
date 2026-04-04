import { z } from "zod";

export const mfaVerifySchema = z
  .object({
    mfaToken: z.string().min(1, "MFA token is required"),
    code: z
      .string()
      .length(6, "TOTP code must be 6 digits")
      .regex(/^\d{6}$/)
      .optional(),
    backupCode: z.string().min(1).optional(),
  })
  .refine((data) => data.code ?? data.backupCode, {
    message: "Either code or backupCode is required",
  });

export type MfaVerifyDto = z.infer<typeof mfaVerifySchema>;
