import { z } from "zod";

const aiArtifactTypeSchema = z.enum([
  "checklist_augmentation",
  "clinical_synthesis",
  "sbar",
  "message_draft",
  "chart_note_draft",
]);

const aiProviderStateSchema = z.enum(["available", "unavailable", "disabled"]);

const aiFallbackReasonSchema = z.enum([
  "timeout",
  "provider_error",
  "validation_failure",
  "disabled",
  "safety",
  "circuit_open",
  "deterministic_only",
  "deterministic_fallback",
  "invalid_response",
  "missing_api_key",
  "invalid_api_key",
  "legacy_migration",
]);

const aiOutcomeSchema = z.enum(["success", "fallback", "disabled", "blocked", "error"]);

const aiRuntimeMetadataSchema = z.object({
  artifactType: aiArtifactTypeSchema,
  provider: z.string().nullable(),
  model: z.string().nullable(),
  promptId: z.string().nullable(),
  promptVersion: z.number().int().nullable(),
  latencyMs: z.number().nonnegative().nullable(),
  promptTokens: z.number().int().nonnegative().nullable(),
  completionTokens: z.number().int().nonnegative().nullable(),
  totalTokens: z.number().int().nonnegative().nullable(),
  fallbackUsed: z.boolean(),
  fallbackReason: aiFallbackReasonSchema.nullable().optional(),
  cacheHit: z.boolean(),
  outcome: aiOutcomeSchema,
  generatedAt: z.string().nullable(),
  providerState: aiProviderStateSchema.nullable(),
});

// ---------------------
// Session JSONB schemas
// ---------------------

const checklistQuestionProvenanceSchema = z.object({
  kind: z.enum(["required", "emergency", "optional_bank", "ai_suggested", "auto_populated"]),
  provider: z.string().optional(),
  generatedAt: z.string().optional(),
  suggestionReason: z.string().optional(),
});

const checklistRuntimeSchema = aiRuntimeMetadataSchema.extend({
  aiSuggestionsPresent: z.boolean(),
  aiSuggestionCount: z.number().int().nonnegative(),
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
  version: z.number().int().positive().optional(),
  idempotencyKey: z.string().optional(),
  isEmergency: z.boolean().optional(),
  emergencyProtocol: z.string().nullable().optional(),
  lastActiveAt: z.string().optional(),
  abandonedAt: z.string().optional(),
  aiChecklist: checklistRuntimeSchema.optional(),
}).passthrough();

const summaryFactItemSchema = z.object({
  label: z.string(),
  value: z.string(),
  section: z.string(),
  questionId: z.string().optional(),
});

const summaryContentSourceSchema = z.enum([
  "deterministic",
  "clinician_authored",
  "ai_generated",
  "template_fallback",
]);

const summaryArtifactStateSchema = z.enum(["generated", "fallback", "omitted"]);

const summaryListItemSchema = z.object({
  text: z.string(),
  source: summaryContentSourceSchema,
});

const summaryTextBlockSchema = z.object({
  text: z.string(),
  source: summaryContentSourceSchema,
});

const summaryArtifactTextSchema = summaryTextBlockSchema.extend({
  state: summaryArtifactStateSchema,
});

const summaryListBlockSchema = z.object({
  items: z.array(summaryListItemSchema),
  state: summaryArtifactStateSchema,
});

const summaryOmissionSeveritySchema = z.enum(["blocking", "important", "unavailable"]);

const summaryMissingItemSchema = summaryListItemSchema.extend({
  severity: summaryOmissionSeveritySchema,
});

const summaryMissingListBlockSchema = z.object({
  items: z.array(summaryMissingItemSchema),
  state: summaryArtifactStateSchema,
});

const summaryCommunicationSegmentSchema = z.object({
  key: z.string(),
  label: z.string(),
  text: z.string(),
  source: summaryContentSourceSchema,
});

const summaryCommunicationDraftSchema = z.object({
  label: z.string(),
  state: summaryArtifactStateSchema,
  segments: z.array(summaryCommunicationSegmentSchema),
  text: z.string(),
});

const summarySectionAvailabilitySchema = z.enum(["available", "unavailable", "suppressed"]);

const summaryChartContextGroupSchema = z.object({
  items: z.array(summaryListItemSchema),
  availability: summarySectionAvailabilitySchema,
  note: z.string().nullable(),
});

