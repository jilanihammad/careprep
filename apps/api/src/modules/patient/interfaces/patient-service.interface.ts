import type {
  PatientOutput,
  PatientContext,
  SearchResult,
  BulkCreateResult,
} from "../types/patient.types.js";

export interface CreatePatientInput {
  facilityId: string;
  mrn: string;
  name: string;
  dob: string;
  roomNumber?: string;
}

export interface UpdatePatientInput {
  name?: string;
  roomNumber?: string;
  status?: string;
}

export interface ListPatientsInput {
  facilityId: string;
  cursor?: string;
  limit?: number;
  /** When true, include DISCHARGED patients in results. */
  includeAll?: boolean;
}

export interface SearchPatientsInput {
  facilityId: string;
  query: string;
  cursor?: string;
  limit?: number;
  /** When true, include DISCHARGED patients in results. */
  includeAll?: boolean;
}

export interface BulkCreateInput {
  facilityId: string;
  patients: Array<{
    mrn: string;
    name: string;
    dob: string;
    roomNumber?: string;
  }>;
}

export interface GetContextInput {
  complaintCategory?: string;
}

export interface IPatientService {
  getById(id: string, facilityId: string): Promise<PatientOutput>;
  list(input: ListPatientsInput): Promise<SearchResult<PatientOutput>>;
  search(input: SearchPatientsInput): Promise<SearchResult<PatientOutput>>;
  create(input: CreatePatientInput): Promise<PatientOutput>;
  bulkCreate(input: BulkCreateInput): Promise<BulkCreateResult>;
  update(id: string, facilityId: string, input: UpdatePatientInput): Promise<PatientOutput>;
  softDelete(id: string, facilityId: string): Promise<void>;
  getContext(id: string, facilityId: string, options?: GetContextInput): Promise<PatientContext>;
}
