import type { PrismaClient } from "@careprep/db";
import type { SummaryOutput, SummaryArtifact, GenerateSummaryInput } from "../types/summary.types.js";
import type { ISummaryService } from "../interfaces/summary-service.interface.js";
import type { ISummaryRepository } from "../interfaces/summary-repository.interface.js";
import type { IReadinessService } from "../../readiness/interfaces/readiness-service.interface.js";
import type { ReadinessResult } from "../../readiness/types/readiness.types.js";
import type { LLMService } from "../../llm/services/llm.service.js";
import type { SummaryResult } from "../../llm/types/llm.types.js";
import {
  ConflictError,
  NotFoundError,
  type AiFallbackReason,
  type AiOutcome,
  type SummaryArtifactState,
  type SummaryArtifactText,
  type SummaryContentSource,
  type SummaryCommunicationDraft,
  type SummaryCommunicationSegment,
} from "@careprep/shared";
import {
  buildSummaryGenerationInput,
  buildDeterministicClinicalFallback,
  buildFallbackChartNote,
  buildFallbackMessageDraft,
  buildFallbackSbar,
  buildLegacyHandoffText,
  buildLegacySummaryText,
  createArtifactState,
  createEmptyArtifact,
} from "./summary-builder.service.js";

const AWAITING_RECOMMENDATION = "Request provider guidance on the current change in condition.";

interface ProviderResponseState {
  text: string | null;
  updatedAt: Date | null;
  userId: string | null;
}

export class SummaryGuardrailBlockedError extends Error {
  constructor(public readonly guardrails: ReadinessResult) {
    super("Summary generation blocked by deterministic guardrails");
    this.name = "SummaryGuardrailBlockedError";
  }
}

export class SummaryService implements ISummaryService {
  private readonly generating = new Set<string>();

  constructor(
    private readonly repo: ISummaryRepository,
    private readonly prisma: PrismaClient,
    private readonly readinessService: IReadinessService,
    private readonly llmService: LLMService,
  ) {}

  async generate(input: GenerateSummaryInput): Promise<SummaryOutput> {
    if (this.generating.has(input.sessionId)) {
      throw new ConflictError("Summary generation already in progress for this session");
    }
    this.generating.add(input.sessionId);

    try {
      const session = await this.getSessionRecord(input.sessionId, input.facilityId);
      const guardrails = await this.readinessService.evaluate(input.sessionId);
      if ((guardrails.proceed?.summaryGeneration ?? "blocked") !== "allowed") {
        throw new SummaryGuardrailBlockedError(guardrails);
      }

      const persisted = await this.repo.getSession(input.sessionId, input.facilityId);
      const requestRecommendation = normalizeRecommendation(input.nurseRecommendation ?? null);
      const recommendation =
        requestRecommendation ??
        normalizeRecommendation(
          persisted?.clinicianRecommendation ?? session.clinicianRecommendation ?? null,
        );
      const generationInput = buildSummaryGenerationInput(session, guardrails, recommendation);
      const currentVersion =
        ((persisted?.synthesisJson as SummaryArtifact | null)?.provenance.version ?? 0);
      const synthesis = await this.generateArtifact(generationInput, currentVersion + 1, recommendation);
      this.logAiSummaryRuntime(input.sessionId, session.facilityId, synthesis);

      await this.repo.saveSummary({
        sessionId: input.sessionId,
        synthesis,
        clinicianRecommendation: recommendation,
        summaryText: buildLegacySummaryText(synthesis),
        handoffText: buildLegacyHandoffText(synthesis),
      });

      return this.buildOutput(input.sessionId, "READY", synthesis, recommendation, null);
    } finally {
      this.generating.delete(input.sessionId);
    }
  }

