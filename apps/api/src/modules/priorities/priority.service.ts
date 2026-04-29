import type { Prisma, PrismaClient } from "@careprep/db";
import type { ShiftPrioritiesResult, ShiftPriorityItem, ShiftPrioritySeverity } from "@careprep/shared";

const HIGH_RISK_CODES = new Set([
  "SHORTNESS_OF_BREATH",
  "CHEST_PAIN",
  "FALL",
  "MENTAL_STATUS_CHANGE",
  "FEVER",
  "ABNORMAL_VITALS",
  "UNCONTROLLED_PAIN",
  "BLEEDING",
  "GI_RED_FLAGS",
]);

export class PriorityService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(input: {
    facilityId: string;
    asOf?: string;
    windowHours?: number;
    limit?: number;
  }): Promise<ShiftPrioritiesResult> {
    const asOf = input.asOf ? new Date(input.asOf) : new Date();
    const windowHours = input.windowHours ?? 24;
    const limit = Math.min(Math.max(input.limit ?? 25, 1), 50);
    const windowStart = new Date(asOf.getTime() - windowHours * 60 * 60 * 1000);
    const agingCutoff = new Date(asOf.getTime() - 2 * 60 * 60 * 1000);
    const urgentSessionWhere: Prisma.SessionWhereInput = {
      facilityId: input.facilityId,
      status: { in: ["IN_PROGRESS", "READY"] },
      priority: { in: ["URGENT", "STAT"] },
    };
    const blockedPrepWhere: Prisma.SessionWhereInput = {
      facilityId: input.facilityId,
      status: { in: ["IN_PROGRESS", "READY"] },
      readinessJson: { path: ["status"], equals: "BLOCKED" },
    };

    const [tasks, overdueTaskCount, sessions, urgentSessionCount, blockedPrepCount] = await Promise.all([
      this.prisma.followUpTask.findMany({
        where: { facilityId: input.facilityId, status: "OPEN" },
        include: { patient: { select: { nameEncrypted: true, roomNumber: true } } },
        orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
        take: 100,
      }),
      this.prisma.followUpTask.count({
        where: { facilityId: input.facilityId, status: "OPEN", dueAt: { lt: asOf } },
      }),
      this.prisma.session.findMany({
        where: {
          facilityId: input.facilityId,
          OR: [
            { status: { in: ["IN_PROGRESS", "READY"] } },
            { createdAt: { gte: windowStart } },
          ],
        },
        include: {
          patient: { select: { nameEncrypted: true, roomNumber: true } },
          complaintCategory: { select: { code: true, label: true } },
        },
        orderBy: [{ createdAt: "asc" }],
        take: 150,
      }),
      this.prisma.session.count({ where: urgentSessionWhere }),
      this.prisma.session.count({ where: blockedPrepWhere }),
    ]);

    const items: ShiftPriorityItem[] = [];

    for (const task of tasks) {
      const overdue = task.dueAt ? task.dueAt.getTime() < asOf.getTime() : false;
      const urgent = task.priority === "URGENT";
      const score = overdue ? (urgent ? 110 : 90) : urgent ? 35 : 20;
      items.push({
        id: `task:${task.id}`,
        kind: overdue ? "overdue_task" : "open_task",
        rank: 0,
        score,
        severity: overdue ? (urgent ? "urgent" : "attention") : urgent ? "urgent" : "routine",
        reasons: [overdue ? "Follow-up task is overdue" : "Open follow-up task"],
        patient: {
          id: task.patientId,
          name: cleanName(task.patient.nameEncrypted),
          room: task.patient.roomNumber,
        },
        session: task.sessionId ? { id: task.sessionId, status: "OPEN_TASK" } : null,
        task: { id: task.id, status: task.status },
        primaryAction: { label: overdue ? "Complete task" : "Open task", href: `/patients/${task.patientId}` },
        secondaryActions: task.sessionId
          ? [{ label: "Open session", href: `/sessions/${task.sessionId}` }]
          : [],
        createdAt: task.createdAt.toISOString(),
        dueAt: task.dueAt?.toISOString() ?? null,
        source: task.source,
      });
    }

    for (const session of sessions) {
      const meta = (session.providerMetadata as Record<string, unknown>) ?? {};
      const readiness = session.readinessJson as { status?: string; blockers?: unknown[] } | null;
      const emergency = Boolean(meta.isEmergency);
      const highRisk = HIGH_RISK_CODES.has(session.complaintCategory.code);
      const active = session.status === "IN_PROGRESS" || session.status === "READY";
      const aging = active && session.createdAt.getTime() <= agingCutoff.getTime();

      if (active && (session.priority === "STAT" || emergency)) {
        items.push(sessionItem(session, "stat_session", 105, "stat", "STAT or emergency prep is active"));
      } else if (active && session.priority === "URGENT") {
        items.push(sessionItem(session, "urgent_session", 80, "urgent", "Urgent prep session is active"));
      }

      if (active && readiness?.status === "BLOCKED") {
        items.push(sessionItem(session, "blocked_readiness", 70, "attention", "Readiness is blocked"));
      }

      if (aging) {
        items.push(sessionItem(session, "aging_active_prep", 45, "attention", "Active prep is older than 2 hours"));
      }

      if (session.createdAt >= windowStart && highRisk) {
        items.push(
          sessionItem(
            session,
            "high_risk_recent",
            30,
            "attention",
            `Recent high-risk complaint: ${session.complaintCategory.label}`,
          ),
        );
      }
    }

    const allItems = items.sort((a, b) => comparePriority(a, b));
    const sorted = allItems
      .slice(0, limit)
      .map((item, index) => ({ ...item, rank: index + 1 }));

    return {
      asOf: asOf.toISOString(),
      windowHours,
      items: sorted,
      counts: {
        overdueTasks: overdueTaskCount,
        urgentSessions: urgentSessionCount,
        blockedPrep: blockedPrepCount,
      },
    };
  }
}

