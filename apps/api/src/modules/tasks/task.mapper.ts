import type { FollowUpTask } from "@careprep/shared";

interface TaskRecord {
  id: string;
  facilityId: string;
  patientId: string;
  sessionId: string | null;
  title: string;
  description: string | null;
  dueAt: Date | null;
  priority: "ROUTINE" | "URGENT";
  status: "OPEN" | "COMPLETED" | "CANCELED";
  source:
    | "MANUAL"
    | "MISSING_DATA_SUGGESTION"
    | "PROVIDER_RESPONSE_SUGGESTION"
    | "RECOMMENDATION_SUGGESTION"
    | "AI_SUGGESTION";
  sourceDetail: string | null;
  createdByUserId: string;
  completedByUserId: string | null;
  canceledByUserId: string | null;
  completedAt: Date | null;
  canceledAt: Date | null;
  cancelReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  patient?: {
    nameEncrypted: string;
    roomNumber: string | null;
  };
}

export function toFollowUpTask(record: TaskRecord): FollowUpTask {
  return {
    id: record.id,
    facilityId: record.facilityId,
    patientId: record.patientId,
    patientName: record.patient?.nameEncrypted?.replace(/^enc:/, "") ?? null,
    patientRoom: record.patient?.roomNumber ?? null,
    sessionId: record.sessionId,
    title: record.title,
    description: record.description,
    dueAt: record.dueAt?.toISOString() ?? null,
    priority: record.priority,
    status: record.status,
    source: record.source,
    sourceDetail: record.sourceDetail,
    createdByUserId: record.createdByUserId,
    completedByUserId: record.completedByUserId,
    canceledByUserId: record.canceledByUserId,
    completedAt: record.completedAt?.toISOString() ?? null,
    canceledAt: record.canceledAt?.toISOString() ?? null,
    cancelReason: record.cancelReason,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
