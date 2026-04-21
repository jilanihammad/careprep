import { describe, it, expect } from "vitest";
import {
  checklistSchema,
  responsesSchema,
  readinessSchema,
  organizationSettingsSchema,
  providerMetadataSchema,
} from "@careprep/shared";

// ---------------------
// checklistSchema
// ---------------------

describe("checklistSchema", () => {
  const validChecklist = {
    version: 1,
    sections: [
      {
        id: "vitals",
        title: "Vital Signs",
        questions: [
          { id: "q1", text: "Blood pressure?", type: "NUMERIC", required: true },
          { id: "q2", text: "Temperature?", type: "NUMERIC", required: true, answer: 98.6 },
        ],
      },
    ],
  };

  it("accepts valid checklist data", () => {
    const result = checklistSchema.safeParse(validChecklist);
    expect(result.success).toBe(true);
  });

  it("accepts checklist with empty sections array", () => {
    const result = checklistSchema.safeParse({ version: 1, sections: [] });
    expect(result.success).toBe(true);
  });

  it("rejects missing version", () => {
    const result = checklistSchema.safeParse({ sections: [] });
    expect(result.success).toBe(false);
  });

  it("rejects non-integer version", () => {
    const result = checklistSchema.safeParse({ version: 1.5, sections: [] });
    expect(result.success).toBe(false);
  });

  it("rejects missing sections", () => {
    const result = checklistSchema.safeParse({ version: 1 });
    expect(result.success).toBe(false);
  });

  it("rejects question missing required field", () => {
    const bad = {
      version: 1,
      sections: [
        {
          id: "s1",
          title: "Section",
          questions: [{ id: "q1", text: "Question?" }], // missing type and required
        },
      ],
    };
    const result = checklistSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });
});

// ---------------------
// responsesSchema
// ---------------------

describe("responsesSchema", () => {
  const validResponses = {
    version: 1,
    answers: {
      q1: { value: "120/80", answeredAt: "2024-01-15T10:30:00Z" },
      q2: { value: 98.6, answeredAt: "2024-01-15T10:31:00Z", skipped: false },
    },
  };

  it("accepts valid responses data", () => {
    const result = responsesSchema.safeParse(validResponses);
    expect(result.success).toBe(true);
  });

  it("accepts responses with empty answers", () => {
    const result = responsesSchema.safeParse({ version: 1, answers: {} });
    expect(result.success).toBe(true);
  });

  it("rejects missing answeredAt in an answer", () => {
    const bad = {
      version: 1,
      answers: { q1: { value: "test" } }, // missing answeredAt
    };
    const result = responsesSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });

  it("rejects missing version", () => {
    const result = responsesSchema.safeParse({ answers: {} });
    expect(result.success).toBe(false);
  });
});

// ---------------------
// readinessSchema
// ---------------------

describe("readinessSchema", () => {
  const validReadiness = {
    status: "READY_WITH_WARNINGS" as const,
    blockers: [],
    warnings: [
      {
        code: "MISSING_OPTIONAL_CONTEXT",
        message: "Baseline oxygen flow is recommended.",
        label: "Baseline oxygen flow",
        section: "Respiratory",
        questionId: "oxygen-flow",
      },
    ],
    proceed: {
      summaryGeneration: "allowed" as const,
    },
    evaluatedAt: "2026-04-21T18:00:00.000Z",
    score: 85,
    maxScore: 100,
    emergency: {
      active: false,
      protocol: null,
    },
  };

  it("accepts valid readiness data", () => {
    const result = readinessSchema.safeParse(validReadiness);
    expect(result.success).toBe(true);
  });

  it("accepts readiness with empty flags and breakdown", () => {
    const result = readinessSchema.safeParse({
      status: "BLOCKED",
      blockers: [
        {
          code: "MISSING_REQUIRED_FIELD",
          message: "Current vitals are required.",
          label: "Current vitals",
          section: "Assessment",
          questionId: "vitals",
        },
      ],
      warnings: [],
      proceed: {
        summaryGeneration: "blocked",
      },
      evaluatedAt: "2026-04-21T18:05:00.000Z",
      score: 0,
      maxScore: 100,
      emergency: {
        active: false,
        protocol: null,
      },
    });
    expect(result.success).toBe(true);
  });

  it("rejects negative score", () => {
    const bad = { ...validReadiness, score: -1 };
    const result = readinessSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });

  it("rejects invalid readiness status", () => {
    const bad = {
      ...validReadiness,
      status: "CRITICAL",
    };
    const result = readinessSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });

  it("rejects missing maxScore", () => {
    const { maxScore: _, ...bad } = validReadiness;
    void _;
    const result = readinessSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });
});

// ---------------------
// organizationSettingsSchema
// ---------------------

