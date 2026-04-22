import { NotFoundError, ValidationError } from "@careprep/shared";
import type { Session } from "@careprep/db";
import type {
  ISessionService,
  CreateSessionInput,
  SelectComplaintInput,
  UpdateResponseInput,
  ListByPatientOptions,
} from "../interfaces/session-service.interface.js";
import type { ISessionRepository } from "../interfaces/session-repository.interface.js";
import type { IChecklistEngine } from "../interfaces/checklist-engine.interface.js";
import type { StateMachineService } from "./state-machine.service.js";
import type { IReadinessService } from "../../readiness/interfaces/readiness-service.interface.js";
import type {
  SessionOutput,
  ChecklistData,
  ResponsesData,
  ChecklistQuestion,
  ChecklistRuntimeMetadata,
} from "../types/session.types.js";
import { validateResponse } from "../validators/response-validator.js";

interface EventEmitter {
  emitDomainEvent(event: unknown): void;
}

/** Session lifecycle — CRUD, status transitions, checklist generation, response capture. */
export class SessionService implements ISessionService {
  constructor(
    private readonly repo: ISessionRepository,
    private readonly stateMachine: StateMachineService,
    private readonly checklistEngine: IChecklistEngine,
    private readonly readinessService: IReadinessService,
    private readonly eventBus: EventEmitter | null,
    private readonly defaultComplaintCategoryId?: string,
  ) {}

  async create(input: CreateSessionInput): Promise<SessionOutput> {
    const existing = await this.repo.findByIdempotencyKey(input.idempotencyKey, input.facilityId);
    if (existing) return this.toOutput(existing);

    const categoryId = input.complaintCategoryId ?? this.defaultComplaintCategoryId;
    if (!categoryId) {
      throw new ValidationError("No complaint category available — seed data may be missing");
    }

    const session = await this.repo.create({
      userId: input.userId,
      patientId: input.patientId,
      facilityId: input.facilityId,
      complaintCategoryId: categoryId,
      chiefComplaintText: input.chiefComplaintText,
      mode: input.mode,
      priority: input.priority ?? "ROUTINE",
      idempotencyKey: input.idempotencyKey,
    });
    this.emitAuditEvent("SESSION_CREATED", session);
    return this.toOutput(session);
  }

  async getById(id: string, facilityId: string): Promise<SessionOutput> {
    const session = await this.repo.findById(id, facilityId);
    if (!session) throw new NotFoundError("Session", id);
    return this.toOutput(session);
  }

  async listByPatient(
    patientId: string,
    facilityId: string,
    options?: ListByPatientOptions,
  ): Promise<SessionOutput[]> {
    const sessions = options?.statuses
      ? await this.repo.findByPatientWithStatus(patientId, facilityId, options.statuses)
      : await this.repo.findByPatient(patientId, facilityId);
    return sessions.map((s) => this.toOutput(s));
  }

  async listByFacility(
    facilityId: string,
    options?: ListByPatientOptions,
  ): Promise<SessionOutput[]> {
    const sessions = await this.repo.findByFacility(facilityId, options?.statuses);
    return sessions.map((s) => this.toOutput(s));
  }

  async selectComplaint(
    id: string,
    facilityId: string,
    input: SelectComplaintInput,
  ): Promise<SessionOutput> {
    const session = await this.requireSession(id, facilityId);
    this.requireStatus(session, "IN_PROGRESS");

    const chiefComplaintText = input.chiefComplaintText?.trim() || session.chiefComplaintText;

    // Resolve complaint category code from the DB (e.g. "OTHER", "CHEST_PAIN")
    const selectCategoryCode =
      (await this.repo.findCategoryCode(input.complaintCategoryId)) ?? "OTHER";

    // Re-generate checklist with the updated complaint category (includes emergency check)
    const result = await this.checklistEngine.generate({
      sessionId: id,
      facilityId,
      complaintCategory: selectCategoryCode,
      chiefComplaintText,
      mode: session.mode,
      priority: session.priority,
      patientId: session.patientId,
    });

    const checklistData: ChecklistData = {
      schema_version: 1,
      sections: result.sections,
      generatedAt: new Date().toISOString(),
      source: result.source,
      runtime: result.runtime,
    };
    this.logAiChecklistRuntime(id, facilityId, result.runtime);

    const meta = (session.providerMetadata as Record<string, unknown>) ?? {};
    const updated = await this.repo.update(
      id,
      facilityId,
      {
        chiefComplaintText,
        complaintCategoryId: input.complaintCategoryId,
        checklistJson: checklistData,
        responsesJson: {
          schema_version: 1,
          answers: {},
        },
        readinessJson: null,
        synthesisJson: null,
        clinicianRecommendation: null,
        summaryText: null,
        handoffText: null,
        providerMetadata: {
          ...meta,
          aiChecklist: result.runtime,
          isEmergency: result.isEmergency,
          emergencyProtocol: result.emergencyProtocol,
          lastActiveAt: new Date().toISOString(),
        },
      },
      this.getVersion(session),
    );
    this.emitAuditEvent("SESSION_COMPLAINT_SELECTED", updated);
    return this.refreshWithGuardrails(updated, facilityId);
  }

