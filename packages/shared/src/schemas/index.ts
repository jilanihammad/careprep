import { z } from "zod";

// ---------------------
// Session JSONB schemas
// ---------------------

const checklistQuestionProvenanceSchema = z.object({
  kind: z.enum(["required", "emergency", "optional_bank", "ai_suggested", "auto_populated"]),
  provider: z.string().optional(),
  generatedAt: z.string().optional(),
  suggestionReason: z.string().optional(),
});

const checklistRuntimeSchema = z.object({
  aiSuggestionsPresent: z.boolean(),
  aiSuggestionCount: z.number().int().nonnegative(),
  fallbackUsed: z.boolean(),
  fallbackReason: z.string().nullable().optional(),
  provider: z.string().nullable().optional(),
  model: z.string().nullable().optional(),
  promptId: z.string().nullable().optional(),
  promptVersion: z.number().int().nullable().optional(),
  generatedAt: z.string().nullable().optional(),
  latencyMs: z.number().nonnegative().nullable().optional(),
  providerState: z.string().nullable().optional(),
  cacheHit: z.boolean().optional(),
});

export const checklistSchema = z.object({
  version: z.number().int().positive(),
  source: z.enum(["llm", "deterministic", "merged"]).optional(),
  generatedAt: z.string().optional(),
  runtime: checklistRuntimeSchema.optional(),
  sections: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      description: z.string().optional(),
      provenanceKind: z
        .enum(["required", "emergency", "optional_bank", "ai_suggested", "auto_populated"])
        .optional(),
      collapsedByDefault: z.boolean().optional(),
      questions: z.array(
        z.object({
          id: z.string(),
          text: z.string(),
          type: z.string(),
          required: z.boolean(),
          source: z
            .enum(["required", "emergency", "optional_bank", "ai_suggested", "auto_populated"])
            .optional(),
          provenance: checklistQuestionProvenanceSchema.optional(),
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

const guardrailFindingSchema = z.object({
  code: z.string(),
  message: z.string(),
  label: z.string(),
  section: z.string(),
  questionId: z.string().optional(),
});

export const guardrailStateSchema = z.object({
  status: z.enum(["READY", "READY_WITH_WARNINGS", "BLOCKED", "OVERRIDE"]),
  blockers: z.array(guardrailFindingSchema),
  warnings: z.array(guardrailFindingSchema),
  proceed: z.object({
    summaryGeneration: z.enum(["allowed", "requires_override", "blocked"]),
  }),
  overrideInfo: z
    .object({
      userId: z.string(),
      actorLabel: z.string(),
      reason: z.string(),
      timestamp: z.string(),
    })
    .optional(),
  evaluatedAt: z.string(),
  score: z.number().min(0),
  maxScore: z.number().min(0),
  emergency: z.object({
    active: z.boolean(),
    protocol: z.string().nullable(),
  }),
});

export const readinessSchema = guardrailStateSchema;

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
