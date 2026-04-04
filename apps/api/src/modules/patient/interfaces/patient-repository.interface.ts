import type { Patient } from "@careprep/db";

export interface FindManyOptions {
  facilityId: string;
  cursor?: string;
  limit: number;
  includeDeleted?: boolean;
  /** When true, include DISCHARGED patients. Default is to exclude them. */
  includeAll?: boolean;
}

export interface SearchOptions {
  facilityId: string;
  query: string;
  cursor?: string;
  limit: number;
  /** When true, include DISCHARGED patients. Default is to exclude them. */
  includeAll?: boolean;
}

export interface IPatientRepository {
  findById(id: string, facilityId: string): Promise<Patient | null>;
  findMany(options: FindManyOptions): Promise<{ items: Patient[]; total: number }>;
  search(options: SearchOptions): Promise<{ items: Patient[]; total: number }>;
  create(data: {
    facilityId: string;
    mrn: string;
    nameEncrypted: string;
    dobEncrypted: string;
    roomNumber?: string;
  }): Promise<Patient>;
  update(
    id: string,
    facilityId: string,
    data: { nameEncrypted?: string; roomNumber?: string; status?: string },
  ): Promise<Patient>;
  softDelete(id: string, facilityId: string): Promise<Patient>;
}