  async getBySessionId(sessionId: string, facilityId?: string): Promise<SummaryOutput> {
    const session = await this.getSessionRecord(sessionId, facilityId);
    const persisted = await this.repo.getSession(sessionId, facilityId);
    const recommendation = normalizeRecommendation(
      persisted?.clinicianRecommendation ?? session.clinicianRecommendation ?? null,
    );
    const providerResponse = persisted
      ? {
          text: normalizeRecommendation(persisted.providerResponseText),
          updatedAt: persisted.providerResponseUpdatedAt ?? null,
          userId: persisted.providerResponseUserId ?? null,
        }
      : null;

    if (persisted?.synthesisJson) {
      return this.buildOutput(
        sessionId,
        "READY",
        persisted.synthesisJson as SummaryArtifact,
        recommendation,
        providerResponse,
      );
    }

    const guardrails = await this.readinessService.evaluate(sessionId);
    const baseArtifact = createEmptyArtifact(0);
    const baseInput = buildSummaryGenerationInput(session, guardrails, recommendation);
    baseArtifact.sourceFacts = baseInput.sourceFacts;
    baseArtifact.guardrails = baseInput.guardrails;
    baseArtifact.provenance.updatedAt = new Date().toISOString();

    if (persisted?.summaryText || persisted?.handoffText) {
      const legacyArtifact = this.buildLegacyArtifact(
        baseArtifact,
        persisted.summaryText,
        persisted.handoffText,
      );
      return this.buildOutput(sessionId, "READY", legacyArtifact, recommendation, providerResponse);
    }

    if (this.generating.has(sessionId)) {
      return this.buildOutput(sessionId, "GENERATING", baseArtifact, recommendation, providerResponse);
    }

    if ((guardrails.proceed?.summaryGeneration ?? "blocked") !== "allowed") {
      return this.buildOutput(
        sessionId,
        "GENERATION_BLOCKED",
        baseArtifact,
        recommendation,
        providerResponse,
      );
    }

    return this.buildOutput(sessionId, "NO_ARTIFACT", baseArtifact, recommendation, providerResponse);
  }

  async updateRecommendation(
    sessionId: string,
    recommendation: string,
    facilityId?: string,
  ): Promise<SummaryOutput> {
    await this.getSessionRecord(sessionId, facilityId);
    await this.repo.updateRecommendation({
      sessionId,
      facilityId,
      clinicianRecommendation: normalizeRecommendation(recommendation),
    });
    return this.getBySessionId(sessionId, facilityId);
  }

  async updateProviderResponse(
    sessionId: string,
    facilityId: string,
    userId: string,
    providerResponse: string,
  ): Promise<SummaryOutput> {
    await this.getSessionRecord(sessionId, facilityId);
    if (!this.repo.updateProviderResponse) {
      throw new ConflictError("Provider response persistence is not configured");
    }
    const updateCount = await this.repo.updateProviderResponse({
      sessionId,
      facilityId,
      userId,
      providerResponse: normalizeRecommendation(providerResponse),
    });
    if (updateCount === 0) {
      throw new NotFoundError("Session", sessionId);
    }
    return this.getBySessionId(sessionId, facilityId);
  }

  async getHandoff(sessionId: string, facilityId?: string): Promise<SummaryOutput> {
    return this.getBySessionId(sessionId, facilityId);
  }

