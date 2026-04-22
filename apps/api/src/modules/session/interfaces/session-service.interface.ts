import type { SessionOutput } from "../types/session.types.js";

export interface CreateSessionInput {
  userId: string;
  patientId: string;
  facilityId: string;
  chiefComplaintText: string;
  mode: string;
  priority?: string;
  idempotencyKey: string;
  complaintCategoryId?: string;
}

export interface SelectComplaintInput {
  complaintCategoryId: string;
  chiefComplaintText?: string;
}

export interface UpdateResponseInput {
  questionId?: string;
  value?: unknown;
  skipped?: boolean;
  responses?: Record<string, { value: unknown; answeredAt: string; skipped?: boolean }>;
}

export interface ListByPatientOptions {
  statuses?: string[];
}

export interface ISessionService {
  create(input: CreateSessionInput): Promise<SessionOutput>;
  getById(id: string, facilityId: string): Promise<SessionOutput>;
  listByPatient(
    patientId: string,
    facilityId: string,
    options?: ListByPatientOptions,
  ): Promise<SessionOutput[]>;
  listByFacility(
    facilityId: string,
    options?: ListByPatientOptions,
  ): Promise<SessionOutput[]>;
  selectComplaint(
    id: string,
    facilityId: string,
    input: SelectComplaintInput,
  ): Promise<SessionOutput>;
  generateChecklist(id: string, facilityId: string, idempotencyKey: string): Promise<SessionOutput>;
  updateResponse(
    id: string,
    facilityId: string,
    input: UpdateResponseInput,
  ): Promise<SessionOutput>;
  updateStatus(id: string, facilityId: string, status: string): Promise<SessionOutput>;
}
