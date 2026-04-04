/**
 * Internal EHR-agnostic types.
 * These decouple CarePrep from any specific FHIR version or vendor schema.
 */

export interface EHRPatient {
  id: string;
  mrn: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  facilityId: string;
}

export interface Medication {
  id: string;
  name: string;
  dosage: string;
  frequency: string;
  route: string;
  status: "active" | "completed" | "stopped" | "on-hold";
  prescribedDate: string;
}

export interface Allergy {
  id: string;
  substance: string;
  reaction: string;
  severity: "low" | "high" | "unable-to-assess";
  status: "active" | "inactive" | "resolved";
}

export interface Vital {
  id: string;
  type: string;
  value: number;
  unit: string;
  recordedAt: string;
}

export interface Lab {
  id: string;
  testName: string;
  value: number | string;
  unit: string;
  referenceRange: string;
  status: "final" | "preliminary" | "corrected";
  collectedAt: string;
}

export interface Condition {
  id: string;
  code: string;
  display: string;
  clinicalStatus: "active" | "recurrence" | "relapse" | "inactive" | "remission" | "resolved";
  onsetDate: string;
}

export interface CarePlanEntry {
  id: string;
  title: string;
  status: "active" | "completed" | "revoked" | "draft";
  description: string;
  startDate: string;
}

export interface DiagnosticReport {
  id: string;
  code: string;
  display: string;
  status: "final" | "preliminary" | "corrected";
  issuedAt: string;
  conclusion: string;
}

export interface FunctionalStatus {
  id: string;
  category: string;
  score: number;
  description: string;
  assessedAt: string;
}

/** Union of all EHR resource types for cache key discrimination. */
export type EHRResourceType =
  | "patient"
  | "medications"
  | "allergies"
  | "vitals"
  | "labs"
  | "conditions"
  | "carePlan"
  | "diagnosticReports"
  | "functionalStatus";

/** Query context passed to every adapter call. */
export interface EHRQuery {
  facilityId: string;
  patientId: string;
}
