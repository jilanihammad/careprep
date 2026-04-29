import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@careprep/db";
import type { ISummaryRepository } from "../interfaces/summary-repository.interface.js";
import type { IReadinessService } from "../../readiness/interfaces/readiness-service.interface.js";
import type { ReadinessResult } from "../../readiness/types/readiness.types.js";
import { SummaryGuardrailBlockedError, SummaryService } from "../services/summary.service.js";
import { buildSummaryGenerationInput } from "../services/summary-builder.service.js";

function buildMockPrisma(overrides: Record<string, unknown> = {}) {
  const session = {
    id: "sess-001",
    facilityId: "facility-001",
    patientId: "patient-001",
    userId: "user-001",
    complaintCategoryId: "cat-001",
    chiefComplaintText: "Shortness of breath after therapy",
    mode: "RAPID",
    priority: "URGENT",
    status: "READY",
    checklistJson: {
      sections: [
        {
          title: "Assessment",
          questions: [
            { id: "vitals", text: "Current vitals", required: true },
            { id: "baseline", text: "What changed from baseline?", required: false },
          ],
        },
      ],
    },
    responsesJson: {
      answers: {
        vitals: { value: "BP 146/82, HR 102, SpO2 91% on 2L", answeredAt: new Date().toISOString() },
        baseline: { value: "Needs more oxygen than usual.", answeredAt: new Date().toISOString() },
      },
    },
    readinessJson: null,
    synthesisJson: null,
    clinicianRecommendation: null,
    summaryText: null,
    handoffText: null,
    providerMetadata: {},
    patient: {
      nameEncrypted: "enc:Alice_Johnson",
      roomNumber: "101A",
      mrn: "MRN-001",
      dobEncrypted: "enc:1943-06-01",
      allergiesEncrypted: "enc:Penicillin",
      codeStatusEncrypted: "enc:Full Code",
    },
    complaintCategory: {
      code: "SHORTNESS_OF_BREATH",
      label: "Shortness of Breath",
    },
    ...overrides,
  };

  return {
    session: {
      findUnique: vi.fn().mockResolvedValue(session),
      findFirst: vi.fn().mockResolvedValue(session),
    },
  } as unknown as PrismaClient;
}

function buildMockRepo(overrides: Partial<ISummaryRepository> = {}): ISummaryRepository {
  return {
    getSession: vi.fn().mockResolvedValue({
      synthesisJson: null,
      clinicianRecommendation: null,
      summaryText: null,
      handoffText: null,
    }),
    saveSummary: vi.fn().mockResolvedValue(undefined),
    updateRecommendation: vi.fn().mockResolvedValue(undefined),
    updateProviderResponse: vi.fn().mockResolvedValue(1),
    ...overrides,
  };
}

function buildReadiness(status: "READY" | "BLOCKED" = "READY"): ReadinessResult {
  return {
    sessionId: "sess-001",
    status,
    blockers:
      status === "BLOCKED"
        ? [
            {
              code: "MISSING_REQUIRED_FIELD",
              message: "Current vitals are required before summary generation.",
              label: "Current vitals",
              section: "Assessment",
              questionId: "vitals",
            },
          ]
        : [],
    warnings: [],
    proceed: {
      summaryGeneration:
        status === "BLOCKED"
          ? "blocked"
          : "allowed",
    },
    evaluatedAt: new Date().toISOString(),
    score: status === "BLOCKED" ? 0 : 2,
    maxScore: 2,
    emergency: { active: false, protocol: null },
  };
}

function buildMockReadinessService(
  result = buildReadiness("READY"),
): IReadinessService {
  return {
    evaluate: vi.fn().mockResolvedValue(result),
    override: vi.fn(),
  };
}

describe("summary-builder service", () => {
  it("builds summary generation input from checklist responses", async () => {
    const prisma = buildMockPrisma();
    const session = await prisma.session.findUnique({ where: { id: "sess-001" } });
    const input = buildSummaryGenerationInput(
      session as never,
      buildReadiness("READY"),
      "Request provider callback for worsening oxygen needs.",
    );

    expect(input.sourceFacts.patientName).toBe("Alice Johnson");
    expect(input.sourceFacts.vitals[0]?.value).toContain("SpO2 91%");
    expect(input.promptContext.derivedContext.missingCriticalData).toHaveLength(0);
    expect(input.promptContext.currentConcern.recommendation).toContain("Request provider callback");
  });
});