  async generateChecklist(
    id: string,
    facilityId: string,
    idempotencyKey: string,
  ): Promise<SessionOutput> {
    const session = await this.requireSession(id, facilityId);
    this.requireStatus(session, "IN_PROGRESS");

    const meta = (session.providerMetadata as Record<string, unknown>) ?? {};
    if (meta.checklistIdempotencyKey === idempotencyKey && session.checklistJson) {
      return this.toOutput(session);
    }

    if (session.checklistJson) {
      return this.toOutput(session);
    }

    // Resolve complaint category code from the DB (e.g. "OTHER", "CHEST_PAIN")
    const categoryCode = (await this.repo.findCategoryCode(session.complaintCategoryId)) ?? "OTHER";

    const result = await this.checklistEngine.generate({
      sessionId: id,
      facilityId,
      complaintCategory: categoryCode,
      chiefComplaintText: session.chiefComplaintText,
      mode: session.mode,
      priority: session.priority,
      patientId: session.patientId,
    });

    const checklistData: ChecklistData = {
      schema_version: 1,
      sections: result.sections,
      generatedAt: new Date().toISOString(),
      source: result.source,
      runtime: result.runtime,
    };
    this.logAiChecklistRuntime(id, facilityId, result.runtime);

    const updated = await this.repo.update(
      id,
      facilityId,
      {
        checklistJson: checklistData,
        providerMetadata: {
          ...meta,
          checklistIdempotencyKey: idempotencyKey,
          aiChecklist: result.runtime,
          isEmergency: result.isEmergency,
          emergencyProtocol: result.emergencyProtocol,
          lastActiveAt: new Date().toISOString(),
        },
      },
      this.getVersion(session),
    );
    this.emitAuditEvent("SESSION_CHECKLIST_GENERATED", updated);
    return this.refreshWithGuardrails(updated, facilityId);
  }

  async updateResponse(
    id: string,
    facilityId: string,
    input: UpdateResponseInput,
  ): Promise<SessionOutput> {
    const session = await this.requireSession(id, facilityId);
    this.requireStatus(session, "IN_PROGRESS");

    const checklist = session.checklistJson as ChecklistData | null;
    if (!checklist) throw new ValidationError("No checklist generated yet");

    const responses = (session.responsesJson as unknown as ResponsesData) ?? {
      schema_version: 1,
      answers: {},
    };

    if (input.responses) {
      for (const [questionId, answer] of Object.entries(input.responses)) {
        const question = this.findQuestion(checklist, questionId);
        if (!question) throw new ValidationError(`Question ${questionId} not found in checklist`);
        const error = validateResponse(question, answer.value, answer.skipped);
        if (error) throw new ValidationError(error);
      }
      const answeredAt = new Date().toISOString();
      responses.answers = Object.fromEntries(
        Object.entries(input.responses).map(([questionId, answer]) => [
          questionId,
          {
            value: answer.value,
            answeredAt,
            skipped: answer.skipped,
          },
        ]),
      );
    } else {
      if (!input.questionId) throw new ValidationError("Question ID is required");
      const question = this.findQuestion(checklist, input.questionId);
      if (!question) throw new ValidationError(`Question ${input.questionId} not found in checklist`);

      const error = validateResponse(question, input.value, input.skipped);
      if (error) throw new ValidationError(error);

      responses.answers[input.questionId] = {
        value: input.value,
        answeredAt: new Date().toISOString(),
        skipped: input.skipped,
      };
    }

    const meta = (session.providerMetadata as Record<string, unknown>) ?? {};
    const updated = await this.repo.update(
      id,
      facilityId,
      {
        responsesJson: responses,
        providerMetadata: {
          ...meta,
          lastActiveAt: new Date().toISOString(),
        },
      },
      this.getVersion(session),
    );
    this.emitAuditEvent("SESSION_RESPONSE_UPDATED", updated);
    return this.refreshWithGuardrails(updated, facilityId);
  }