  private async generateArtifact(
    input: ReturnType<typeof buildSummaryGenerationInput>,
    version: number,
    recommendation: string | null,
  ): Promise<SummaryArtifact> {
    const fallbackRecommendation = recommendation ?? AWAITING_RECOMMENDATION;
    const fallbackClinical = buildDeterministicClinicalFallback(input);
    const fallbackSbar = buildFallbackSbar(input, fallbackRecommendation);
    const fallbackMessage = buildFallbackMessageDraft(input, fallbackRecommendation);
    const fallbackChart = buildFallbackChartNote(input, fallbackRecommendation);

    let llmResult:
      | Awaited<ReturnType<LLMService["generateSummary"]>>
      | null = null;
    let llmErrorReason: AiFallbackReason | null = null;

    try {
      llmResult = await this.llmService.generateSummary(input.promptContext);
    } catch (error) {
      llmErrorReason = error instanceof Error && error.message.includes("timed out")
        ? "timeout"
        : "provider_error";
    }

    const providerBrief = this.resolveProviderBrief(
      llmResult?.data,
      fallbackClinical,
      llmResult?.fallbackReason ?? llmErrorReason,
    );
    const decisionNeeded = this.resolveDecisionNeeded(
      input.promptContext.currentConcern.recommendation,
      input.promptContext.currentConcern.fallbackDecisionNeeded,
    );
    const sbar = this.resolveSbar(
      llmResult?.data,
      fallbackSbar,
      fallbackRecommendation,
      llmResult?.fallbackReason ?? llmErrorReason,
    );
    const messageDraft = this.resolveMessageDraft(
      llmResult?.data,
      fallbackMessage,
      fallbackRecommendation,
      llmResult?.fallbackReason ?? llmErrorReason,
    );
    const chartNoteDraft = this.resolveChartNoteDraft(
      llmResult?.data,
      fallbackChart,
      fallbackRecommendation,
      llmResult?.fallbackReason ?? llmErrorReason,
    );
    const derivedContext = this.buildDerivedContextArtifact(input);
    const chartContext = this.buildChartContextArtifact(input);
    const generatedKeyFindings =
      llmResult?.data?.clinicalSynthesis?.keyFindings?.filter(isNonEmptyString) ?? [];
    const generatedUrgencyRationale =
      llmResult?.data?.clinicalSynthesis?.urgencyRationale?.filter(isNonEmptyString) ?? [];
    const fallbackKeyFindingState: SummaryArtifactState =
      derivedContext.keyPositives.items.length > 0
        ? providerBrief.state === "generated"
          ? "generated"
          : "fallback"
        : "omitted";
    const fallbackUrgencyState: SummaryArtifactState =
      generatedUrgencyRationale.length > 0 ||
      derivedContext.changedFromBaseline.items.length > 0 ||
      derivedContext.riskFactors.items.length > 0 ||
      derivedContext.missingCriticalData.items.length > 0
        ? generatedUrgencyRationale.length > 0 || providerBrief.state === "generated"
          ? "generated"
          : "fallback"
        : "omitted";
    const clinicalSynthesis = {
      keyFindings:
        generatedKeyFindings.length > 0
          ? {
              items: generatedKeyFindings.map((text) => ({
                text: sanitizeGeneratedText(text),
                source: "ai_generated" as const,
              })),
              state: "generated" as const,
            }
          : {
              items: derivedContext.keyPositives.items.map((item) => ({
                ...item,
                source: providerBrief.state === "generated" ? item.source : ("template_fallback" as const),
              })),
              state: fallbackKeyFindingState,
            },
      urgencyRationale: {
        items:
          generatedUrgencyRationale.length > 0
            ? generatedUrgencyRationale.map((text) => ({
                text: sanitizeGeneratedText(text),
                source: "ai_generated" as const,
              }))
            : [
                ...derivedContext.changedFromBaseline.items,
                ...derivedContext.riskFactors.items,
                ...derivedContext.missingCriticalData.items.map((item) => ({
                  text: item.text,
                  source: item.source,
                })),
              ].slice(0, 4),
        state:
          fallbackUrgencyState,
      },
      conciseNarrative: {
        text: providerBrief.text,
        source: providerBrief.source,
      },
    };

    const anyFallback =
      providerBrief.state === "fallback" ||
      sbar.state === "fallback" ||
      messageDraft.state === "fallback" ||
      chartNoteDraft.state === "fallback";
    const overallOutcome: AiOutcome =
      llmResult?.outcome === "disabled"
        ? "disabled"
        : llmResult?.outcome === "error"
          ? "error"
          : anyFallback
            ? "fallback"
            : "success";

    return {
      sourceFacts: input.sourceFacts,
      guardrails: input.guardrails,
      providerBrief,
      decisionNeeded,
      derivedContext,
      chartContext,
      clinicalSynthesis,
      communication: {
        sbar,
        messageDraft,
        chartNoteDraft,
      },
      provenance: {
        artifactType: "clinical_synthesis",
        version,
        generatedAt: llmResult?.generatedAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        provider: llmResult?.provider ?? (anyFallback ? "deterministic" : null),
        model: llmResult?.model ?? (anyFallback ? "template-fallback" : null),
        promptId: llmResult?.promptId ?? null,
        promptVersion: llmResult?.promptVersion ?? null,
        providerState: llmResult?.providerState ?? (anyFallback ? "unavailable" : null),
        latencyMs: llmResult?.latencyMs ?? null,
        promptTokens: llmResult?.promptTokens ?? null,
        completionTokens: llmResult?.completionTokens ?? null,
        totalTokens: llmResult?.totalTokens ?? null,
        cacheHit: llmResult?.cacheHit ?? false,
        outcome: overallOutcome,
        fallbackUsed: anyFallback || llmResult?.fallbackUsed === true,
        fallbackReason: llmResult?.fallbackReason ?? llmErrorReason,
        artifactStates: {
          clinicalSynthesis: createArtifactState(
            "clinical_synthesis",
            providerBrief.state,
            providerBrief.state === "generated" ? "ai_generated" : "template_fallback",
            providerBrief.state === "generated" ? "success" : overallOutcome,
            providerBrief.state === "fallback" ? llmResult?.fallbackReason ?? llmErrorReason : null,
          ),
          sbar: createArtifactState(
            "sbar",
            sbar.state,
            sbar.state === "generated" ? "ai_generated" : "template_fallback",
            sbar.state === "generated" ? "success" : overallOutcome,
            sbar.state === "fallback" ? llmResult?.fallbackReason ?? llmErrorReason : null,
          ),
          messageDraft: createArtifactState(
            "message_draft",
            messageDraft.state,
            messageDraft.state === "generated" ? "ai_generated" : "template_fallback",
            messageDraft.state === "generated" ? "success" : overallOutcome,
            messageDraft.state === "fallback" ? llmResult?.fallbackReason ?? llmErrorReason : null,
          ),
          chartNoteDraft: createArtifactState(
            "chart_note_draft",
            chartNoteDraft.state,
            chartNoteDraft.state === "generated" ? "ai_generated" : "template_fallback",
            chartNoteDraft.state === "generated" ? "success" : overallOutcome,
            chartNoteDraft.state === "fallback" ? llmResult?.fallbackReason ?? llmErrorReason : null,
          ),
        },
      },
    };
  }

