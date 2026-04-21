/**
 * Readiness service — deterministic launch guardrail authority.
 * No LLM calls. Evaluates persisted checklist + persisted responses only.
 */

import type { PrismaClient, Session, Prisma } from "@careprep/db";
import type { IReadinessService } from "../interfaces/readiness-service.interface.js";
import type {
  ReadinessResult,
  MissingField,
  OverrideInfo,
  OverrideInput,
  SessionResponses,
} from "../types/readiness.types.js";
import { getRuleForCategory } from "../rules/readiness-rules.registry.js";
import { NotFoundError } from "@careprep/shared";
import type { GlobalEventBus } from "../../../events/event-bus.js";
import type { ChecklistData, ChecklistQuestion } from "../../session/types/session.types.js";

type GuardrailSession = Session & {
  complaintCategory: {
    code: string;
  };
};

export class ReadinessService implements IReadinessService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly eventBus: GlobalEventBus,
  ) {}

  async evaluate(sessionId: string): Promise<ReadinessResult> {
    const session = await this.getSession(sessionId);
    const result = this.buildGuardrails(session);
    await this.persistGuardrails(sessionId, result);
    return result;
  }

  async override(sessionId: string, input: OverrideInput): Promise<ReadinessResult> {
    const session = await this.getSession(sessionId);
    const overrideInfo: OverrideInfo = {
      userId: input.userId,
      actorLabel: input.actorLabel,
      reason: input.reason,
      timestamp: new Date().toISOString(),
    };

    const result = this.buildGuardrails(session, overrideInfo);
    await this.persistGuardrails(sessionId, result);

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

  private async getSession(sessionId: string): Promise<GuardrailSession> {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: { complaintCategory: true },
    });
    if (!session) {
      throw new NotFoundError("Session", sessionId);
    }
    return session;
  }

  private buildGuardrails(session: GuardrailSession, overrideInfo?: OverrideInfo): ReadinessResult {
    const checklist = session.checklistJson as ChecklistData | null;
    const responses = (session.responsesJson as SessionResponses | null) ?? { answers: {} };
    const categoryCode = session.complaintCategory.code;
    const rule = getRuleForCategory(categoryCode);
    const persistedOverride = this.getPersistedOverrideInfo(session.readinessJson);
    const activeOverride = overrideInfo ?? persistedOverride;
    const emergency = this.getEmergencyInfo(session.providerMetadata);

    if (!checklist) {
      const blocker: MissingField = {
        code: "CHECKLIST_NOT_GENERATED",
        message: "Generate the checklist before progressing to the summary.",
        label: "Checklist not generated",
        section: "Checklist",
      };
      return {
        sessionId: session.id,
        status: activeOverride ? "OVERRIDE" : "BLOCKED",
        blockers: [blocker],
        warnings: [],
        proceed: {
          summaryGeneration: activeOverride ? "allowed" : "blocked",
        },
        overrideInfo: activeOverride,
        evaluatedAt: new Date().toISOString(),
        score: 0,
        maxScore: 0,
        emergency,
      };
    }

    const allQuestions = checklist.sections.flatMap((section) =>
      section.questions.map((question) => ({ ...question, sectionTitle: section.title })),
    );
    const blockers = this.buildBlockers(allQuestions, responses);
    const warnings = this.buildWarnings(rule.findWarningQuestions(allQuestions), responses);
    const answeredRequired = checklist.sections
      .flatMap((section) => section.questions)
      .filter((question) => question.required)
      .filter((question) => this.isAnswered(responses.answers[question.id])).length;
    const totalRequired = checklist.sections
      .flatMap((section) => section.questions)
      .filter((question) => question.required).length;

    const status = activeOverride
      ? "OVERRIDE"
      : blockers.length > 0
        ? "BLOCKED"
        : warnings.length > 0
          ? "READY_WITH_WARNINGS"
          : "READY";

    return {
      sessionId: session.id,
      status,
      blockers,
      warnings,
      proceed: {
        summaryGeneration:
          blockers.length === 0 ? "allowed" : activeOverride ? "allowed" : "requires_override",
      },
      overrideInfo: activeOverride,
      evaluatedAt: new Date().toISOString(),
      score: answeredRequired,
      maxScore: totalRequired,
      emergency,
    };
  }

  private buildBlockers(
    questions: Array<ChecklistQuestion & { sectionTitle: string }>,
    responses: SessionResponses,
  ): MissingField[] {
    return questions
      .filter((question) => question.required)
      .filter((question) => !this.isAnswered(responses.answers[question.id]))
      .map((question) => ({
        code: "MISSING_REQUIRED_FIELD",
        message: `${question.text} is required before summary generation.`,
        label: question.text,
        section: question.sectionTitle,
        questionId: question.id,
      }));
  }

  private buildWarnings(
    questions: ChecklistQuestion[],
    responses: SessionResponses,
  ): MissingField[] {
    return questions
      .filter((question) => !question.required)
      .filter((question) => !this.isAnswered(responses.answers[question.id]))
      .map((question) => ({
        code: "MISSING_RECOMMENDED_CONTEXT",
        message: `${question.text} is recommended before provider handoff.`,
        label: question.text,
        section: "Recommended follow-up",
        questionId: question.id,
      }));
  }

  private isAnswered(answer: SessionResponses["answers"][string] | undefined): boolean {
    return (
      answer != null &&
      !answer.skipped &&
      answer.value !== null &&
      answer.value !== undefined &&
      answer.value !== "" &&
      !(Array.isArray(answer.value) && answer.value.length === 0)
    );
  }

  private getPersistedOverrideInfo(readinessJson: unknown): OverrideInfo | undefined {
    if (!readinessJson || typeof readinessJson !== "object") {
      return undefined;
    }
    const overrideInfo = (readinessJson as { overrideInfo?: OverrideInfo }).overrideInfo;
    if (!overrideInfo) {
      return undefined;
    }
    return overrideInfo;
  }

  private getEmergencyInfo(providerMetadata: unknown) {
    const meta = (providerMetadata as Record<string, unknown> | null) ?? {};
    return {
      active: Boolean(meta.isEmergency),
      protocol: typeof meta.emergencyProtocol === "string" ? meta.emergencyProtocol : null,
    };
  }

  private async persistGuardrails(sessionId: string, result: ReadinessResult): Promise<void> {
    await this.prisma.session.update({
      where: { id: sessionId },
      data: {
        readinessJson: result as unknown as Prisma.InputJsonValue,
      },
    });
  }
}