function sessionItem(
  session: {
    id: string;
    patientId: string;
    status: string;
    priority: string;
    createdAt: Date;
    patient: { nameEncrypted: string; roomNumber: string | null };
  },
  kind: ShiftPriorityItem["kind"],
  score: number,
  severity: ShiftPrioritySeverity,
  reason: string,
): ShiftPriorityItem {
  const href = session.status === "READY" ? `/sessions/${session.id}/summary` : `/sessions/${session.id}`;
  return {
    id: `${kind}:${session.id}`,
    kind,
    rank: 0,
    score,
    severity,
    reasons: [reason],
    patient: {
      id: session.patientId,
      name: cleanName(session.patient.nameEncrypted),
      room: session.patient.roomNumber,
    },
    session: { id: session.id, status: session.status },
    task: null,
    primaryAction: {
      label: session.status === "READY" ? "Open summary" : "Resume prep",
      href,
    },
    secondaryActions: [{ label: "Open patient", href: `/patients/${session.patientId}` }],
    createdAt: session.createdAt.toISOString(),
    dueAt: null,
    source: "session",
  };
}

function comparePriority(a: ShiftPriorityItem, b: ShiftPriorityItem) {
  if (a.score !== b.score) return b.score - a.score;
  if (a.dueAt && b.dueAt && a.dueAt !== b.dueAt) return a.dueAt.localeCompare(b.dueAt);
  if (a.dueAt && !b.dueAt) return -1;
  if (!a.dueAt && b.dueAt) return 1;
  if (a.createdAt !== b.createdAt) return a.createdAt.localeCompare(b.createdAt);
  return `${a.patient.room ?? ""}${a.patient.name}${a.id}`.localeCompare(
    `${b.patient.room ?? ""}${b.patient.name}${b.id}`,
  );
}

function cleanName(value: string) {
  return value.replace(/^enc:/, "").replaceAll("_", " ");
}
