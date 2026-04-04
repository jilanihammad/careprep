/**
 * Shortness of breath readiness rule.
 * Requires: vitals (SpO2), breath sounds, onset.
 */

import type { ReadinessRule, RequiredField } from "../types/readiness.types.js";

export class ShortnessOfBreathRule implements ReadinessRule {
  readonly code = "SHORTNESS_OF_BREATH";
  readonly label = "Shortness of Breath Readiness";

  requiredFields(): RequiredField[] {
    return [
      { questionId: "patient_id", label: "Patient identified", section: "Demographics" },
      { questionId: "chief_complaint", label: "Chief complaint described", section: "Assessment" },
      { questionId: "vitals_bp", label: "Blood pressure", section: "Vitals" },
      { questionId: "vitals_hr", label: "Heart rate", section: "Vitals" },
      { questionId: "vitals_temp", label: "Temperature", section: "Vitals" },
      { questionId: "vitals_spo2", label: "SpO2", section: "Vitals" },
      { questionId: "vitals_rr", label: "Respiratory rate", section: "Vitals" },
      { questionId: "breath_sounds", label: "Breath sounds", section: "Respiratory" },
      { questionId: "sob_onset", label: "Onset of shortness of breath", section: "Respiratory" },
      { questionId: "sob_severity", label: "Severity at rest vs exertion", section: "Respiratory" },
      { questionId: "oxygen_use", label: "Supplemental oxygen use", section: "Respiratory" },
    ];
  }
}