  async updateStatus(id: string, facilityId: string, status: string): Promise<SessionOutput> {
    const session = await this.requireSession(id, facilityId);
    this.stateMachine.validateTransition(session.status, status);

    const updateData: Record<string, unknown> = { status };
    if (status === "COMPLETED") {
      updateData.completedAt = new Date();
      updateData.durationSeconds = Math.round((Date.now() - session.createdAt.getTime()) / 1000);
    }

    const meta = (session.providerMetadata as Record<string, unknown>) ?? {};
    if (status === "ABANDONED") {
      updateData.providerMetadata = {
        ...meta,
        lastActiveAt: meta.lastActiveAt ?? new Date().toISOString(),
        abandonedAt: new Date().toISOString(),
      };
    }

    const updated = await this.repo.update(id, facilityId, updateData, this.getVersion(session));
    this.emitAuditEvent(`SESSION_${status}`, updated);
    return this.toOutput(updated);
  }

  private async requireSession(id: string, facilityId: string): Promise<Session> {
    const session = await this.repo.findById(id, facilityId);
    if (!session) throw new NotFoundError("Session", id);
    return session;
  }

  private requireStatus(session: Session, expected: string): void {
    if (session.status !== expected) {
      throw new ValidationError(
        `Session must be in ${expected} status, currently ${session.status}`,
      );
    }
  }

  private getVersion(session: Session): number {
    const meta = (session.providerMetadata as Record<string, unknown>) ?? {};
    return (meta.version as number) ?? 1;
  }

  private findQuestion(checklist: ChecklistData, questionId: string): ChecklistQuestion | null {
    for (const section of checklist.sections) {
      const found = section.questions.find((q) => q.id === questionId);
      if (found) return found;
    }
    return null;
  }

  private toOutput(session: Session): SessionOutput {
    const meta = (session.providerMetadata as Record<string, unknown>) ?? {};
    const checklist = session.checklistJson as ChecklistData | null;
    const aiChecklist =
      (meta.aiChecklist as ChecklistRuntimeMetadata | undefined) ?? checklist?.runtime ?? null;
    return {
      id: session.id,
      userId: session.userId,
      patientId: session.patientId,
      facilityId: session.facilityId,
      complaintCategoryId: session.complaintCategoryId,
      chiefComplaintText: session.chiefComplaintText,
      mode: session.mode,
      priority: session.priority,
      status: session.status,
      checklist: checklist
        ? {
            ...checklist,
            runtime: aiChecklist ?? checklist.runtime,
          }
        : null,
      responses: session.responsesJson as ResponsesData | null,
      readiness: session.readinessJson,
      summaryText: session.summaryText,
      handoffText: session.handoffText,
      isEmergency: (meta.isEmergency as boolean) ?? false,
      version: (meta.version as number) ?? 1,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      completedAt: session.completedAt,
    };
  }

  private async refreshWithGuardrails(session: Session, facilityId: string): Promise<SessionOutput> {
    try {
      await this.readinessService.evaluate(session.id);
      const refreshed = await this.repo.findById(session.id, facilityId);
      if (!refreshed) {
        throw new NotFoundError("Session", session.id);
      }
      return this.toOutput(refreshed);
    } catch {
      return this.toOutput(session);
    }
  }

  private emitAuditEvent(action: string, session: Session): void {
    if (!this.eventBus) return;
    this.eventBus.emitDomainEvent({
      type: "PHI_ACCESS",
      entityType: "Session",
      entityId: session.id,
      action,
      userId: session.userId,
      facilityId: session.facilityId,
      timestamp: new Date(),
    });
  }

  private logAiChecklistRuntime(
    sessionId: string,
    facilityId: string,
    runtime: ChecklistRuntimeMetadata,
  ): void {
    if (typeof process === "undefined" || process.env.NODE_ENV === "test") return;
    console.log(
      JSON.stringify({
        module: "ai_launch",
        surface: "checklist",
        sessionId,
        facilityId,
        runtime,
        timestamp: new Date().toISOString(),
      }),
    );
  }
}