  private resolveProviderBrief(
    llmData: SummaryResult | null | undefined,
    fallback: ReturnType<typeof buildDeterministicClinicalFallback>,
    _fallbackReason: string | null,
  ): SummaryArtifactText {
    const generated =
      llmData?.providerBrief?.trim() ?? llmData?.clinicalSynthesis?.conciseNarrative?.trim();
    if (generated && isAcceptableGeneratedText(generated)) {
      return {
        text: sanitizeGeneratedText(generated),
        source: "ai_generated",
        state: "generated",
      };
    }

    return fallback.providerBrief;
  }

  private resolveDecisionNeeded(
    recommendation: string | null,
    fallbackDecisionNeeded: string,
  ): SummaryArtifactText {
    return {
      text: recommendation ?? fallbackDecisionNeeded,
      source: recommendation ? "clinician_authored" : "template_fallback",
      state: recommendation ? "generated" : "fallback",
    };
  }

  private buildDerivedContextArtifact(input: ReturnType<typeof buildSummaryGenerationInput>) {
    return {
      keyPositives: {
        items: input.promptContext.derivedContext.keyPositives.map((text) => ({
          text,
          source: "deterministic" as const,
        })),
        state:
          input.promptContext.derivedContext.keyPositives.length > 0
            ? ("generated" as const)
            : ("omitted" as const),
      },
      keyNegatives: {
        items: input.promptContext.derivedContext.keyNegatives.map((text) => ({
          text,
          source: "deterministic" as const,
        })),
        state:
          input.promptContext.derivedContext.keyNegatives.length > 0
            ? ("generated" as const)
            : ("omitted" as const),
      },
      changedFromBaseline: {
        items: input.promptContext.derivedContext.changedFromBaseline.map((text) => ({
          text,
          source: "deterministic" as const,
        })),
        state:
          input.promptContext.derivedContext.changedFromBaseline.length > 0
            ? ("generated" as const)
            : ("omitted" as const),
      },
      riskFactors: {
        items: input.promptContext.derivedContext.riskFactors.map((text) => ({
          text,
          source: "deterministic" as const,
        })),
        state:
          input.promptContext.derivedContext.riskFactors.length > 0
            ? ("generated" as const)
            : ("omitted" as const),
      },
      missingCriticalData: {
        items: input.promptContext.derivedContext.missingCriticalData.map((text) => ({
          text,
          source: "deterministic" as const,
          severity: "important" as const,
        })),
        state:
          input.promptContext.derivedContext.missingCriticalData.length > 0
            ? ("generated" as const)
            : ("omitted" as const),
      },
    };
  }

  private buildChartContextArtifact(input: ReturnType<typeof buildSummaryGenerationInput>) {
    return {
      diagnoses: {
        items: input.promptContext.chartContext.diagnoses.map((text) => ({
          text,
          source: "deterministic" as const,
        })),
        availability:
          input.promptContext.chartContext.diagnoses.length > 0
            ? ("available" as const)
            : ("unavailable" as const),
        note:
          input.promptContext.chartContext.diagnoses.length > 0
            ? null
            : "Diagnoses are not connected in this environment.",
      },
      medications: {
        items: input.promptContext.chartContext.medications.map((text) => ({
          text,
          source: "deterministic" as const,
        })),
        availability:
          input.promptContext.chartContext.medications.length > 0
            ? ("available" as const)
            : ("unavailable" as const),
        note:
          input.promptContext.chartContext.medications.length > 0
            ? null
            : "Medication data is not connected in this environment.",
      },
      recentChanges: {
        items: input.promptContext.chartContext.recentChanges.map((text) => ({
          text,
          source: "deterministic" as const,
        })),
        availability:
          input.promptContext.chartContext.recentChanges.length > 0
            ? ("available" as const)
            : ("unavailable" as const),
        note:
          input.promptContext.chartContext.recentChanges.length > 0
            ? null
            : "Recent chart changes are not connected in this environment.",
      },
      recentEvents: {
        items: input.promptContext.chartContext.recentEvents.map((text) => ({
          text,
          source: "deterministic" as const,
        })),
        availability:
          input.promptContext.chartContext.recentEvents.length > 0
            ? ("available" as const)
            : ("unavailable" as const),
        note:
          input.promptContext.chartContext.recentEvents.length > 0
            ? null
            : "Recent chart events are not connected in this environment.",
      },
      baseline: {
        items: input.promptContext.chartContext.baseline.map((text) => ({
          text,
          source: "deterministic" as const,
        })),
        availability:
          input.promptContext.chartContext.baseline.length > 0
            ? ("available" as const)
            : ("unavailable" as const),
        note:
          input.promptContext.chartContext.baseline.length > 0
            ? null
            : "Baseline chart context is not connected in this environment.",
      },
      trends: {
        items: input.promptContext.chartContext.trends.map((text) => ({
          text,
          source: "deterministic" as const,
        })),
        availability:
          input.promptContext.chartContext.trends.length > 0
            ? ("available" as const)
            : ("unavailable" as const),
        note:
          input.promptContext.chartContext.trends.length > 0
            ? null
            : "Trend data is not connected in this environment.",
      },
    };
  }

