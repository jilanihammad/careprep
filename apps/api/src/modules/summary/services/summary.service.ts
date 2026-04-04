/**
 * Summary service — orchestrates summary generation lifecycle.
 * Manages: mutex (no concurrent generation), versioning, status transitions.
 * Lifecycle: NONE -> GENERATING -> READY -> STALE
 */

import type { ISummaryService } from "../interfaces/summary-service.interface.js";
import type { ISummaryRepository } from "../interfaces/summary-repository.interface.js";
import type { SummaryOutput, GenerateSummaryInput } from "../types/summary.types.js";
import { buildSummaryFromResponses } from "./summary-builder.service.js";
import type { HandoffBuilderService } from "./handoff-builder.service.js";
import { NotFoundError, ConflictError } from "@careprep/shared";
import type { PrismaClient } from "@careprep/db";

export class SummaryService implements ISummaryService {
  private readonly generating = new Set<string>();
  private readonly versions = new Map<string, number>();

  constructor(
    private readonly repo: ISummaryRepository,
    private readonly handoffBuilder: HandoffBuilderService,
    private readonly prisma: PrismaClient,
  ) {}

  async generate(input: GenerateSummaryInput): Promise<SummaryOutput> {
    // Mutex: prevent concurrent generation for the same session
    // Must be set BEFORE any async work to prevent race conditions
    if (this.generating.has(input.sessionId)) {
      throw new ConflictError("Summary generation already in progress for this session");
    }
    this.generating.add(input.sessionId);

    try {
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

      // Version tracking
      const currentVersion = (this.versions.get(input.sessionId) ?? 0) + 1;
      this.versions.set(input.sessionId, currentVersion);

      // Persist
      await this.repo.saveSummary(input.sessionId, summaryText, handoffText, currentVersion);

      const now = new Date().toISOString();
      return {
        sessionId: input.sessionId,
        status: "READY",
        summaryText,
        handoffText,
        version: currentVersion,
        generatedAt: now,
      };
    } finally {
      this.generating.delete(input.sessionId);
    }
  }

  async getBySessionId(sessionId: string): Promise<SummaryOutput> {
    const data = await this.repo.getSession(sessionId);
    if (!data) throw new NotFoundError("Session", sessionId);

    const version = this.versions.get(sessionId) ?? 0;
    const status = data.summaryText ? "READY" : "NONE";

    return {
      sessionId,
      status,
      summaryText: data.summaryText,
      handoffText: data.handoffText,
      version,
      generatedAt: data.summaryText ? new Date().toISOString() : null,
    };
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
