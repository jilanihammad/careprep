import type { PatientStatus } from "@careprep/db";

/** Decrypted patient output returned by queries. */
export interface PatientOutput {
  id: string;
  facilityId: string;
  mrn: string;
  name: string;
  dob: string;
  allergies: string | null;
  codeStatus: string | null;
  roomNumber: string | null;
  status: PatientStatus;
  createdAt: Date;
  updatedAt: Date;
}

/** Assembled patient context for the pre-call screen. */
export interface PatientContext {
  demographics: PatientOutput;
  medications: EhrPlaceholder;
  vitals: EhrPlaceholder;
  labs: EhrPlaceholder;
  allergies: EhrPlaceholder;
  status: "complete" | "partial";
}

/** Placeholder for future EHR integration data sections. */
export interface EhrPlaceholder {
  source: "ehr";
  status: "not_connected";
  items: never[];
  lastRefreshed: null;
}

/** Cursor-paginated result set. */
export interface SearchResult<T> {
  items: T[];
  nextCursor: string | null;
  total: number;
}

/** Result of a bulk patient create operation. */
export interface BulkCreateResult {
  created: PatientOutput[];
  errors: Array<{ index: number; message: string }>;
}