  private resolveSbar(
    llmData: SummaryResult | null | undefined,
    fallback: SummaryCommunicationDraft,
    recommendation: string,
    _fallbackReason: string | null,
  ): SummaryCommunicationDraft {
    const generated = llmData?.communication?.sbar;
    const sections = [
      { key: "situation", label: "Situation", text: generated?.situation },
      { key: "background", label: "Background", text: generated?.background },
      { key: "assessment", label: "Assessment", text: generated?.assessment },
    ];

    if (sections.every((section) => isNonEmptyString(section.text))) {
      const segments: SummaryCommunicationSegment[] = [
        ...sections.map((section) => ({
          key: section.key,
          label: section.label,
          text: section.text!.trim(),
          source: "ai_generated" as const,
        })),
        {
          key: "recommendation",
          label: "Recommendation",
          text: recommendation,
          source: this.getRecommendationSource(recommendation),
        },
      ];
      return {
        label: "SBAR",
        state: "generated",
        segments,
        text: segments.map((segment) => `${segment.label}: ${segment.text}`).join("\n"),
      };
    }

    return {
      ...fallback,
      state: "fallback",
      text: fallback.text,
      segments: fallback.segments.map((segment) =>
        segment.key === "recommendation"
          ? { ...segment, text: recommendation, source: this.getRecommendationSource(recommendation) }
          : segment,
      ),
    };
  }

  private resolveMessageDraft(
    llmData: SummaryResult | null | undefined,
    fallback: SummaryCommunicationDraft,
    recommendation: string,
    _fallbackReason: string | null,
  ): SummaryCommunicationDraft {
    const generated = llmData?.communication?.messageDraft;
    if (isNonEmptyString(generated?.opening) && isNonEmptyString(generated?.clinicalUpdate)) {
      const segments: SummaryCommunicationSegment[] = [
        {
          key: "opening",
          label: "Opening",
          text: generated.opening.trim(),
          source: "ai_generated",
        },
        {
          key: "clinical-update",
          label: "Clinical update",
          text: generated.clinicalUpdate.trim(),
          source: "ai_generated",
        },
        {
          key: "recommendation",
          label: "Recommendation",
          text: recommendation,
          source: this.getRecommendationSource(recommendation),
        },
      ];
      return {
        label: "Secure message",
        state: "generated",
        segments,
        text: segments.map((segment) => `${segment.label}: ${segment.text}`).join(" "),
      };
    }

    return {
      ...fallback,
      segments: fallback.segments.map((segment) =>
        segment.key === "recommendation"
          ? { ...segment, text: recommendation, source: this.getRecommendationSource(recommendation) }
          : segment,
      ),
      text: fallback.segments
        .map((segment) =>
          `${segment.label}: ${
            segment.key === "recommendation" ? recommendation : segment.text
          }`,
        )
        .join(" "),
    };
  }

