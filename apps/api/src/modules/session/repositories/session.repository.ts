import type { PrismaClient, Session } from "@careprep/db";
import { ConflictError } from "@careprep/shared";
import type {
  ISessionRepository,
  CreateSessionData,
  UpdateSessionData,
} from "../interfaces/session-repository.interface.js";

/**
 * Session repository — Prisma queries with facility scoping and optimistic concurrency.
 *
 * The `version` field is stored in providerMetadata.version for optimistic locking.
 * On update, the caller must provide the expected version; a mismatch throws ConflictError.
 */
export class SessionRepository implements ISessionRepository {
  constructor(private readonly db: PrismaClient) {}

  async findById(id: string, facilityId: string): Promise<Session | null> {
    return this.db.session.findFirst({
      where: { id, facilityId },
    });
  }

  async findByIdempotencyKey(key: string, facilityId: string): Promise<Session | null> {
    // Idempotency key is stored in providerMetadata.idempotencyKey
    const sessions = await this.db.session.findMany({
      where: { facilityId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return (
      sessions.find((s) => {
        const meta = s.providerMetadata as Record<string, unknown> | null;
        return meta?.idempotencyKey === key;
      }) ?? null
    );
  }

  async create(data: CreateSessionData): Promise<Session> {
    return this.db.session.create({
      data: {
        userId: data.userId,
        patientId: data.patientId,
        facilityId: data.facilityId,
        complaintCategoryId: data.complaintCategoryId,
        chiefComplaintText: data.chiefComplaintText,
        mode: data.mode as "RAPID" | "FULL",
        priority: data.priority as "ROUTINE" | "URGENT" | "STAT",
        status: "IN_PROGRESS",
        providerMetadata: {
          version: 1,
          idempotencyKey: data.idempotencyKey,
        },
      },
    });
  }

  async update(
    id: string,
    facilityId: string,
    data: UpdateSessionData,
    expectedVersion: number,
  ): Promise<Session> {
    const existing = await this.findById(id, facilityId);
    if (!existing) {
      throw new Error(`Session ${id} not found in facility ${facilityId}`);
    }

    const meta = (existing.providerMetadata as Record<string, unknown>) ?? {};
    const currentVersion = (meta.version as number) ?? 1;

    if (currentVersion !== expectedVersion) {
      throw new ConflictError(
        `Session version conflict: expected ${expectedVersion}, got ${currentVersion}`,
      );
    }

    const updatePayload: Record<string, unknown> = {};
    if (data.status !== undefined) updatePayload.status = data.status;
    if (data.chiefComplaintText !== undefined) updatePayload.chiefComplaintText = data.chiefComplaintText;
    if (data.complaintCategoryId !== undefined) updatePayload.complaintCategoryId = data.complaintCategoryId;
    if (data.checklistJson !== undefined) updatePayload.checklistJson = data.checklistJson;
    if (data.responsesJson !== undefined) updatePayload.responsesJson = data.responsesJson;
    if (data.readinessJson !== undefined) updatePayload.readinessJson = data.readinessJson;
    if (data.synthesisJson !== undefined) updatePayload.synthesisJson = data.synthesisJson;
    if (data.clinicianRecommendation !== undefined) {
      updatePayload.clinicianRecommendation = data.clinicianRecommendation;
    }
    if (data.summaryText !== undefined) updatePayload.summaryText = data.summaryText;
    if (data.handoffText !== undefined) updatePayload.handoffText = data.handoffText;
    if (data.completedAt !== undefined) updatePayload.completedAt = data.completedAt;
    if (data.durationSeconds !== undefined) updatePayload.durationSeconds = data.durationSeconds;
    if (data.promptVersion !== undefined) updatePayload.promptVersion = data.promptVersion;

    // Bump version in providerMetadata
    updatePayload.providerMetadata = {
      ...meta,
      version: currentVersion + 1,
      ...(data.providerMetadata as Record<string, unknown> | undefined),
    };

    return this.db.session.update({
      where: { id },
      data: updatePayload,
    });
  }

  async findByFacility(facilityId: string, statuses?: string[]): Promise<Session[]> {
    const where: Record<string, unknown> = { facilityId };
    if (statuses && statuses.length > 0) {
      where.status = { in: statuses };
    }
    return this.db.session.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100, // demo-scale limit
    });
  }

  async findByPatient(patientId: string, facilityId: string): Promise<Session[]> {
    return this.db.session.findMany({
      where: { patientId, facilityId },
      orderBy: { createdAt: "desc" },
    });
  }

  async findByPatientWithStatus(
    patientId: string,
    facilityId: string,
    statuses: string[],
  ): Promise<Session[]> {
    return this.db.session.findMany({
      where: {
        patientId,
        facilityId,
        status: { in: statuses as Session["status"][] },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async findActiveSessionIds(
    facilityId: string,
    patientIds: string[],
  ): Promise<Map<string, string>> {
    if (patientIds.length === 0) return new Map();

    // Get the most recent IN_PROGRESS or READY session per patient
    const sessions = await this.db.session.findMany({
      where: {
        facilityId,
        patientId: { in: patientIds },
        status: { in: ["IN_PROGRESS", "READY"] },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, patientId: true },
    });

    // First match per patient wins (ordered by createdAt desc)
    const map = new Map<string, string>();
    for (const s of sessions) {
      if (!map.has(s.patientId)) {
        map.set(s.patientId, s.id);
      }
    }
    return map;
  }

  async findCategoryCode(categoryId: string): Promise<string | null> {
    const category = await this.db.complaintCategory.findUnique({
      where: { id: categoryId },
      select: { code: true },
    });
    return category?.code ?? null;
  }
}
