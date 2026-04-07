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
  activeSessionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Assembled patient context for the pre-call screen. */
export interface PatientContext {
  demographics: PatientOutput;
  medications: EhrSection;
  vitals: EhrSection;
  labs: EhrSection;
  allergies: EhrSection;
  status: "complete" | "partial";
}

/** EHR data section — either connected with real data or a placeholder. */
export interface EhrSection {
  source: "ehr";
  status: "connected" | "not_connected";
  items: unknown[];
  lastRefreshed: string | null;
}

/** Placeholder for when EHR integration is not wired. */
export interface EhrPlaceholder extends EhrSection {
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
