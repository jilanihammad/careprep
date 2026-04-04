/**
 * Readiness service — deterministic evaluation of session completeness.
 * No LLM calls. Checks required fields against complaint-specific rules.
 *
 * @performance p99 < 100ms — pure in-memory rule evaluation, no LLM, single DB read
 */

import type { PrismaClient } from "@careprep/db";
import type { IReadinessService } from "../interfaces/readiness-service.interface.js";
import type {
  ReadinessResult,
  MissingField,
  OverrideInput,
  SessionResponses,
} from "../types/readiness.types.js";
import { getRuleForCategory } from "../rules/readiness-rules.registry.js";
import { NotFoundError } from "@careprep/shared";
import type { GlobalEventBus } from "../../../events/event-bus.js";

const DEBOUNCE_MS = 500;

export class ReadinessService implements IReadinessService {
  private readonly debounceTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly prisma: PrismaClient,
    private readonly eventBus: GlobalEventBus,
  ) {}

  /**
   * Evaluate session readiness with trailing-edge debounce.
   * Rapid successive calls for the same session within 500ms collapse
   * into a single evaluation that fires after the last call.
   */
  async evaluate(sessionId: string): Promise<ReadinessResult> {
    // Clear any pending debounce timer for this session
    const existing = this.debounceTimers.get(sessionId);
    if (existing) clearTimeout(existing);

    return new Promise<ReadinessResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.debounceTimers.delete(sessionId);
        this.evaluateNow(sessionId).then(resolve, reject);
      }, DEBOUNCE_MS);
      this.debounceTimers.set(sessionId, timer);
    });
  }

  private async evaluateNow(sessionId: string): Promise<ReadinessResult> {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: { complaintCategory: true },
    });
    if (!session) throw new NotFoundError("Session", sessionId);

    const categoryCode = session.complaintCategory.code;
    const rule = getRuleForCategory(categoryCode);
    const responses = (session.responsesJson as SessionResponses | null) ?? { answers: {} };
    const requiredFields = rule.requiredFields();

    const missingFields: MissingField[] = [];
    let answered = 0;

    for (const field of requiredFields) {
      const answer = responses.answers[field.questionId];
      const isAnswered = answer != null && !answer.skipped && answer.value != null;
      if (isAnswered) {
        answered++;
      } else {
        missingFields.push({
          questionId: field.questionId,
          label: field.label,
          section: field.section,
          code: "MISSING_REQUIRED_FIELD",
        });
      }
    }

    const maxScore = requiredFields.length;
    const score = answered;
    const status = missingFields.length === 0 ? "READY" : "NOT_READY";

    const result: ReadinessResult = {
      sessionId,
      status,
      score,
      maxScore,
      missingFields,
      evaluatedAt: new Date().toISOString(),
    };

    // Persist readiness to session
    await this.prisma.session.update({
      where: { id: sessionId },
      data: {
        readinessJson: {
          version: 1,
          score,
          maxScore,
          flags: missingFields.map((f) => ({
            type: "missing_field",
            message: `${f.label} is required`,
            severity: "high" as const,
          })),
          breakdown: {
            [categoryCode]: {
              score,
              maxScore,
              details: `${answered}/${maxScore} required fields completed`,
            },
          },
        },
      },
    });

    return result;
  }

  async override(sessionId: string, input: OverrideInput): Promise<ReadinessResult> {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: { complaintCategory: true },
    });
    if (!session) throw new NotFoundError("Session", sessionId);

    // First evaluate to get current state
    const evaluation = await this.evaluate(sessionId);

    const result: ReadinessResult = {
      ...evaluation,
      status: "OVERRIDE",
      overrideInfo: {
        userId: input.userId,
        userName: input.userName,
        reason: input.reason,
        timestamp: new Date().toISOString(),
      },
    };

    // Persist override
    await this.prisma.session.update({
      where: { id: sessionId },
      data: {
        readinessJson: {
          version: 1,
          score: evaluation.score,
          maxScore: evaluation.maxScore,
          flags: [
            ...evaluation.missingFields.map((f) => ({
              type: "missing_field",
              message: `${f.label} is required`,
              severity: "high" as const,
            })),
            {
              type: "override",
              message: `Override by ${input.userName}: ${input.reason}`,
              severity: "medium" as const,
            },
          ],
          breakdown: {
            override: {
              score: 1,
              maxScore: 1,
              details: `Nurse override at ${result.overrideInfo!.timestamp}`,
            },
          },
        },
      },
    });

    // Emit domain event for audit trail
    this.eventBus.emitDomainEvent({
      type: "PHI_ACCESS",
      userId: input.userId,
      entityType: "Session",
      entityId: sessionId,
      action: "readiness_override",
      timestamp: new Date(),
    });

    return result;
  }
}
