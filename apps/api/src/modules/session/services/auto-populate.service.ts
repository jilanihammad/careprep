import type { ChecklistQuestion } from "../types/session.types.js";

/**
 * Auto-populate service — maps EHR data fields to checklist questions.
 *
 * Applies a staleness cutoff: auto-populated values older than the threshold
 * are discarded and the nurse must re-enter them.
 */

const STALENESS_CUTOFF_MS = 4 * 60 * 60 * 1000; // 4 hours

/** EHR data fields that can be auto-populated. */
interface EhrData {
  vitals?: {
    bloodPressure?: string;
    heartRate?: number;
    temperature?: number;
    spO2?: number;
    respiratoryRate?: number;
    lastRecorded?: string;
  };
  allergies?: string[];
  medications?: string[];
  lastAssessment?: {
    painLevel?: number;
    lastRecorded?: string;
  };
}

/** Field mapping from EHR data to question text patterns. */
const FIELD_MAPPINGS: Array<{
  questionPattern: string;
  extract: (ehr: EhrData) => { value: unknown; recordedAt: string | undefined } | null;
}> = [
  {
    questionPattern: "blood pressure",
    extract: (ehr) =>
      ehr.vitals?.bloodPressure
        ? { value: ehr.vitals.bloodPressure, recordedAt: ehr.vitals.lastRecorded }
        : null,
  },
  {
    questionPattern: "heart rate",
    extract: (ehr) =>
      ehr.vitals?.heartRate
        ? { value: ehr.vitals.heartRate, recordedAt: ehr.vitals.lastRecorded }
        : null,
  },
  {
    questionPattern: "temperature",
    extract: (ehr) =>
      ehr.vitals?.temperature
        ? { value: ehr.vitals.temperature, recordedAt: ehr.vitals.lastRecorded }
        : null,
  },
  {
    questionPattern: "oxygen saturation",
    extract: (ehr) =>
      ehr.vitals?.spO2 ? { value: ehr.vitals.spO2, recordedAt: ehr.vitals.lastRecorded } : null,
  },
  {
    questionPattern: "pain level",
    extract: (ehr) =>
      ehr.lastAssessment?.painLevel !== undefined
        ? { value: ehr.lastAssessment.painLevel, recordedAt: ehr.lastAssessment.lastRecorded }
        : null,
  },
];

export class AutoPopulateService {
  private readonly stalenessCutoffMs: number;

  constructor(stalenessCutoffMs?: number) {
    this.stalenessCutoffMs = stalenessCutoffMs ?? STALENESS_CUTOFF_MS;
  }

  /**
   * Attempts to auto-populate checklist questions from EHR data.
   * Returns questions with autoPopulatedValue set where possible.
   */
  populate(questions: ChecklistQuestion[], ehrData: EhrData | null): ChecklistQuestion[] {
    if (!ehrData) return questions;

    const now = Date.now();

    return questions.map((q) => {
      const mapping = FIELD_MAPPINGS.find((m) => q.text.toLowerCase().includes(m.questionPattern));

      if (!mapping) return q;

      const extracted = mapping.extract(ehrData);
      if (!extracted) return q;

      // Check staleness
      if (extracted.recordedAt) {
        const recordedTime = new Date(extracted.recordedAt).getTime();
        if (now - recordedTime > this.stalenessCutoffMs) return q;
      }

      return {
        ...q,
        source: "auto_populated" as const,
        autoPopulatedValue: extracted.value,
        autoPopulatedAt: extracted.recordedAt ?? new Date().toISOString(),
      };
    });
  }
}