export const summaryArtifactSchema = z.object({
  sourceFacts: z.object({
    patientName: z.string().nullable(),
    patientRoom: z.string().nullable(),
    patientMrn: z.string().nullable(),
    chiefComplaint: z.string(),
    mode: z.enum(["RAPID", "FULL"]),
    priority: z.enum(["ROUTINE", "URGENT", "STAT"]),
    vitals: z.array(summaryFactItemSchema),
    answeredResponses: z.array(summaryFactItemSchema),
    urgencySupportFacts: z.array(z.string()),
  }),
  guardrails: z.object({
    status: z.enum(["READY", "READY_WITH_WARNINGS", "BLOCKED", "OVERRIDE"]),
    missingCriticalData: z.array(guardrailFindingSchema),
    warnings: z.array(guardrailFindingSchema),
    overrideInfo: z
      .object({
        userId: z.string(),
        actorLabel: z.string(),
        reason: z.string(),
        timestamp: z.string(),
      })
      .optional(),
    emergency: z.object({
      active: z.boolean(),
      protocol: z.string().nullable(),
    }),
  }),
  providerBrief: summaryArtifactTextSchema.nullable().optional(),
  decisionNeeded: summaryArtifactTextSchema.nullable().optional(),
  derivedContext: z
    .object({
      keyPositives: summaryListBlockSchema,
      keyNegatives: summaryListBlockSchema,
      changedFromBaseline: summaryListBlockSchema,
      riskFactors: summaryListBlockSchema,
      missingCriticalData: summaryMissingListBlockSchema,
    })
    .nullable()
    .optional(),
  chartContext: z
    .object({
      diagnoses: summaryChartContextGroupSchema,
      medications: summaryChartContextGroupSchema,
      recentChanges: summaryChartContextGroupSchema,
      recentEvents: summaryChartContextGroupSchema,
      baseline: summaryChartContextGroupSchema,
      trends: summaryChartContextGroupSchema,
    })
    .nullable()
    .optional(),
  clinicalSynthesis: z
    .object({
      keyFindings: summaryListBlockSchema,
      urgencyRationale: summaryListBlockSchema,
      conciseNarrative: summaryTextBlockSchema,
    })
    .nullable(),
  communication: z
    .object({
      sbar: summaryCommunicationDraftSchema,
      messageDraft: summaryCommunicationDraftSchema.nullable(),
      chartNoteDraft: summaryCommunicationDraftSchema.nullable(),
    })
    .nullable(),
  provenance: z.object({
    artifactType: z.literal("clinical_synthesis"),
    version: z.number().int().nonnegative(),
    generatedAt: z.string().nullable(),
    updatedAt: z.string().nullable(),
    provider: z.string().nullable(),
    model: z.string().nullable(),
    promptId: z.string().nullable(),
    promptVersion: z.number().int().nullable(),
    providerState: aiProviderStateSchema.nullable(),
    latencyMs: z.number().nonnegative().nullable(),
    promptTokens: z.number().int().nonnegative().nullable(),
    completionTokens: z.number().int().nonnegative().nullable(),
    totalTokens: z.number().int().nonnegative().nullable(),
    cacheHit: z.boolean(),
    outcome: aiOutcomeSchema,
    fallbackUsed: z.boolean(),
    fallbackReason: aiFallbackReasonSchema.nullable(),
    artifactStates: z.object({
      clinicalSynthesis: z.object({
        artifactType: z.literal("clinical_synthesis"),
        state: summaryArtifactStateSchema,
        source: summaryContentSourceSchema,
        outcome: aiOutcomeSchema,
        fallbackUsed: z.boolean(),
        fallbackReason: aiFallbackReasonSchema.nullable(),
      }),
      sbar: z.object({
        artifactType: z.literal("sbar"),
        state: summaryArtifactStateSchema,
        source: summaryContentSourceSchema,
        outcome: aiOutcomeSchema,
        fallbackUsed: z.boolean(),
        fallbackReason: aiFallbackReasonSchema.nullable(),
      }),
      messageDraft: z.object({
        artifactType: z.literal("message_draft"),
        state: summaryArtifactStateSchema,
        source: summaryContentSourceSchema,
        outcome: aiOutcomeSchema,
        fallbackUsed: z.boolean(),
        fallbackReason: aiFallbackReasonSchema.nullable(),
      }),
      chartNoteDraft: z.object({
        artifactType: z.literal("chart_note_draft"),
        state: summaryArtifactStateSchema,
        source: summaryContentSourceSchema,
        outcome: aiOutcomeSchema,
        fallbackUsed: z.boolean(),
        fallbackReason: aiFallbackReasonSchema.nullable(),
      }),
    }),
  }),
});

// ---------------------
// Type exports
// ---------------------

export type Checklist = z.infer<typeof checklistSchema>;
export type Responses = z.infer<typeof responsesSchema>;
export type Readiness = z.infer<typeof readinessSchema>;
export type OrganizationSettings = z.infer<typeof organizationSettingsSchema>;
export type ProviderMetadata = z.infer<typeof providerMetadataSchema>;
export type SummaryArtifact = z.infer<typeof summaryArtifactSchema>;
