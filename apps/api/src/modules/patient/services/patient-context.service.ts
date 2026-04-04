import type { IPatientService } from "../interfaces/patient-service.interface.js";
import type { GetContextInput } from "../interfaces/patient-service.interface.js";
import type { PatientContext } from "../types/patient.types.js";

/**
 * Assembles complaint-relevant patient context for the pre-call screen.
 *
 * Currently delegates to PatientService.getContext() which returns
 * demographics + EHR placeholder sections. When EHR integrations are
 * wired (FHIR adapter bead), this service will merge real data from
 * medication, vitals, labs, and allergy sources with freshness metadata.
 *
 * Supports optional complaintCategory to filter returned EHR sections
 * by relevance. Demographics and allergies are always included.
 */
export class PatientContextService {
  constructor(private readonly patientService: IPatientService) {}

  async assemble(
    patientId: string,
    facilityId: string,
    options?: GetContextInput,
  ): Promise<PatientContext> {
    return this.patientService.getContext(patientId, facilityId, options);
  }
}
