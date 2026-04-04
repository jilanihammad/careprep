import { z } from "zod";

// ---------------------
// Session JSONB schemas
// ---------------------

export const checklistSchema = z.object({
  version: z.number().int().positive(),
  sections: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      questions: z.array(
        z.object({
          id: z.string(),
          text: z.string(),
          type: z.string(),
          required: z.boolean(),
          answer: z.unknown().optional(),
        }),
      ),
    }),
  ),
});

export const responsesSchema = z.object({
  version: z.number().int().positive(),
  answers: z.record(
    z.string(),
    z.object({
      value: z.unknown(),
      answeredAt: z.string(),
      skipped: z.boolean().optional(),
    }),
  ),
});

export const readinessSchema = z.object({
  version: z.number().int().positive(),
  score: z.number().min(0),
  maxScore: z.number().positive(),
  flags: z.array(
    z.object({
      type: z.string(),
      message: z.string(),
      severity: z.enum(["low", "medium", "high", "critical"]),
    }),
  ),
  breakdown: z.record(
    z.string(),
    z.object({
      score: z.number().min(0),
      maxScore: z.number().positive(),
      details: z.string().optional(),
    }),
  ),
});

// ---------------------
// Organization settings
// ---------------------

export const organizationSettingsSchema = z.object({
  sessionTimeoutMinutes: z.number().int().positive(),
  defaultMode: z.enum(["RAPID", "FULL"]),
  emergencyProtocol: z.object({
    enabled: z.boolean(),
    notifyRoles: z.array(z.string()),
    escalationMinutes: z.number().int().positive(),
  }),
  customBranding: z
    .object({
      primaryColor: z.string().optional(),
      logoUrl: z.string().url().optional(),
      facilityName: z.string().optional(),
    })
    .optional(),
});

// ---------------------
// Provider metadata
// ---------------------

export const providerMetadataSchema = z.object({
  model: z.string(),
  promptTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
  latencyMs: z.number().nonnegative(),
  provider: z.string(),
});

// ---------------------
// Type exports
// ---------------------

export type Checklist = z.infer<typeof checklistSchema>;
export type Responses = z.infer<typeof responsesSchema>;
export type Readiness = z.infer<typeof readinessSchema>;
export type OrganizationSettings = z.infer<typeof organizationSettingsSchema>;
export type ProviderMetadata = z.infer<typeof providerMetadataSchema>;