  private resolveChartNoteDraft(
    llmData: SummaryResult | null | undefined,
    fallback: SummaryCommunicationDraft,
    recommendation: string,
    _fallbackReason: string | null,
  ): SummaryCommunicationDraft {
    const generated = llmData?.communication?.chartNoteDraft;
    if (
      isNonEmptyString(generated?.subjective) &&
      isNonEmptyString(generated?.objective) &&
      isNonEmptyString(generated?.assessment)
    ) {
      const segments: SummaryCommunicationSegment[] = [
        {
          key: "subjective",
          label: "Subjective",
          text: generated.subjective.trim(),
          source: "ai_generated",
        },
        {
          key: "objective",
          label: "Objective",
          text: generated.objective.trim(),
          source: "ai_generated",
        },
        {
          key: "assessment",
          label: "Assessment",
          text: generated.assessment.trim(),
          source: "ai_generated",
        },
        {
          key: "recommendation",
          label: "Recommendation",
          text: recommendation,
          source: this.getRecommendationSource(recommendation),
        },
      ];
      return {
        label: "Chart note",
        state: "generated",
        segments,
        text: segments.map((segment) => `${segment.label}: ${segment.text}`).join("\n"),
      };
    }

    return {
      ...fallback,
      segments: fallback.segments.map((segment) =>
        segment.key === "recommendation"
          ? { ...segment, text: recommendation, source: this.getRecommendationSource(recommendation) }
          : segment,
      ),
      text: fallback.segments
        .map((segment) =>
          `${segment.label}: ${
            segment.key === "recommendation" ? recommendation : segment.text
          }`,
        )
        .join("\n"),
    };
  }

  private buildLegacyArtifact(
    baseArtifact: SummaryArtifact,
    summaryText: string | null,
    handoffText: string | null,
  ): SummaryArtifact {
    const recommendation = extractLegacyRecommendation(handoffText) ?? AWAITING_RECOMMENDATION;
    const legacyPromptContext = {
      patient: {
        name: baseArtifact.sourceFacts.patientName,
        room: baseArtifact.sourceFacts.patientRoom,
        mrn: baseArtifact.sourceFacts.patientMrn,
        ageBand: null,
        codeStatus: null,
        allergiesSummary: null,
      },
      currentConcern: {
        complaint: baseArtifact.sourceFacts.chiefComplaint,
        mode: baseArtifact.sourceFacts.mode,
        priority: baseArtifact.sourceFacts.priority,
        recommendation,
        fallbackDecisionNeeded: AWAITING_RECOMMENDATION,
      },
      bedsideFacts: {
        vitals: baseArtifact.sourceFacts.vitals.map((item) => ({ label: item.label, value: item.value })),
        positives: [],
        negatives: [],
        answeredResponses: baseArtifact.sourceFacts.answeredResponses.map((item) => ({
          label: item.label,
          section: item.section,
          value: item.value,
        })),
      },
      chartContext: {
        diagnoses: [],
        medications: [],
        recentChanges: [],
        recentEvents: [],
        baseline: [],
        trends: [],
      },
      derivedContext: {
        keyPositives: [],
        keyNegatives: [],
        changedFromBaseline: [],
        riskFactors: baseArtifact.sourceFacts.urgencySupportFacts,
        missingCriticalData: baseArtifact.guardrails.missingCriticalData.map((item) => item.label),
      },
      sectionAvailability: {
        chartContext: "unavailable" as const,
        changedFromBaseline: "unavailable" as const,
        communication: "available" as const,
      },
    };
    const fallbackSbar = buildFallbackSbar(
      {
        sourceFacts: baseArtifact.sourceFacts as ReturnType<typeof buildSummaryGenerationInput>["sourceFacts"],
        guardrails: baseArtifact.guardrails as ReturnType<typeof buildSummaryGenerationInput>["guardrails"],
        promptContext: legacyPromptContext,
      },
      recommendation,
    );

    return {
      ...baseArtifact,
      providerBrief: {
        text: summaryText ?? "Summary text is not available for this session.",
        source: "template_fallback",
        state: "fallback",
      },
      decisionNeeded: {
        text: recommendation,
        source: this.getRecommendationSource(recommendation),
        state: recommendation === AWAITING_RECOMMENDATION ? "fallback" : "generated",
      },
      derivedContext: {
        keyPositives: { items: [], state: "omitted" },
        keyNegatives: { items: [], state: "omitted" },
        changedFromBaseline: { items: [], state: "omitted" },
        riskFactors: {
          items: baseArtifact.sourceFacts.urgencySupportFacts.map((text) => ({
            text,
            source: "deterministic",
          })),
          state: baseArtifact.sourceFacts.urgencySupportFacts.length > 0 ? "generated" : "omitted",
        },
        missingCriticalData: {
          items: baseArtifact.guardrails.missingCriticalData.map((item) => ({
            text: item.label,
            source: "deterministic",
            severity: "blocking",
          })),
          state:
            baseArtifact.guardrails.missingCriticalData.length > 0 ? "generated" : "omitted",
        },
      },
      chartContext: this.buildChartContextArtifact({
        sourceFacts: baseArtifact.sourceFacts as ReturnType<typeof buildSummaryGenerationInput>["sourceFacts"],
        guardrails: baseArtifact.guardrails as ReturnType<typeof buildSummaryGenerationInput>["guardrails"],
        promptContext: legacyPromptContext,
      }),
      clinicalSynthesis: {
        keyFindings: {
          items: summaryText
            ? [{ text: summaryText, source: "template_fallback" }]
            : [],
          state: "fallback",
        },
        urgencyRationale: {
          items: baseArtifact.sourceFacts.urgencySupportFacts.map((text) => ({
            text,
            source: "deterministic",
          })),
          state: "fallback",
        },
        conciseNarrative: {
          text: summaryText ?? "Summary text is not available for this session.",
          source: "template_fallback",
        },
      },
      communication: {
        sbar: handoffText
          ? {
              label: "SBAR",
              state: "fallback",
              segments: parseLegacyHandoffSegments(handoffText),
              text: handoffText,
            }
          : fallbackSbar,
        messageDraft: buildFallbackMessageDraft(
          {
            sourceFacts: baseArtifact.sourceFacts as ReturnType<typeof buildSummaryGenerationInput>["sourceFacts"],
            guardrails: baseArtifact.guardrails as ReturnType<typeof buildSummaryGenerationInput>["guardrails"],
            promptContext: legacyPromptContext,
          },
          recommendation,
        ),
        chartNoteDraft: buildFallbackChartNote(
          {
            sourceFacts: baseArtifact.sourceFacts as ReturnType<typeof buildSummaryGenerationInput>["sourceFacts"],
            guardrails: baseArtifact.guardrails as ReturnType<typeof buildSummaryGenerationInput>["guardrails"],
            promptContext: legacyPromptContext,
          },
          recommendation,
        ),
      },
      provenance: {
        ...baseArtifact.provenance,
        provider: "template-fallback",
        model: "legacy-summary",
        outcome: "fallback",
        fallbackUsed: true,
        fallbackReason: "legacy_migration",
        artifactStates: {
          clinicalSynthesis: createArtifactState("clinical_synthesis", "fallback", "template_fallback", "fallback", "legacy_migration"),
          sbar: createArtifactState("sbar", "fallback", "template_fallback", "fallback", "legacy_migration"),
          messageDraft: createArtifactState("message_draft", "fallback", "template_fallback", "fallback", "legacy_migration"),
          chartNoteDraft: createArtifactState("chart_note_draft", "fallback", "template_fallback", "fallback", "legacy_migration"),
        },
      },
    };
  }

