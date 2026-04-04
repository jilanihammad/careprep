/**
 * Generic readiness rule — fallback for any complaint category.
 * Requires: patient identified, complaint described, basic vitals.
 */

import type { ReadinessRule, RequiredField } from "../types/readiness.types.js";

export class GenericRule implements ReadinessRule {
  readonly code = "GENERIC";
  readonly label = "Generic Readiness";

  requiredFields(): RequiredField[] {
    return [
      { questionId: "patient_id", label: "Patient identified", section: "Demographics" },
      { questionId: "chief_complaint", label: "Chief complaint described", section: "Assessment" },
      { questionId: "vitals_bp", label: "Blood pressure", section: "Vitals" },
      { questionId: "vitals_hr", label: "Heart rate", section: "Vitals" },
      { questionId: "vitals_temp", label: "Temperature", section: "Vitals" },
    ];
  }
}
