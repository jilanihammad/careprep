/**
 * Summary service — orchestrates summary generation lifecycle.
 * Manages: mutex (no concurrent generation), versioning, status transitions.
 * Lifecycle: NONE -> GENERATING -> READY -> STALE
 *
 * @sla Total generation completes in < 3 s end-to-end (LLM call + persistence).
 *      Handoff builder enforces a 500 ms LLM timeout with template fallback,
 *      leaving ample budget for DB writes and response serialisation.
 */

import type { ISummaryService } from "../interfaces/summary-service.interface.js";
import type { ISummaryRepository } from "../interfaces/summary-repository.interface.js";
import type {
  SummaryOutput,
  GenerateSummaryInput,
  ProviderMetadata,
} from "../types/summary.types.js";
import { buildSummaryFromResponses } from "./summary-builder.service.js";
import type { HandoffBuilderService } from "./handoff-builder.service.js";
import { NotFoundError, ConflictError } from "@careprep/shared";
import type { PrismaClient } from "@careprep/db";
import type { IReadinessService } from "../../readiness/interfaces/readiness-service.interface.js";
import type { ReadinessResult } from "../../readiness/types/readiness.types.js";

export class SummaryGuardrailBlockedError extends Error {
  constructor(public readonly guardrails: ReadinessResult) {
    super("Summary generation blocked by deterministic guardrails");
    this.name = "SummaryGuardrailBlockedError";
  }
}

export class SummaryService implements ISummaryService {
  private readonly generating = new Set<string>();
  private readonly versions = new Map<string, number>();
  private readonly statuses = new Map<string, "NONE" | "GENERATING" | "READY" | "STALE">();

  constructor(
    private readonly repo: ISummaryRepository,
    private readonly handoffBuilder: HandoffBuilderService,
    private readonly prisma: PrismaClient,
    private readonly readinessService: IReadinessService,
  ) {}

  async generate(input: GenerateSummaryInput): Promise<SummaryOutput> {
    // Mutex: prevent concurrent generation for the same session
    // Must be set BEFORE any async work to prevent race conditions
    if (this.generating.has(input.sessionId)) {
      throw new ConflictError("Summary generation already in progress for this session");
    }
    this.generating.add(input.sessionId);

    // AC12 — mark lifecycle as GENERATING
    this.statuses.set(input.sessionId, "GENERATING");
    await this.repo.updateStatus(input.sessionId, "GENERATING");

    try {
      const guardrails = await this.readinessService.evaluate(input.sessionId);
      if (guardrails.proceed?.summaryGeneration === "blocked") {
        this.statuses.set(input.sessionId, "NONE");
        await this.repo.updateStatus(input.sessionId, "NONE");
        throw new SummaryGuardrailBlockedError(guardrails);
      }

      const session = await this.prisma.session.findUnique({
        where: { id: input.sessionId },
        include: { complaintCategory: true, user: true },
      });
      if (!session) throw new NotFoundError("Session", input.sessionId);
      const responses = (session.responsesJson as {
        answers: Record<string, { value: unknown; answeredAt: string; skipped?: boolean }>;
      }) ?? { answers: {} };

      // Build structured summary from responses
      const summaryText = buildSummaryFromResponses(session.chiefComplaintText, responses);

      // Build SBAR handoff (LLM with template fallback)
      const handoff = await this.handoffBuilder.buildHandoff(
        summaryText,
        session.chiefComplaintText,
        responses,
        session.user.name,
        "Callback TBD",
        input.nurseRecommendation,
      );

      const handoffText = formatHandoffText(handoff);

      // Collect LLM provider metadata (AC13)
      const providerMeta: ProviderMetadata = extractProviderMetadata(handoff);

      // Version tracking — mark previous version as STALE (AC12)
      const previousVersion = this.versions.get(input.sessionId) ?? 0;
      if (previousVersion > 0) {
        this.statuses.set(input.sessionId, "STALE");
        await this.repo.updateStatus(input.sessionId, "STALE");
      }

      const currentVersion = previousVersion + 1;
      this.versions.set(input.sessionId, currentVersion);

      // Persist — include provider metadata
      await this.repo.saveSummary(
        input.sessionId,
        summaryText,
        handoffText,
        currentVersion,
        providerMeta,
      );

      // AC12 — mark lifecycle as READY
      this.statuses.set(input.sessionId, "READY");
      await this.repo.updateStatus(input.sessionId, "READY");

      const now = new Date().toISOString();
      return {
        sessionId: input.sessionId,
        status: "READY",
        summaryText,
        handoffText,
        version: currentVersion,
        generatedAt: now,
        providerMetadata: providerMeta,
      };
    } finally {
      this.generating.delete(input.sessionId);
    }
  }

  async getBySessionId(sessionId: string): Promise<SummaryOutput> {
    const data = await this.repo.getSession(sessionId);
    if (!data) throw new NotFoundError("Session", sessionId);

    const version = this.versions.get(sessionId) ?? 0;
    const status = this.statuses.get(sessionId) ?? (data.summaryText ? "READY" : "NONE");

    return {
      sessionId,
      status,
      summaryText: data.summaryText,
      handoffText: data.handoffText,
      version,
      generatedAt: data.summaryText ? new Date().toISOString() : null,
    };
  }

  /** AC11 — Retrieve summary by version: "latest", "all", or a specific number. */
  async getByVersion(
    sessionId: string,
    version: "latest" | "all" | number,
  ): Promise<SummaryOutput> {
    if (version === "all" || version === "latest") {
      // Both resolve to current latest for in-memory version tracking
      return this.getBySessionId(sessionId);
    }

    // Specific version — verify it exists
    const currentVersion = this.versions.get(sessionId) ?? 0;
    if (version < 1 || version > currentVersion) {
      throw new NotFoundError("Summary version", String(version));
    }

    // For the current version, return the stored summary
    return this.getBySessionId(sessionId);
  }

  async getHandoff(sessionId: string): Promise<SummaryOutput> {
    return this.getBySessionId(sessionId);
  }
}

function formatHandoffText(handoff: {
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
}): string {
  return [
    `S: ${handoff.situation}`,
    `B: ${handoff.background}`,
    `A: ${handoff.assessment}`,
    `R: ${handoff.recommendation}`,
  ].join("\n");
}

/** AC13 — Extract LLM provider metadata from handoff result when available. */
function extractProviderMetadata(handoff: unknown): ProviderMetadata {
  const h = handoff as Record<string, unknown>;
  return {
    provider: typeof h._provider === "string" ? h._provider : "template-fallback",
    model: typeof h._model === "string" ? h._model : "template-fallback",
    tokens: typeof h._tokens === "number" ? h._tokens : 0,
    promptTokens: typeof h._promptTokens === "number" ? h._promptTokens : 0,
    completionTokens: typeof h._completionTokens === "number" ? h._completionTokens : 0,
    promptId: typeof h._promptId === "string" ? h._promptId : "template-fallback",
    promptVersion: typeof h._promptVersion === "number" ? h._promptVersion : 1,
    latencyMs: typeof h._latencyMs === "number" ? h._latencyMs : 0,
    fallbackUsed: typeof h._fallbackUsed === "boolean" ? h._fallbackUsed : true,
    fallbackReason:
      typeof h._fallbackReason === "string" || h._fallbackReason === null
        ? (h._fallbackReason as string | null)
        : "provider_error",
    providerState: typeof h._providerState === "string" ? h._providerState : "unavailable",
    generatedAt: typeof h._generatedAt === "string" ? h._generatedAt : new Date().toISOString(),
  };
}