  private buildOutput(
    sessionId: string,
    state: SummaryOutput["state"],
    artifact: SummaryArtifact,
    recommendation: string | null,
    providerResponseState: ProviderResponseState | null,
  ): SummaryOutput {
    const withRecommendation = applyRecommendationOverlay(
      state === "GENERATION_BLOCKED"
        ? {
            ...artifact,
            provenance: {
              ...artifact.provenance,
              outcome: "blocked",
            },
          }
        : artifact,
      recommendation ?? AWAITING_RECOMMENDATION,
      this.getRecommendationSource(recommendation ?? AWAITING_RECOMMENDATION),
    );
    const hydratedArtifact = providerResponseState?.text
      ? applyProviderResponseOverlay(withRecommendation, providerResponseState.text)
      : withRecommendation;

    return {
      sessionId,
      state,
      sourceFacts: hydratedArtifact.sourceFacts,
      guardrails: hydratedArtifact.guardrails,
      providerBrief: hydratedArtifact.providerBrief ?? null,
      decisionNeeded: hydratedArtifact.decisionNeeded ?? null,
      derivedContext: hydratedArtifact.derivedContext ?? null,
      chartContext: hydratedArtifact.chartContext ?? null,
      clinicalSynthesis: hydratedArtifact.clinicalSynthesis,
      communication: hydratedArtifact.communication,
      clinicianAuthored: {
        recommendation,
        status: recommendation ? "provided" : "awaiting_clinician_recommendation",
        updatedAt: hydratedArtifact.provenance.updatedAt,
        providerResponse: {
          text: providerResponseState?.text ?? null,
          status: providerResponseState?.text ? "provided" : "awaiting_provider_response",
          updatedAt: providerResponseState?.updatedAt?.toISOString() ?? null,
          userId: providerResponseState?.userId ?? null,
        },
      },
      provenance: hydratedArtifact.provenance,
      legacy: {
        summaryText: buildLegacySummaryText(hydratedArtifact),
        handoffText: buildLegacyHandoffText(hydratedArtifact),
      },
    };
  }

