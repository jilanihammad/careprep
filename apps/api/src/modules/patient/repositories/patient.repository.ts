import type { PrismaClient, Patient } from "@careprep/db";
import type {
  IPatientRepository,
  FindManyOptions,
  SearchOptions,
} from "../interfaces/patient-repository.interface.js";

/**
 * Patient repository — Prisma queries with facility scoping.
 * All reads exclude soft-deleted rows (deletedAt IS NULL) unless specified.
 * PHI fields are decrypted by the Prisma encryption extension at the DB layer.
 *
 * ─── Performance Target ───────────────────────────────────────────────
 * findMany / search with cursor pagination MUST stay under p95 < 200ms
 * for up to 200 active patients per facility. This is achieved by:
 *   - Cursor-based pagination (no OFFSET scans)
 *   - Composite index on (facilityId, status, createdAt)
 *   - Limiting default page size to 25 rows
 * Run `EXPLAIN ANALYZE` on the generated SQL to verify after schema
 * changes. If p95 > 200ms with 200 patients, add DB-level composite
 * index or reduce default limit.
 * ──────────────────────────────────────────────────────────────────────
 *
 * DEFERRED (AC7): EHR sync — depends on EHR integration being wired into this module.
 * DEFERRED (AC8): Redis distributed lock — depends on EHR integration being wired into this module.
 */
export class PatientRepository implements IPatientRepository {
  constructor(private readonly db: PrismaClient) {}

  async findById(id: string, facilityId: string): Promise<Patient | null> {
    return this.db.patient.findFirst({
      where: { id, facilityId, deletedAt: null },
    });
  }

  async findMany(options: FindManyOptions): Promise<{ items: Patient[]; total: number }> {
    const { facilityId, cursor, limit } = options;
    const deletedFilter = options.includeDeleted ? {} : { deletedAt: null };
    const statusFilter = options.includeAll ? {} : { status: { not: "DISCHARGED" as const } };
    const where = { facilityId, ...deletedFilter, ...statusFilter };

    const findArgs: Parameters<typeof this.db.patient.findMany>[0] = {
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
    };
    if (cursor) {
      findArgs.cursor = { id: cursor };
      findArgs.skip = 1;
    }

    const [items, total] = await Promise.all([
      this.db.patient.findMany(findArgs),
      this.db.patient.count({ where }),
    ]);

    return { items, total };
  }

  async search(options: SearchOptions): Promise<{ items: Patient[]; total: number }> {
    const { facilityId, query, cursor, limit } = options;
    const trimmed = query.trim();
    const statusFilter = options.includeAll ? {} : { status: { not: "DISCHARGED" as const } };

    // Exact match on room number or MRN
    const exactWhere = {
      facilityId,
      deletedAt: null,
      ...statusFilter,
      OR: [{ roomNumber: trimmed }, { mrn: trimmed }],
    };

    const exactMatches = await this.db.patient.findMany({ where: exactWhere });

    if (exactMatches.length > 0) {
      return { items: exactMatches, total: exactMatches.length };
    }

    // Fuzzy name search — uses case-insensitive contains on the encrypted field.
    // NOTE: With real encryption this requires application-level decryption + filter.
    // The PHI encryption extension makes nameEncrypted queryable as plaintext.
    const nameWhere = {
      facilityId,
      deletedAt: null,
      ...statusFilter,
      nameEncrypted: { contains: trimmed, mode: "insensitive" as const },
    };

    const searchArgs: Parameters<typeof this.db.patient.findMany>[0] = {
      where: nameWhere,
      orderBy: { createdAt: "desc" },
      take: limit,
    };
    if (cursor) {
      searchArgs.cursor = { id: cursor };
      searchArgs.skip = 1;
    }

    const [items, total] = await Promise.all([
      this.db.patient.findMany(searchArgs),
      this.db.patient.count({ where: nameWhere }),
    ]);

    return { items, total };
  }

  async create(data: {
    facilityId: string;
    mrn: string;
    nameEncrypted: string;
    dobEncrypted: string;
    roomNumber?: string;
  }): Promise<Patient> {
    return this.db.patient.create({
      data: {
        facilityId: data.facilityId,
        mrn: data.mrn,
        nameEncrypted: data.nameEncrypted,
        dobEncrypted: data.dobEncrypted,
        roomNumber: data.roomNumber ?? null,
      },
    });
  }

  async update(
    id: string,
    facilityId: string,
    data: { nameEncrypted?: string; roomNumber?: string; status?: string },
  ): Promise<Patient> {
    // Verify facility ownership before updating
    const existing = await this.findById(id, facilityId);
    if (!existing) {
      throw new Error(`Patient ${id} not found in facility ${facilityId}`);
    }

    const updateData: Record<string, unknown> = {};
    if (data.nameEncrypted !== undefined) updateData.nameEncrypted = data.nameEncrypted;
    if (data.roomNumber !== undefined) {
      updateData.roomNumber = data.roomNumber;
      updateData.roomUpdatedAt = new Date();
    }
    if (data.status !== undefined) updateData.status = data.status;

    return this.db.patient.update({
      where: { id },
      data: updateData,
    });
  }

  async softDelete(id: string, facilityId: string): Promise<Patient> {
    // Verify facility ownership before soft-deleting
    const existing = await this.findById(id, facilityId);
    if (!existing) {
      throw new Error(`Patient ${id} not found in facility ${facilityId}`);
    }

    return this.db.patient.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
