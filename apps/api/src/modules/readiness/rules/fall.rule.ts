/**
 * Fall readiness rule.
 * Requires: vitals, neuro check, injury assessment.
 */

import type { ReadinessRule, RequiredField } from "../types/readiness.types.js";

export class FallRule implements ReadinessRule {
  readonly code = "FALL";
  readonly label = "Fall Readiness";

  requiredFields(): RequiredField[] {
    return [
      { questionId: "patient_id", label: "Patient identified", section: "Demographics" },
      { questionId: "chief_complaint", label: "Chief complaint described", section: "Assessment" },
      { questionId: "vitals_bp", label: "Blood pressure", section: "Vitals" },
      { questionId: "vitals_hr", label: "Heart rate", section: "Vitals" },
      { questionId: "vitals_temp", label: "Temperature", section: "Vitals" },
      { questionId: "neuro_orientation", label: "Orientation status", section: "Neuro Check" },
      { questionId: "neuro_pupils", label: "Pupil response", section: "Neuro Check" },
      { questionId: "neuro_gcs", label: "GCS score", section: "Neuro Check" },
      { questionId: "injury_location", label: "Injury location", section: "Injury Assessment" },
      { questionId: "injury_type", label: "Injury type", section: "Injury Assessment" },
      { questionId: "fall_witnessed", label: "Fall witnessed", section: "Injury Assessment" },
    ];
  }
}
