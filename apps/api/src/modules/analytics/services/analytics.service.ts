import type { Prisma, PrismaClient } from "@careprep/db";
import type { UnresolvedRiskResult, UnresolvedRiskDrilldownItem } from "@careprep/shared";
import type { IAnalyticsService } from "../interfaces/analytics-service.interface.js";
import type { IAnalyticsRepository } from "../interfaces/analytics-repository.interface.js";
import type { TelemetryWriterService } from "./telemetry-writer.service.js";
import type {
  AnalyticsQuery,
  AnalyticsResult,
  MetricBucket,
  TelemetryEvent,
  UnresolvedRiskQuery,
} from "../types/analytics.types.js";

/**
 * Analytics service — query orchestration with graceful degradation.
 *
 * - Aggregates call volume, completion rate, avg prep time, top complaints, repeat-session rate.
 * - Delegates telemetry writes to the TelemetryWriterService (non-blocking).
 * - On DB timeout, returns a structured error rather than a generic 500.
 */
export class AnalyticsService implements IAnalyticsService {
  constructor(
    private readonly repo: IAnalyticsRepository,
    private readonly telemetryWriter: TelemetryWriterService,
    private readonly prisma?: PrismaClient,
  ) {}

  async query(params: AnalyticsQuery): Promise<AnalyticsResult> {
    try {
      const [rows, topComplaints, repeatRate] = await Promise.all([
        this.repo.aggregateSessions(params),
        this.repo.topComplaints(params, 10),
        this.repo.repeatSessionRate(params),
      ]);

      const callVolume: MetricBucket[] = rows.map((r) => ({
        period: r.period,
        value: r.total,
      }));

      const completionRate: MetricBucket[] = rows.map((r) => ({
        period: r.period,
        value: r.total > 0 ? r.completed / r.total : 0,
      }));

      const avgPrepTimeSeconds: MetricBucket[] = rows.map((r) => ({
        period: r.period,
        value: r.completed > 0 ? r.totalDurationSeconds / r.completed : 0,
      }));

      return {
        facilityId: params.facilityId,
        from: params.from.toISOString(),
        to: params.to.toISOString(),
        granularity: params.granularity,
        shift: params.shift,
        callVolume,
        completionRate,
        avgPrepTimeSeconds,
        topComplaints,
        repeatSessionRate: repeatRate,
      };
    } catch (err: unknown) {
      // Graceful degradation: structured error for DB timeouts
      if (isTimeoutError(err)) {
        throw new AnalyticsTimeoutError("Analytics query timed out. Please narrow date range.");
      }
      throw err;
    }
  }

  async exportCsv(params: AnalyticsQuery): Promise<string> {
    const result = await this.query(params);

    const header = "Period,Call Volume,Completion Rate,Avg Prep Time (seconds)";
    const rows = result.callVolume.map((cv, i) => {
      const cr = result.completionRate[i]?.value ?? 0;
      const apt = result.avgPrepTimeSeconds[i]?.value ?? 0;
      return `${cv.period},${cv.value},${(cr * 100).toFixed(1)}%,${apt.toFixed(0)}`;
    });

    const complaintsHeader = "\nTop Complaints\nCategory,Count";
    const complaintRows = result.topComplaints.map((c) => `${c.label},${c.count}`);

    const summary = `\nRepeat Session Rate,${(result.repeatSessionRate * 100).toFixed(1)}%`;

    return [header, ...rows, complaintsHeader, ...complaintRows, summary].join("\n");
  }

  recordTelemetryEvent(event: TelemetryEvent): void {
    this.telemetryWriter.enqueue(event);
  }

