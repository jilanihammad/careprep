import type { PrismaClient, FollowUpTaskPriority, FollowUpTaskSource, FollowUpTaskStatus } from "@careprep/db";
import { ConflictError, NotFoundError, ValidationError } from "@careprep/shared";
import type { FollowUpTask, FollowUpTaskSuggestion } from "@careprep/shared";
import { toFollowUpTask } from "./task.mapper.js";

interface CreateTaskInput {
  facilityId: string;
  userId: string;
  patientId: string;
  sessionId?: string | null;
  title: string;
  description?: string | null;
  dueAt?: string | null;
  priority: FollowUpTaskPriority;
  source: FollowUpTaskSource;
  sourceDetail?: string | null;
}

interface ListTaskInput {
  facilityId: string;
  status?: FollowUpTaskStatus;
  patientId?: string;
  sessionId?: string;
  dueBefore?: string;
  limit: number;
}

export class TaskService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(input: ListTaskInput): Promise<FollowUpTask[]> {
    const tasks = await this.prisma.followUpTask.findMany({
      where: {
        facilityId: input.facilityId,
        status: input.status,
        patientId: input.patientId,
        sessionId: input.sessionId,
        dueAt: input.dueBefore ? { lte: new Date(input.dueBefore) } : undefined,
      },
      include: { patient: { select: { nameEncrypted: true, roomNumber: true } } },
      orderBy: [{ status: "asc" }, { dueAt: "asc" }, { createdAt: "desc" }],
      take: input.limit,
    });
    return tasks.map(toFollowUpTask);
  }

  async create(input: CreateTaskInput): Promise<FollowUpTask> {
    await this.assertPatientSession(input.facilityId, input.patientId, input.sessionId);
    const task = await this.prisma.followUpTask.create({
      data: {
        facilityId: input.facilityId,
        patientId: input.patientId,
        sessionId: input.sessionId ?? null,
        title: input.title,
        description: input.description ?? null,
        dueAt: input.dueAt ? new Date(input.dueAt) : null,
        priority: input.priority,
        source: input.source,
        sourceDetail: input.sourceDetail ?? null,
        createdByUserId: input.userId,
      },
      include: { patient: { select: { nameEncrypted: true, roomNumber: true } } },
    });
    return toFollowUpTask(task);
  }

  async update(
    id: string,
    facilityId: string,
    input: Partial<{
      title: string;
      description: string | null;
      dueAt: string | null;
      priority: FollowUpTaskPriority;
      status: FollowUpTaskStatus;
    }>,
  ): Promise<FollowUpTask> {
    await this.requireTask(id, facilityId);
    const task = await this.prisma.followUpTask.update({
      where: { id },
      data: {
        title: input.title,
        description: input.description,
        dueAt: input.dueAt === undefined ? undefined : input.dueAt ? new Date(input.dueAt) : null,
        priority: input.priority,
        status: input.status,
      },
      include: { patient: { select: { nameEncrypted: true, roomNumber: true } } },
    });
    return toFollowUpTask(task);
  }

  async complete(id: string, facilityId: string, userId: string): Promise<FollowUpTask> {
    const existing = await this.requireTask(id, facilityId);
    if (existing.status === "CANCELED") throw new ConflictError("Canceled tasks cannot be completed");
    if (existing.status === "COMPLETED") return toFollowUpTask(existing);

    const task = await this.prisma.followUpTask.update({
      where: { id },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        completedByUserId: userId,
      },
      include: { patient: { select: { nameEncrypted: true, roomNumber: true } } },
    });
    return toFollowUpTask(task);
  }

  async cancel(
    id: string,
    facilityId: string,
    userId: string,
    reason?: string | null,
  ): Promise<FollowUpTask> {
    const existing = await this.requireTask(id, facilityId);
    if (existing.status === "COMPLETED") throw new ConflictError("Completed tasks cannot be canceled");
    const task = await this.prisma.followUpTask.update({
      where: { id },
      data: {
        status: "CANCELED",
        canceledAt: new Date(),
        canceledByUserId: userId,
        cancelReason: reason ?? null,
      },
      include: { patient: { select: { nameEncrypted: true, roomNumber: true } } },
    });
    return toFollowUpTask(task);
  }

  async suggestions(sessionId: string, facilityId: string): Promise<FollowUpTaskSuggestion[]> {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, facilityId },
      select: {
        id: true,
        readinessJson: true,
        clinicianRecommendation: true,
        providerResponseText: true,
      },
    });
    if (!session) throw new NotFoundError("Session", sessionId);

    const suggestions: FollowUpTaskSuggestion[] = [];
    const readiness = session.readinessJson as
      | { missingCriticalData?: { label?: string; message?: string }[]; blockers?: { label?: string; message?: string }[] }
      | null;
    const missing = readiness?.missingCriticalData ?? readiness?.blockers ?? [];
    for (const item of missing.slice(0, 3)) {
      suggestions.push({
        id: `missing:${suggestions.length}`,
        title: `Complete missing data: ${item.label ?? item.message ?? "checklist item"}`,
        description: null,
        dueAt: null,
        priority: "ROUTINE",
        source: "MISSING_DATA_SUGGESTION",
        rationale: "Summary guardrails identified this as unresolved information.",
      });
    }

    if (session.providerResponseText) {
      suggestions.push({
        id: "provider-response-follow-up",
        title: "Carry out provider follow-up plan",
        description: "Review the documented provider response in the summary before completing.",
        dueAt: null,
        priority: "URGENT",
        source: "PROVIDER_RESPONSE_SUGGESTION",
        rationale: "Provider response was documented after the call.",
      });
    }

    if (session.clinicianRecommendation) {
      suggestions.push({
        id: "recommendation-follow-up",
        title: "Close the loop on clinician recommendation",
        description: "Confirm the nurse recommendation was addressed and documented.",
        dueAt: null,
        priority: "ROUTINE",
        source: "RECOMMENDATION_SUGGESTION",
        rationale: "A clinician-authored recommendation is present.",
      });
    }

    return suggestions;
  }

  private async requireTask(id: string, facilityId: string) {
    const task = await this.prisma.followUpTask.findFirst({
      where: { id, facilityId },
      include: { patient: { select: { nameEncrypted: true, roomNumber: true } } },
    });
    if (!task) throw new NotFoundError("Follow-up task", id);
    return task;
  }

  private async assertPatientSession(facilityId: string, patientId: string, sessionId?: string | null) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, facilityId, deletedAt: null },
      select: { id: true },
    });
    if (!patient) throw new ValidationError("Patient is not available in this facility");

    if (!sessionId) return;
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, facilityId },
      select: { patientId: true },
    });
    if (!session) throw new ValidationError("Session is not available in this facility");
    if (session.patientId !== patientId) {
      throw new ValidationError("Task patient and session patient do not match");
    }
  }
}
