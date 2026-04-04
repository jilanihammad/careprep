import type { IEHRAdapter } from "../interfaces/ehr-adapter.interface.js";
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
 * Placeholder Epic FHIR adapter.
 * Will be implemented when Epic sandbox credentials are available.
 */
export class EpicEHRAdapter implements IEHRAdapter {
  private fail(): never {
    throw new Error("Epic adapter not configured — set EPIC_BASE_URL and EPIC_CLIENT_ID");
  }

  async getPatient(_query: EHRQuery): Promise<EHRPatient> {
    this.fail();
  }

  async getMedications(_query: EHRQuery): Promise<Medication[]> {
    this.fail();
  }

  async getAllergies(_query: EHRQuery): Promise<Allergy[]> {
    this.fail();
  }

  async getVitals(_query: EHRQuery): Promise<Vital[]> {
    this.fail();
  }

  async getLabs(_query: EHRQuery): Promise<Lab[]> {
    this.fail();
  }

  async getConditions(_query: EHRQuery): Promise<Condition[]> {
    this.fail();
  }

  async getCarePlan(_query: EHRQuery): Promise<CarePlanEntry[]> {
    this.fail();
  }

  async getDiagnosticReports(_query: EHRQuery): Promise<DiagnosticReport[]> {
    this.fail();
  }

  async getFunctionalStatus(_query: EHRQuery): Promise<FunctionalStatus[]> {
    this.fail();
  }

  async healthCheck(): Promise<boolean> {
    this.fail();
  }
}