  async unresolvedRisk(params: UnresolvedRiskQuery): Promise<UnresolvedRiskResult> {
    if (!this.prisma) {
      throw new AnalyticsTimeoutError("Unresolved risk analytics are not configured.");
    }
    const asOf = new Date();
    const limit = Math.min(Math.max(params.limit, 1), 20);
    const blockedSessionWhere: Prisma.SessionWhereInput = {
      facilityId: params.facilityId,
      status: { in: ["IN_PROGRESS", "READY"] },
      readinessJson: { path: ["status"], equals: "BLOCKED" },
    };
    const overdueTaskWhere: Prisma.FollowUpTaskWhereInput = {
      facilityId: params.facilityId,
      status: "OPEN",
      dueAt: { lt: asOf },
    };
    const missingProviderResponseWhere: Prisma.SessionWhereInput = {
      facilityId: params.facilityId,
      status: { in: ["READY", "COMPLETED"] },
      providerResponseText: null,
      OR: [
        { clinicianRecommendation: { not: null } },
        { priority: { in: ["URGENT", "STAT"] } },
        { providerMetadata: { path: ["providerContactExpected"], equals: true } },
      ],
    };
    const urgentSessionWhere: Prisma.SessionWhereInput = {
      facilityId: params.facilityId,
      status: { in: ["IN_PROGRESS", "READY"] },
      priority: { in: ["URGENT", "STAT"] },
    };

    const [
      blockedSessions,
      blockedSessionCount,
      overdueTasks,
      overdueTaskCount,
      missingProviderResponses,
      missingProviderResponseCount,
      urgentSessions,
      urgentSessionCount,
      repeatCandidates,
      repeatGroups,
    ] = await Promise.all([
      this.prisma.session.findMany({
        where: blockedSessionWhere,
        include: {
          patient: { select: { id: true, nameEncrypted: true, roomNumber: true } },
          complaintCategory: { select: { label: true } },
        },
        orderBy: { updatedAt: "asc" },
        take: limit,
      }),
      this.prisma.session.count({ where: blockedSessionWhere }),
      this.prisma.followUpTask.findMany({
        where: overdueTaskWhere,
        include: { patient: { select: { id: true, nameEncrypted: true, roomNumber: true } } },
        orderBy: { dueAt: "asc" },
        take: limit,
      }),
      this.prisma.followUpTask.count({ where: overdueTaskWhere }),
      this.prisma.session.findMany({
        where: missingProviderResponseWhere,
        include: {
          patient: { select: { id: true, nameEncrypted: true, roomNumber: true } },
          complaintCategory: { select: { label: true } },
        },
        orderBy: { updatedAt: "asc" },
        take: limit,
      }),
      this.prisma.session.count({ where: missingProviderResponseWhere }),
      this.prisma.session.findMany({
        where: urgentSessionWhere,
        include: {
          patient: { select: { id: true, nameEncrypted: true, roomNumber: true } },
          complaintCategory: { select: { label: true } },
        },
        orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
        take: limit,
      }),
      this.prisma.session.count({ where: urgentSessionWhere }),
      this.prisma.session.findMany({
        where: {
          facilityId: params.facilityId,
          status: { not: "ABANDONED" },
          createdAt: { gte: params.from, lte: params.to },
        },
        include: {
          patient: { select: { id: true, nameEncrypted: true, roomNumber: true } },
          complaintCategory: { select: { id: true, label: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      this.prisma.session.groupBy({
        by: ["patientId", "complaintCategoryId"],
        where: {
          facilityId: params.facilityId,
          status: { not: "ABANDONED" },
          createdAt: { gte: params.from, lte: params.to },
        },
        _count: { _all: true },
      }),
    ]);

    const repeatRows = buildRepeatRows(repeatCandidates, limit);
    const highPriorityWork = [
      ...overdueTasks.slice(0, Math.ceil(limit / 2)).map((task) =>
        taskToRisk(task, "high_priority_work", "Overdue follow-up needs attention"),
      ),
      ...urgentSessions.slice(0, Math.floor(limit / 2)).map((session) =>
        sessionToRisk(session, "high_priority_work", "Urgent or STAT work remains active"),
      ),
    ].slice(0, limit);

    return {
      facilityId: params.facilityId,
      asOf: asOf.toISOString(),
      window: { from: params.from.toISOString(), to: params.to.toISOString() },
      partialData: [],
      counts: {
        blockedSessions: blockedSessionCount,
        overdueTasks: overdueTaskCount,
        missingProviderResponses: missingProviderResponseCount,
        urgentSessions: urgentSessionCount,
        repeatConditionChanges: repeatGroups.filter((group) => group._count._all >= 2).length,
        highPriorityWork: overdueTaskCount + urgentSessionCount,
      },
      drilldowns: {
        blockedSessions: blockedSessions.map((session) =>
          sessionToRisk(session, "blocked_session", "Checklist readiness is blocked"),
        ),
        overdueTasks: overdueTasks.map((task) =>
          taskToRisk(task, "overdue_task", "Follow-up task is overdue"),
        ),
        missingProviderResponses: missingProviderResponses.map((session) =>
          sessionToRisk(session, "missing_provider_response", "Provider response not documented"),
        ),
        urgentSessions: urgentSessions.map((session) =>
          sessionToRisk(session, "urgent_session", "Urgent or STAT prep remains active"),
        ),
        repeatConditionChanges: repeatRows,
        highPriorityWork,
      },
    };
  }
}

/**
 * Structured error for analytics timeout — returns 504 instead of 500.
 */
export class AnalyticsTimeoutError extends Error {
  readonly statusCode = 504;
  constructor(message: string) {
    super(message);
    this.name = "AnalyticsTimeoutError";
  }
}

function sessionToRisk(
  session: {
    id: string;
    patientId: string;
    status: string;
    priority: string;
    updatedAt: Date;
    createdAt: Date;
    patient: { id: string; nameEncrypted: string; roomNumber: string | null };
    complaintCategory: { label: string };
  },
  kind: UnresolvedRiskDrilldownItem["kind"],
  reason: string,
): UnresolvedRiskDrilldownItem {
  return {
    id: `${kind}:${session.id}`,
    kind,
    patient: {
      id: session.patient.id,
      name: cleanName(session.patient.nameEncrypted),
      room: session.patient.roomNumber,
    },
    sessionId: session.id,
    taskId: null,
    reason: `${reason}: ${session.complaintCategory.label}`,
    status: session.status,
    severity: session.priority === "STAT" ? "stat" : session.priority === "URGENT" ? "urgent" : "attention",
    dueAt: null,
    updatedAt: session.updatedAt.toISOString(),
    ageLabel: ageLabel(session.createdAt),
    action: {
      label: session.status === "READY" ? "Open summary" : "Open checklist",
      href: session.status === "READY" ? `/sessions/${session.id}/summary` : `/sessions/${session.id}`,
    },
  };
}

function taskToRisk(
  task: {
    id: string;
    patientId: string;
    title: string;
    status: string;
    priority: string;
    dueAt: Date | null;
    updatedAt: Date;
    patient: { id: string; nameEncrypted: string; roomNumber: string | null };
  },
  kind: UnresolvedRiskDrilldownItem["kind"],
  reason: string,
): UnresolvedRiskDrilldownItem {
  return {
    id: `${kind}:${task.id}`,
    kind,
    patient: {
      id: task.patient.id,
      name: cleanName(task.patient.nameEncrypted),
      room: task.patient.roomNumber,
    },
    sessionId: null,
    taskId: task.id,
    reason: `${reason}: ${task.title}`,
    status: task.status,
    severity: task.priority === "URGENT" ? "urgent" : "attention",
    dueAt: task.dueAt?.toISOString() ?? null,
    updatedAt: task.updatedAt.toISOString(),
    ageLabel: task.dueAt ? overdueLabel(task.dueAt) : "No due time",
    action: { label: "Open resident", href: `/patients/${task.patientId}` },
  };
}

function buildRepeatRows(
  sessions: Array<{
    patientId: string;
    createdAt: Date;
    patient: { id: string; nameEncrypted: string; roomNumber: string | null };
    complaintCategory: { id: string; label: string };
  }>,
  limit: number,
): UnresolvedRiskDrilldownItem[] {
  const groups = new Map<string, typeof sessions>();
  for (const session of sessions) {
    const key = `${session.patientId}:${session.complaintCategory.id}`;
    groups.set(key, [...(groups.get(key) ?? []), session]);
  }

  return [...groups.values()]
    .filter((group) => group.length >= 2)
    .sort((a, b) => b.length - a.length || b[0]!.createdAt.getTime() - a[0]!.createdAt.getTime())
    .slice(0, limit)
    .map((group) => {
      const latest = group[0]!;
      return {
        id: `repeat:${latest.patientId}:${latest.complaintCategory.id}`,
        kind: "repeat_condition_change",
        patient: {
          id: latest.patient.id,
          name: cleanName(latest.patient.nameEncrypted),
          room: latest.patient.roomNumber,
        },
        sessionId: null,
        taskId: null,
        reason: `${group.length} ${latest.complaintCategory.label} sessions in the selected window`,
        status: "OPEN_SIGNAL",
        severity: "attention",
        dueAt: null,
        updatedAt: latest.createdAt.toISOString(),
        ageLabel: ageLabel(latest.createdAt),
        action: { label: "Review resident", href: `/patients/${latest.patientId}` },
      };
    });
}

function cleanName(value: string) {
  return value.replace(/^enc:/, "").replaceAll("_", " ");
}

function ageLabel(date: Date) {
  const hours = Math.max(0, Math.round((Date.now() - date.getTime()) / 3_600_000));
  return hours < 1 ? "less than 1 hour ago" : `${hours}h ago`;
}

function overdueLabel(date: Date) {
  const hours = Math.max(0, Math.round((Date.now() - date.getTime()) / 3_600_000));
  return hours < 1 ? "due now" : `${hours}h overdue`;
}

function isTimeoutError(err: unknown): boolean {
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes("timeout") ||
      msg.includes("canceling statement due to statement timeout") ||
      msg.includes("timed out")
    );
  }
  return false;
}
