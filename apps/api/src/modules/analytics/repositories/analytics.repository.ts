import type { PrismaClient } from "@careprep/db";
import type {
  IAnalyticsRepository,
  SessionAggRow,
} from "../interfaces/analytics-repository.interface.js";
import type {
  AnalyticsQuery,
  ComplaintCount,
  TelemetryEvent,
  ShiftBoundary,
} from "../types/analytics.types.js";
import { DEFAULT_SHIFT_BOUNDARY } from "../config/analytics.config.js";

/**
 * Analytics repository — aggregation queries over Session table.
 *
 * Uses Prisma for standard queries and raw SQL for aggregation
 * that Prisma's API cannot express efficiently.
 */
export class AnalyticsRepository implements IAnalyticsRepository {
  constructor(
    private readonly db: PrismaClient,
    private readonly shiftBoundary: ShiftBoundary = DEFAULT_SHIFT_BOUNDARY,
  ) {}

  async aggregateSessions(query: AnalyticsQuery): Promise<SessionAggRow[]> {
    const sessions = await this.db.session.findMany({
      where: this.buildWhere(query),
      select: {
        status: true,
        createdAt: true,
        durationSeconds: true,
      },
      orderBy: { createdAt: "asc" },
    });

    // Group by period in application code for portability
    const buckets = new Map<string, SessionAggRow>();

    for (const s of sessions) {
      // Apply shift filter if requested
      if (!this.shiftFilter(s.createdAt, query.shift ?? "all")) continue;

      const key = this.periodKey(s.createdAt, query.granularity);
      const bucket = buckets.get(key) ?? {
        period: key,
        total: 0,
        completed: 0,
        totalDurationSeconds: 0,
      };
      bucket.total += 1;
      if (s.status === "COMPLETED") {
        bucket.completed += 1;
      }
      bucket.totalDurationSeconds += s.durationSeconds ?? 0;
      buckets.set(key, bucket);
    }

    return Array.from(buckets.values());
  }

  async topComplaints(query: AnalyticsQuery, limit: number): Promise<ComplaintCount[]> {
    const sessions = await this.db.session.findMany({
      where: this.buildWhere(query),
      select: {
        complaintCategoryId: true,
        complaintCategory: { select: { label: true } },
      },
    });

    const counts = new Map<string, { label: string; count: number }>();
    for (const s of sessions) {
      const existing = counts.get(s.complaintCategoryId);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(s.complaintCategoryId, {
          label: s.complaintCategory.label,
          count: 1,
        });
      }
    }

    return Array.from(counts.entries())
      .map(([categoryId, v]) => ({ categoryId, ...v }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  }

  async repeatSessionRate(query: AnalyticsQuery): Promise<number> {
    const sessions = await this.db.session.findMany({
      where: this.buildWhere(query),
      select: { patientId: true },
    });

    if (sessions.length === 0) return 0;

    const patientCounts = new Map<string, number>();
    for (const s of sessions) {
      patientCounts.set(s.patientId, (patientCounts.get(s.patientId) ?? 0) + 1);
    }

    const totalPatients = patientCounts.size;
    const repeatPatients = Array.from(patientCounts.values()).filter((c) => c > 1).length;

    return totalPatients > 0 ? repeatPatients / totalPatients : 0;
  }

  async insertTelemetryBatch(events: TelemetryEvent[]): Promise<void> {
    if (events.length === 0) return;

    // Store telemetry as AuditLog entries with action prefix "TELEMETRY:"
    await this.db.auditLog.createMany({
      data: events.map((e) => ({
        userId: e.userId,
        action: `TELEMETRY:${e.eventType}`,
        entityType: "telemetry",
        entityId: e.facilityId,
        detailsJson: e.payload as Parameters<
          PrismaClient["auditLog"]["create"]
        >[0]["data"]["detailsJson"],
        timestamp: e.occurredAt,
      })),
    });
  }

  // ---- private helpers ----

  private buildWhere(query: AnalyticsQuery) {
    const where: Record<string, unknown> = {
      facilityId: query.facilityId,
      createdAt: { gte: query.from, lte: query.to },
    };

    if (query.complaintCategoryId) {
      where.complaintCategoryId = query.complaintCategoryId;
    }
    if (query.nurseId) {
      where.userId = query.nurseId;
    }

    return where;
  }

  /**
   * Filter sessions by shift. Returns true if the session's createdAt
   * falls within the requested shift window.
   */
  shiftFilter(createdAt: Date, shift: "day" | "night" | "all"): boolean {
    if (shift === "all") return true;

    const hour = createdAt.getUTCHours();
    const dayHour = parseInt(this.shiftBoundary.dayStart.split(":")[0]!, 10);
    const nightHour = parseInt(this.shiftBoundary.nightStart.split(":")[0]!, 10);

    if (shift === "day") {
      return hour >= dayHour && hour < nightHour;
    }
    // night: wraps midnight
    return hour >= nightHour || hour < dayHour;
  }

  private periodKey(date: Date, granularity: string): string {
    const iso = date.toISOString();
    switch (granularity) {
      case "hour":
        return iso.slice(0, 13); // "2025-01-15T08"
      case "day":
        return iso.slice(0, 10); // "2025-01-15"
      case "week": {
        // ISO week: Monday-based
        const d = new Date(date);
        const day = d.getUTCDay() || 7;
        d.setUTCDate(d.getUTCDate() - day + 1);
        return d.toISOString().slice(0, 10);
      }
      case "month":
        return iso.slice(0, 7); // "2025-01"
      default:
        return iso.slice(0, 10);
    }
  }
}