describe("SummaryService", () => {
  let prisma: PrismaClient;
  let repo: ISummaryRepository;
  let readinessService: IReadinessService;
  let llmService: { generateSummary: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    prisma = buildMockPrisma();
    repo = buildMockRepo();
    readinessService = buildMockReadinessService();
    llmService = {
      generateSummary: vi.fn().mockResolvedValue({
        data: {
          clinicalSynthesis: {
            keyFindings: ["Resident is more short of breath than baseline."],
            urgencyRationale: ["SpO2 is 91% despite supplemental oxygen."],
            conciseNarrative:
              "Resident developed increased work of breathing after therapy and now needs more oxygen than usual.",
          },
          communication: {
            sbar: {
              situation: "Calling about increased shortness of breath after therapy.",
              background: "Resident now needs more oxygen than usual.",
              assessment: "SpO2 is 91% on 2L with visible work of breathing.",
            },
          },
        },
        provider: "mock",
        model: "mock-v1",
        promptId: "generate-summary",
        promptVersion: 1,
        generatedAt: new Date().toISOString(),
        latencyMs: 42,
        promptTokens: 10,
        completionTokens: 20,
        totalTokens: 30,
        tokensUsed: 30,
        fallbackUsed: false,
        fallbackReason: null,
        providerState: "available",
        cacheHit: false,
        disclaimer: "mock",
      }),
    };
  });

  it("generates a canonical synthesis payload and preserves clinician-authored recommendation", async () => {
    const service = new SummaryService(repo, prisma, readinessService, llmService as never);

    const result = await service.generate({
      sessionId: "sess-001",
      userId: "user-001",
      nurseRecommendation: "Request provider callback for worsening oxygen needs.",
    });

    expect(result.state).toBe("READY");
    expect(result.clinicianAuthored.status).toBe("provided");
    expect(result.providerBrief?.text).toContain("Resident developed increased work of breathing");
    expect(result.decisionNeeded?.text).toBe("Request provider callback for worsening oxygen needs.");
    expect(result.communication?.sbar.segments.find((segment) => segment.key === "recommendation")?.source).toBe(
      "clinician_authored",
    );
    expect(result.clinicalSynthesis?.keyFindings.items[0]?.source).toBe("ai_generated");
    expect(repo.saveSummary).toHaveBeenCalledOnce();
  });

  it("falls back to a persisted clinician recommendation when generate receives an empty string", async () => {
    vi.mocked(repo.getSession).mockResolvedValueOnce({
      synthesisJson: null,
      clinicianRecommendation: "Persisted provider callback request.",
      summaryText: null,
      handoffText: null,
    });
    const service = new SummaryService(repo, prisma, readinessService, llmService as never);

    const result = await service.generate({
      sessionId: "sess-001",
      userId: "user-001",
      nurseRecommendation: "",
    });

    expect(result.clinicianAuthored.recommendation).toBe("Persisted provider callback request.");
    expect(result.communication?.sbar.segments.find((segment) => segment.key === "recommendation")?.text).toBe(
      "Persisted provider callback request.",
    );
  });

  it("falls back per artifact when the AI payload is incomplete", async () => {
    llmService.generateSummary.mockResolvedValueOnce({
      data: {
        clinicalSynthesis: null,
        communication: {
          sbar: {
            situation: "Calling about increased shortness of breath after therapy.",
            background: "Resident now needs more oxygen than usual.",
            assessment: "SpO2 is 91% on 2L with visible work of breathing.",
          },
        },
      },
      provider: "mock",
      model: "mock-v1",
      promptId: "generate-summary",
      promptVersion: 1,
      generatedAt: new Date().toISOString(),
      latencyMs: 42,
      promptTokens: 10,
      completionTokens: 20,
      totalTokens: 30,
      tokensUsed: 30,
      fallbackUsed: false,
      fallbackReason: null,
      providerState: "available",
      cacheHit: false,
      disclaimer: "mock",
    });

    const service = new SummaryService(repo, prisma, readinessService, llmService as never);
    const result = await service.generate({
      sessionId: "sess-001",
      userId: "user-001",
      nurseRecommendation: "",
    });

    expect(result.clinicalSynthesis?.keyFindings.state).toBe("fallback");
    expect(result.communication?.sbar.state).toBe("generated");
    expect(result.communication?.messageDraft?.state).toBe("fallback");
    expect(result.provenance.fallbackUsed).toBe(true);
  });

  it("rejects questionnaire-style provider briefs and falls back to deterministic briefing text", async () => {
    llmService.generateSummary.mockResolvedValueOnce({
      data: {
        providerBrief:
          "GI Conc. Captured findings include any abdominal distension or tenderness?: no; what is the GI complaint?: diarrhea; when was the last bowel movement?: 2026-04-25T06:10:00.000Z.",
        communication: {
          sbar: {
            situation: "Calling about diarrhea.",
            background: "Resident reports loose stool.",
            assessment: "No abdominal tenderness reported.",
          },
        },
      },
      provider: "mock",
      model: "mock-v1",
      promptId: "generate-summary",
      promptVersion: 1,
      generatedAt: new Date().toISOString(),
      latencyMs: 42,
      promptTokens: 10,
      completionTokens: 20,
      totalTokens: 30,
      tokensUsed: 30,
      fallbackUsed: false,
      fallbackReason: null,
      providerState: "available",
      cacheHit: false,
      disclaimer: "mock",
    });

    const service = new SummaryService(repo, prisma, readinessService, llmService as never);
    const result = await service.generate({
      sessionId: "sess-001",
      userId: "user-001",
      nurseRecommendation: "Request provider review of the new GI symptoms.",
    });

    expect(result.providerBrief?.text).not.toContain("Captured findings include");
    expect(result.providerBrief?.text).not.toContain("what is the GI complaint");
    expect(result.providerBrief?.text).toContain("Request provider review of the new GI symptoms.");
    expect(result.providerBrief?.source).toBe("template_fallback");
  });

  it("blocks generation when deterministic guardrails do not allow summary generation", async () => {
    const service = new SummaryService(
      repo,
      prisma,
      buildMockReadinessService(buildReadiness("BLOCKED")),
      llmService as never,
    );

    await expect(
      service.generate({
        sessionId: "sess-001",
        userId: "user-001",
      }),
    ).rejects.toBeInstanceOf(SummaryGuardrailBlockedError);
  });

  it("returns generation-blocked state when no artifact exists and guardrails block progress", async () => {
    const service = new SummaryService(
      repo,
      prisma,
      buildMockReadinessService(buildReadiness("BLOCKED")),
      llmService as never,
    );

    const result = await service.getBySessionId("sess-001");
    expect(result.state).toBe("GENERATION_BLOCKED");
    expect(result.guardrails.missingCriticalData[0]?.label).toBe("Current vitals");
  });

  it("persists recommendation edits before generation", async () => {
    const service = new SummaryService(repo, prisma, readinessService, llmService as never);
    vi.mocked(repo.getSession).mockResolvedValueOnce({
      synthesisJson: null,
      clinicianRecommendation: "Request provider callback for worsening oxygen needs.",
      summaryText: null,
      handoffText: null,
    });

    const result = await service.updateRecommendation(
      "sess-001",
      "Request provider callback for worsening oxygen needs.",
    );

    expect(repo.updateRecommendation).toHaveBeenCalledWith({
      sessionId: "sess-001",
      facilityId: undefined,
      clinicianRecommendation: "Request provider callback for worsening oxygen needs.",
    });
    expect(result.clinicianAuthored.status).toBe("provided");
  });

  it("overlays recommendation edits onto an existing READY artifact without regeneration", async () => {
    const service = new SummaryService(repo, prisma, readinessService, llmService as never);
    vi.mocked(repo.getSession).mockResolvedValue({
      synthesisJson: {
        sourceFacts: {
          patientName: "Alice Johnson",
          patientRoom: "101A",
          patientMrn: "MRN-001",
          chiefComplaint: "Shortness of breath after therapy",
          mode: "RAPID",
          priority: "URGENT",
          vitals: [],
          answeredResponses: [],
          urgencySupportFacts: ["Priority: URGENT"],
        },
        guardrails: {
          status: "READY",
          missingCriticalData: [],
          warnings: [],
          emergency: { active: false, protocol: null },
        },
        clinicalSynthesis: {
          keyFindings: { state: "generated", items: [] },
          urgencyRationale: { state: "generated", items: [] },
          conciseNarrative: { text: "Existing synthesis.", source: "ai_generated" },
        },
        communication: {
          sbar: {
            label: "SBAR",
            state: "generated",
            segments: [
              { key: "situation", label: "Situation", text: "Existing situation.", source: "ai_generated" },
              { key: "recommendation", label: "Recommendation", text: "Old recommendation", source: "clinician_authored" },
            ],
            text: "Situation: Existing situation.\nRecommendation: Old recommendation",
          },
          messageDraft: {
            label: "Secure message",
            state: "generated",
            segments: [
              { key: "opening", label: "Opening", text: "Existing opening.", source: "ai_generated" },
              { key: "recommendation", label: "Recommendation", text: "Old recommendation", source: "clinician_authored" },
            ],
            text: "Opening: Existing opening. Recommendation: Old recommendation",
          },
          chartNoteDraft: {
            label: "Chart note",
            state: "generated",
            segments: [
              { key: "subjective", label: "Subjective", text: "Existing subjective.", source: "ai_generated" },
              { key: "recommendation", label: "Recommendation", text: "Old recommendation", source: "clinician_authored" },
            ],
            text: "Subjective: Existing subjective.\nRecommendation: Old recommendation",
          },
        },
        provenance: {
          version: 1,
          generatedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          provider: "mock",
          model: "mock-v1",
          promptId: "generate-summary",
          promptVersion: 1,
          providerState: "available",
          latencyMs: 42,
          cacheHit: false,
          fallbackUsed: false,
          fallbackReason: null,
          artifactStates: {
            clinicalSynthesis: { state: "generated", source: "ai_generated", fallbackUsed: false, fallbackReason: null },
            sbar: { state: "generated", source: "ai_generated", fallbackUsed: false, fallbackReason: null },
            messageDraft: { state: "generated", source: "ai_generated", fallbackUsed: false, fallbackReason: null },
            chartNoteDraft: { state: "generated", source: "ai_generated", fallbackUsed: false, fallbackReason: null },
          },
        },
      },
      clinicianRecommendation: "Call provider now for worsening oxygen needs.",
      summaryText: "Existing synthesis.",
      handoffText: "Situation: Existing situation.\nRecommendation: Old recommendation",
    });

    const result = await service.updateRecommendation(
      "sess-001",
      "Call provider now for worsening oxygen needs.",
    );

    expect(result.communication?.sbar.segments.find((segment) => segment.key === "recommendation")?.text).toBe(
      "Call provider now for worsening oxygen needs.",
    );
    expect(result.communication?.messageDraft?.text).toContain(
      "Call provider now for worsening oxygen needs.",
    );
    expect(result.legacy.handoffText).toContain("Call provider now for worsening oxygen needs.");
  });

  it("scopes provider response updates and reads to the authenticated facility", async () => {
    const service = new SummaryService(repo, prisma, readinessService, llmService as never);

    await service.updateProviderResponse(
      "sess-001",
      "facility-001",
      "user-001",
      "Start clear liquids and call back if pain worsens.",
    );

    expect(prisma.session.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "sess-001", facilityId: "facility-001" },
      }),
    );
    expect(repo.updateProviderResponse).toHaveBeenCalledWith({
      sessionId: "sess-001",
      facilityId: "facility-001",
      userId: "user-001",
      providerResponse: "Start clear liquids and call back if pain worsens.",
    });
    expect(repo.getSession).toHaveBeenCalledWith("sess-001", "facility-001");
  });
});
