import type {
  EHRPatient,
  Medication,
  Allergy,
  Vital,
  Lab,
  Condition,
  CarePlanEntry,
  DiagnosticReport,
  FunctionalStatus,
  EHRQuery,
} from "../types/ehr.types.js";

/**
 * Adapter contract for any EHR system (Epic, Cerner, mock, etc.).
 * Each method fetches a single resource type independently.
 */
export interface IEHRAdapter {
  getPatient(query: EHRQuery): Promise<EHRPatient>;
  getMedications(query: EHRQuery): Promise<Medication[]>;
  getAllergies(query: EHRQuery): Promise<Allergy[]>;
  getVitals(query: EHRQuery): Promise<Vital[]>;
  getLabs(query: EHRQuery): Promise<Lab[]>;
  getConditions(query: EHRQuery): Promise<Condition[]>;
  getCarePlan(query: EHRQuery): Promise<CarePlanEntry[]>;
  getDiagnosticReports(query: EHRQuery): Promise<DiagnosticReport[]>;
  getFunctionalStatus(query: EHRQuery): Promise<FunctionalStatus[]>;
  healthCheck(): Promise<boolean>;
}