describe("organizationSettingsSchema", () => {
  const validSettings = {
    sessionTimeoutMinutes: 30,
    defaultMode: "RAPID" as const,
    emergencyProtocol: {
      enabled: true,
      notifyRoles: ["CHARGE_NURSE"],
      escalationMinutes: 15,
    },
  };

  it("accepts valid organization settings", () => {
    const result = organizationSettingsSchema.safeParse(validSettings);
    expect(result.success).toBe(true);
  });

  it("accepts settings with optional customBranding", () => {
    const withBranding = {
      ...validSettings,
      customBranding: {
        primaryColor: "#3B82F6",
        facilityName: "Sunrise Senior Living",
      },
    };
    const result = organizationSettingsSchema.safeParse(withBranding);
    expect(result.success).toBe(true);
  });

  it("rejects invalid defaultMode", () => {
    const bad = { ...validSettings, defaultMode: "TURBO" };
    const result = organizationSettingsSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });

  it("rejects missing emergencyProtocol", () => {
    const { emergencyProtocol: _, ...bad } = validSettings;
    void _;
    const result = organizationSettingsSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });

  it("rejects non-positive sessionTimeoutMinutes", () => {
    const bad = { ...validSettings, sessionTimeoutMinutes: 0 };
    const result = organizationSettingsSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });
});

// ---------------------
// providerMetadataSchema
// ---------------------

describe("providerMetadataSchema", () => {
  const validMetadata = {
    version: 1,
    idempotencyKey: "session-001",
    isEmergency: false,
    emergencyProtocol: null,
    lastActiveAt: "2026-04-21T18:00:00.000Z",
    aiChecklist: {
      artifactType: "checklist_augmentation" as const,
      aiSuggestionsPresent: true,
      aiSuggestionCount: 2,
      outcome: "success" as const,
      fallbackUsed: false,
      fallbackReason: null,
      provider: "openai",
      model: "gpt-4.1-mini",
      promptId: "generate-checklist",
      promptVersion: 1,
      generatedAt: "2026-04-21T18:00:00.000Z",
      latencyMs: 2340,
      promptTokens: 1500,
      completionTokens: 800,
      totalTokens: 2300,
      providerState: "available" as const,
      cacheHit: false,
    },
  };

  it("accepts valid provider metadata", () => {
    const result = providerMetadataSchema.safeParse(validMetadata);
    expect(result.success).toBe(true);
  });

  it("accepts backward-compatible mirrored fields via passthrough", () => {
    const result = providerMetadataSchema.safeParse({
      ...validMetadata,
      model: "legacy-openai",
      promptTokens: 0,
      completionTokens: 0,
    });
    expect(result.success).toBe(true);
  });

  it("rejects negative nested promptTokens", () => {
    const bad = {
      ...validMetadata,
      aiChecklist: {
        ...validMetadata.aiChecklist,
        promptTokens: -1,
      },
    };
    const result = providerMetadataSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });

  it("rejects invalid aiChecklist artifact type", () => {
    const bad = {
      ...validMetadata,
      aiChecklist: {
        ...validMetadata.aiChecklist,
        artifactType: "summary" as const,
      },
    };
    const result = providerMetadataSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });

  it("accepts provider metadata without aiChecklist", () => {
    const { aiChecklist: _, ...metadataWithoutAiChecklist } = validMetadata;
    void _;
    const result = providerMetadataSchema.safeParse(metadataWithoutAiChecklist);
    expect(result.success).toBe(true);
  });
});

// ---------------------
// JSONB validation middleware logic
// ---------------------

describe("JSONB validation middleware", () => {
  // We test the validation logic by directly importing the schemas
  // and confirming they catch bad data that would flow through the middleware.
  // The actual middleware integration is tested via the Prisma extension API.

  it("catches invalid checklistJson before it reaches DB", () => {
    const badChecklist = { version: "not-a-number", sections: "not-array" };
    const result = checklistSchema.safeParse(badChecklist);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.length).toBeGreaterThan(0);
    }
  });

  it("catches invalid responsesJson before it reaches DB", () => {
    const badResponses = { version: 1, answers: { q1: "not-an-object" } };
    const result = responsesSchema.safeParse(badResponses);
    expect(result.success).toBe(false);
  });

  it("catches invalid readinessJson before it reaches DB", () => {
    const badReadiness = { version: 1, score: "high" };
    const result = readinessSchema.safeParse(badReadiness);
    expect(result.success).toBe(false);
  });

  it("catches invalid organization settings before it reaches DB", () => {
    const badSettings = { sessionTimeoutMinutes: "forever", defaultMode: 42 };
    const result = organizationSettingsSchema.safeParse(badSettings);
    expect(result.success).toBe(false);
  });

  it("catches invalid providerMetadata before it reaches DB", () => {
    const badMeta = {
      aiChecklist: {
        artifactType: "checklist_augmentation",
        aiSuggestionsPresent: false,
        aiSuggestionCount: 0,
        outcome: "success",
        fallbackUsed: false,
        fallbackReason: null,
        provider: "openai",
        model: "gpt-4.1-mini",
        promptId: "generate-checklist",
        promptVersion: 1,
        generatedAt: "2026-04-21T18:00:00.000Z",
        latencyMs: 120,
        promptTokens: "many",
        completionTokens: 20,
        totalTokens: 140,
        providerState: "available",
        cacheHit: false,
      },
    };
    const result = providerMetadataSchema.safeParse(badMeta);
    expect(result.success).toBe(false);
  });
});