  private async getSessionRecord(sessionId: string, facilityId?: string) {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, facilityId },
      include: {
        patient: true,
        complaintCategory: true,
      },
    });
    if (!session) {
      throw new NotFoundError("Session", sessionId);
    }
    return session;
  }

  private getRecommendationSource(recommendation: string): SummaryContentSource {
    return recommendation === AWAITING_RECOMMENDATION ? "template_fallback" : "clinician_authored";
  }

  private logAiSummaryRuntime(sessionId: string, facilityId: string, artifact: SummaryArtifact) {
    if (typeof process === "undefined" || process.env.NODE_ENV === "test") return;
    console.log(
      JSON.stringify({
        module: "ai_launch",
        surface: "summary",
        sessionId,
        facilityId,
        provenance: artifact.provenance,
        timestamp: new Date().toISOString(),
      }),
    );
  }
}

function normalizeRecommendation(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function isNonEmptyString(value: string | null | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function sanitizeGeneratedText(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/\b(prep mode|call priority)\b[: ]*/gi, "")
    .trim();
}

function isAcceptableGeneratedText(value: string): boolean {
  const sanitized = sanitizeGeneratedText(value);
  if (!sanitized || sanitized.length > 420) return false;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(sanitized)) return false;
  if (/\?$/.test(sanitized)) return false;
  if (/(what is|any |when was|has the|is the)/i.test(sanitized)) return false;
  return true;
}

function parseLegacyHandoffSegments(handoffText: string): SummaryCommunicationSegment[] {
  return handoffText.split("\n").flatMap((line) => {
    const match = line.match(/^([A-Za-z]+):\s*(.+)$/);
    if (!match) return [];
    return [
      {
        key: match[1]!.toLowerCase(),
        label: match[1]!,
        text: match[2]!,
        source: "template_fallback" as const,
      },
    ];
  });
}

function extractLegacyRecommendation(handoffText: string | null): string | null {
  if (!handoffText) return null;
  const match = handoffText.match(/(?:^|\n)R(?:ecommendation)?[:]\s*(.+)$/im);
  return match?.[1]?.trim() ?? null;
}

function applyRecommendationOverlay(
  artifact: SummaryArtifact,
  recommendation: string,
  source: SummaryContentSource,
): SummaryArtifact {
  if (!artifact.communication) {
    return {
      ...artifact,
      decisionNeeded: artifact.decisionNeeded
        ? { ...artifact.decisionNeeded, text: recommendation, source }
        : artifact.decisionNeeded,
    };
  }

  return {
    ...artifact,
    decisionNeeded: artifact.decisionNeeded
      ? { ...artifact.decisionNeeded, text: recommendation, source }
      : artifact.decisionNeeded,
    communication: {
      sbar: overlayDraftRecommendation(artifact.communication.sbar, recommendation, source),
      messageDraft: artifact.communication?.messageDraft
        ? overlayDraftRecommendation(artifact.communication.messageDraft, recommendation, source)
        : null,
      chartNoteDraft: artifact.communication?.chartNoteDraft
        ? overlayDraftRecommendation(artifact.communication.chartNoteDraft, recommendation, source)
        : null,
    },
  };
}

function applyProviderResponseOverlay(
  artifact: SummaryArtifact,
  providerResponse: string,
): SummaryArtifact {
  if (!artifact.communication?.chartNoteDraft) return artifact;

  const chartNoteDraft = overlayDraftProviderResponse(artifact.communication.chartNoteDraft, providerResponse);
  return {
    ...artifact,
    communication: {
      ...artifact.communication,
      chartNoteDraft,
    },
  };
}

function overlayDraftRecommendation(
  draft: SummaryCommunicationDraft,
  recommendation: string,
  source: SummaryContentSource,
): SummaryCommunicationDraft {
  const segments = draft.segments.map((segment) =>
    segment.key === "recommendation" ? { ...segment, text: recommendation, source } : segment,
  );
  return {
    ...draft,
    segments,
    text: segments.map((segment) => `${segment.label}: ${segment.text}`).join(draft.label === "SBAR" ? "\n" : draft.label === "Chart note" ? "\n" : " "),
  };
}

function overlayDraftProviderResponse(
  draft: SummaryCommunicationDraft,
  providerResponse: string,
): SummaryCommunicationDraft {
  const segment: SummaryCommunicationSegment = {
    key: "provider-response",
    label: "Provider response / plan discussed",
    text: providerResponse,
    source: "clinician_authored",
  };
  const existingIndex = draft.segments.findIndex((item) => item.key === segment.key);
  const segments =
    existingIndex >= 0
      ? draft.segments.map((item) => (item.key === segment.key ? segment : item))
      : [...draft.segments, segment];

  return {
    ...draft,
    segments,
    text: segments.map((item) => `${item.label}: ${item.text}`).join("\n"),
  };
}
