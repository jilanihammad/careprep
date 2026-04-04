import type { PrismaClient } from "@careprep/db";
import { Prisma } from "@careprep/db";
import type { IAuditRepository } from "../interfaces/audit-repository.interface.js";
import type { AuditEntry, AuditQueryFilters, CreateAuditEntry } from "../types/audit.types.js";
import type { AuditAction } from "../types/audit.types.js";

/**
 * Append-only audit repository backed by Prisma.
 * Only INSERT and SELECT — no update/delete methods exist by design.
 *
 * DEPLOYMENT NOTE: DB-level REVOKE must be applied to enforce append-only at PostgreSQL level.
 * Run: REVOKE UPDATE, DELETE ON "AuditLog" FROM careprep;
 * See: packages/db/prisma/migrations/manual_audit_readonly.sql
 *
 * PARTITIONING & RETENTION (infrastructure-level, bead hq-2wiq1):
 * - Partitioning: Monthly range partitions on "timestamp" column via cron/IaC.
 *   Prisma does not support native PG partitioning; see packages/db/prisma/partitioning.sql.
 * - Archival: Rows older than 12 months detached and exported to S3 cold storage.
 * - Retention: 6-year minimum per HIPAA §164.530(j). Cold-storage data retained for full window.
 */
export class AuditRepository implements IAuditRepository {
  constructor(private readonly db: PrismaClient) {}

  async append(entry: CreateAuditEntry): Promise<AuditEntry> {
    // Merge userAgent into detailsJson if provided
    const details = entry.userAgent
      ? { ...entry.detailsJson, userAgent: entry.userAgent }
      : entry.detailsJson;

    const row = await this.db.auditLog.create({
      data: {
        userId: entry.userId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        ipAddress: entry.ipAddress ?? null,
        detailsJson: details ? (details as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
      },
    });

    return this.toAuditEntry(row);
  }

  async findMany(filters: AuditQueryFilters): Promise<{ entries: AuditEntry[]; total: number }> {
    const where = this.buildWhere(filters);
    const limit = Math.min(filters.limit ?? 50, 500);
    const offset = filters.offset ?? 0;

    const [rows, total] = await Promise.all([
      this.db.auditLog.findMany({
        where,
        orderBy: { timestamp: "desc" },
        take: limit,
        skip: offset,
      }),
      this.db.auditLog.count({ where }),
    ]);

    return {
      entries: rows.map((r) => this.toAuditEntry(r)),
      total,
    };
  }

  private buildWhere(filters: AuditQueryFilters) {
    const where: Record<string, unknown> = {};

    if (filters.userId) where.userId = filters.userId;
    if (filters.action) where.action = filters.action;
    if (filters.entityType) where.entityType = filters.entityType;
    if (filters.entityId) where.entityId = filters.entityId;

    if (filters.startDate || filters.endDate) {
      const timestamp: Record<string, Date> = {};
      if (filters.startDate) timestamp.gte = filters.startDate;
      if (filters.endDate) timestamp.lte = filters.endDate;
      where.timestamp = timestamp;
    }

    return where;
  }

  private toAuditEntry(row: {
    id: string;
    userId: string;
    action: string;
    entityType: string;
    entityId: string;
    ipAddress: string | null;
    timestamp: Date;
    detailsJson: unknown;
  }): AuditEntry {
    return {
      id: row.id,
      userId: row.userId,
      action: row.action as AuditAction,
      entityType: row.entityType,
      entityId: row.entityId,
      ipAddress: row.ipAddress,
      timestamp: row.timestamp,
      detailsJson: row.detailsJson as AuditEntry["detailsJson"],
    };
  }
}
