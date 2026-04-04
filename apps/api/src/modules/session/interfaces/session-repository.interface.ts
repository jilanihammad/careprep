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
  complaintCategoryId?: string;
  checklistJson?: unknown;
  responsesJson?: unknown;
  readinessJson?: unknown;
  summaryText?: string;
  handoffText?: string;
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

  /** Resolve complaint category code from its ID. Returns null if not found. */
  findCategoryCode(categoryId: string): Promise<string | null>;
}
