import type { Session } from "@careprep/db";

export interface CreateSessionData {
  userId: string;
  patientId: string;
  facilityId: string;
  complaintCategoryId: string;
  chiefComplaintText: string;
  mode: string;
  priority: string;
  idempotencyKey: string;
}

export interface UpdateSessionData {
  status?: string;
  chiefComplaintText?: string;
  complaintCategoryId?: string;
  checklistJson?: unknown;
  responsesJson?: unknown;
  readinessJson?: unknown;
  synthesisJson?: unknown;
  clinicianRecommendation?: string | null;
  summaryText?: string | null;
  handoffText?: string | null;
  completedAt?: Date;
  durationSeconds?: number;
  promptVersion?: string;
  providerMetadata?: unknown;
}

export interface ISessionRepository {
  findById(id: string, facilityId: string): Promise<Session | null>;

  findByIdempotencyKey(key: string, facilityId: string): Promise<Session | null>;

  create(data: CreateSessionData): Promise<Session>;

  update(
    id: string,
    facilityId: string,
    data: UpdateSessionData,
    expectedVersion: number,
  ): Promise<Session>;

  findByPatient(patientId: string, facilityId: string): Promise<Session[]>;

  /** Find all sessions for a facility, optionally filtered by status(es). */
  findByFacility(facilityId: string, statuses?: string[]): Promise<Session[]>;

  /** Find sessions by patient and facility, filtered by status(es). */
  findByPatientWithStatus(
    patientId: string,
    facilityId: string,
    statuses: string[],
  ): Promise<Session[]>;

  /** Find the most recent active session ID for each patient in a facility. */
  findActiveSessionIds(
    facilityId: string,
    patientIds: string[],
  ): Promise<Map<string, string>>;

  /** Resolve complaint category code from its ID. Returns null if not found. */
  findCategoryCode(categoryId: string): Promise<string | null>;
}
