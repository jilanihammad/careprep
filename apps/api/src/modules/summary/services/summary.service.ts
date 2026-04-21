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

const AWAITING_RECOMMENDATION = "Awaiting clinician recommendation.";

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
      const session = await this.getSessionRecord(input.sessionId);
      const guardrails = await this.readinessService.evaluate(input.sessionId);
      if ((guardrails.proceed?.summaryGeneration ?? "blocked") !== "allowed") {
        throw new SummaryGuardrailBlockedError(guardrails);
      }

      const persisted = await this.repo.getSession(input.sessionId);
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

      return this.buildOutput(input.sessionId, "READY", synthesis, recommendation);
    } finally {
      this.generating.delete(input.sessionId);
    }
  }

  async getBySessionId(sessionId: string): Promise<SummaryOutput> {
    const session = await this.getSessionRecord(sessionId);
    const persisted = await this.repo.getSession(sessionId);
    const recommendation = normalizeRecommendation(
      persisted?.clinicianRecommendation ?? session.clinicianRecommendation ?? null,
    );

    if (persisted?.synthesisJson) {
      return this.buildOutput(
        sessionId,
        "READY",
        persisted.synthesisJson as SummaryArtifact,
        recommendation,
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
      return this.buildOutput(sessionId, "READY", legacyArtifact, recommendation);
    }

    if (this.generating.has(sessionId)) {
      return this.buildOutput(sessionId, "GENERATING", baseArtifact, recommendation);
    }

    if ((guardrails.proceed?.summaryGeneration ?? "blocked") !== "allowed") {
      return this.buildOutput(sessionId, "GENERATION_BLOCKED", baseArtifact, recommendation);
    }

    return this.buildOutput(sessionId, "NO_ARTIFACT", baseArtifact, recommendation);
  }

  async updateRecommendation(sessionId: string, recommendation: string): Promise<SummaryOutput> {
    await this.getSessionRecord(sessionId);
    await this.repo.updateRecommendation({
      sessionId,
      clinicianRecommendation: normalizeRecommendation(recommendation),
    });
    return this.getBySessionId(sessionId);
  }

  async getHandoff(sessionId: string): Promise<SummaryOutput> {
    return this.getBySessionId(sessionId);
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

    const clinicalSynthesis = this.resolveClinicalSynthesis(
      llmResult?.data,
      fallbackClinical,
      llmResult?.fallbackReason ?? llmErrorReason,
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

    const anyFallback =
      clinicalSynthesis.state === "fallback" ||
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
      clinicalSynthesis: {
        keyFindings: {
          items: clinicalSynthesis.keyFindings,
          state: clinicalSynthesis.state,
        },
        urgencyRationale: {
          items: clinicalSynthesis.urgencyRationale,
          state: clinicalSynthesis.state,
        },
        conciseNarrative: clinicalSynthesis.conciseNarrative,
      },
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
            clinicalSynthesis.state,
            clinicalSynthesis.state === "generated" ? "ai_generated" : "template_fallback",
            clinicalSynthesis.state === "generated" ? "success" : overallOutcome,
            clinicalSynthesis.state === "fallback" ? llmResult?.fallbackReason ?? llmErrorReason : null,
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

  private resolveClinicalSynthesis(
    llmData: SummaryResult | null | undefined,
    fallback: ReturnType<typeof buildDeterministicClinicalFallback>,
    fallbackReason: string | null,
  ) {
    const generated = llmData?.clinicalSynthesis;
    const keyFindings = generated?.keyFindings?.filter(isNonEmptyString) ?? [];
    const urgencyRationale = generated?.urgencyRationale?.filter(isNonEmptyString) ?? [];
    const conciseNarrative = generated?.conciseNarrative?.trim();

    if (keyFindings.length > 0 && urgencyRationale.length > 0 && conciseNarrative) {
      return {
        state: "generated" as const,
        keyFindings: keyFindings.map((text) => ({ text, source: "ai_generated" as const })),
        urgencyRationale: urgencyRationale.map((text) => ({ text, source: "ai_generated" as const })),
        conciseNarrative: {
          text: conciseNarrative,
          source: "ai_generated" as const,
        },
        fallbackReason,
      };
    }

    return {
      state: "fallback" as const,
      ...fallback,
      fallbackReason,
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
    const fallbackSbar = buildFallbackSbar(
      {
        sourceFacts: baseArtifact.sourceFacts as ReturnType<typeof buildSummaryGenerationInput>["sourceFacts"],
        guardrails: baseArtifact.guardrails as ReturnType<typeof buildSummaryGenerationInput>["guardrails"],
        promptContext: {
          complaint: baseArtifact.sourceFacts.chiefComplaint,
          mode: baseArtifact.sourceFacts.mode,
          priority: baseArtifact.sourceFacts.priority,
          patient: { ageBand: null, codeStatus: null, allergiesSummary: null },
          vitals: baseArtifact.sourceFacts.vitals.map((item) => ({ label: item.label, value: item.value })),
          answeredResponses: baseArtifact.sourceFacts.answeredResponses.map((item) => ({
            label: item.label,
            section: item.section,
            value: item.value,
          })),
          urgencySupportFacts: baseArtifact.sourceFacts.urgencySupportFacts,
          missingCriticalData: baseArtifact.guardrails.missingCriticalData.map((item) => item.label),
          warnings: baseArtifact.guardrails.warnings.map((item) => item.label),
          clinicianRecommendation: recommendation,
        },
      },
      recommendation,
    );

    return {
      ...baseArtifact,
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
            promptContext: {
              complaint: baseArtifact.sourceFacts.chiefComplaint,
              mode: baseArtifact.sourceFacts.mode,
              priority: baseArtifact.sourceFacts.priority,
              patient: { ageBand: null, codeStatus: null, allergiesSummary: null },
              vitals: [],
              answeredResponses: [],
              urgencySupportFacts: baseArtifact.sourceFacts.urgencySupportFacts,
              missingCriticalData: [],
              warnings: [],
              clinicianRecommendation: recommendation,
            },
          },
          recommendation,
        ),
        chartNoteDraft: buildFallbackChartNote(
          {
            sourceFacts: baseArtifact.sourceFacts as ReturnType<typeof buildSummaryGenerationInput>["sourceFacts"],
            guardrails: baseArtifact.guardrails as ReturnType<typeof buildSummaryGenerationInput>["guardrails"],
            promptContext: {
              complaint: baseArtifact.sourceFacts.chiefComplaint,
              mode: baseArtifact.sourceFacts.mode,
              priority: baseArtifact.sourceFacts.priority,
              patient: { ageBand: null, codeStatus: null, allergiesSummary: null },
              vitals: [],
              answeredResponses: [],
              urgencySupportFacts: baseArtifact.sourceFacts.urgencySupportFacts,
              missingCriticalData: [],
              warnings: [],
              clinicianRecommendation: recommendation,
            },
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
  ): SummaryOutput {
    const hydratedArtifact = applyRecommendationOverlay(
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

    return {
      sessionId,
      state,
      sourceFacts: hydratedArtifact.sourceFacts,
      guardrails: hydratedArtifact.guardrails,
      clinicalSynthesis: hydratedArtifact.clinicalSynthesis,
      communication: hydratedArtifact.communication,
      clinicianAuthored: {
        recommendation,
        status: recommendation ? "provided" : "awaiting_clinician_recommendation",
        updatedAt: hydratedArtifact.provenance.updatedAt,
      },
      provenance: hydratedArtifact.provenance,
      legacy: {
        summaryText: buildLegacySummaryText(hydratedArtifact),
        handoffText: buildLegacyHandoffText(hydratedArtifact),
      },
    };
  }

  private async getSessionRecord(sessionId: string) {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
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
    return artifact;
  }

  return {
    ...artifact,
    communication: {
      sbar: overlayDraftRecommendation(artifact.communication.sbar, recommendation, source),
      messageDraft: artifact.communication.messageDraft
        ? overlayDraftRecommendation(artifact.communication.messageDraft, recommendation, source)
        : null,
      chartNoteDraft: artifact.communication.chartNoteDraft
        ? overlayDraftRecommendation(artifact.communication.chartNoteDraft, recommendation, source)
        : null,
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
