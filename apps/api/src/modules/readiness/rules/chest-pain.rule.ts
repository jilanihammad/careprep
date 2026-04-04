/**
 * Chest pain readiness rule.
 * Requires: vitals, medications, allergies, pain assessment.
 */

import type { ReadinessRule, RequiredField } from "../types/readiness.types.js";

export class ChestPainRule implements ReadinessRule {
  readonly code = "CHEST_PAIN";
  readonly label = "Chest Pain Readiness";

  requiredFields(): RequiredField[] {
    return [
      { questionId: "patient_id", label: "Patient identified", section: "Demographics" },
      { questionId: "chief_complaint", label: "Chief complaint described", section: "Assessment" },
      { questionId: "vitals_bp", label: "Blood pressure", section: "Vitals" },
      { questionId: "vitals_hr", label: "Heart rate", section: "Vitals" },
      { questionId: "vitals_temp", label: "Temperature", section: "Vitals" },
      { questionId: "vitals_spo2", label: "SpO2", section: "Vitals" },
      { questionId: "medications_current", label: "Current medications", section: "Medications" },
      { questionId: "allergies_list", label: "Allergies", section: "Allergies" },
      { questionId: "pain_location", label: "Pain location", section: "Pain Assessment" },
      { questionId: "pain_severity", label: "Pain severity (0-10)", section: "Pain Assessment" },
      { questionId: "pain_onset", label: "Pain onset time", section: "Pain Assessment" },
      { questionId: "pain_character", label: "Pain character", section: "Pain Assessment" },
    ];
  }
}
