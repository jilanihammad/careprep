/**
 * Core LLM types for call results and domain outputs.
 */

export interface LLMCallResult<T> {
  data: T;
  provider: string;
  model: string;
  latencyMs: number;
  tokensUsed: number;
  fallbackUsed: boolean;
  cacheHit: boolean;
  disclaimer: string;
}

export interface ClassificationResult {
  complaintCategory: ComplaintCategory;
  confidence: number;
  reasoning: string;
}

export interface ChecklistQuestion {
  text: string;
  type: "FREE_TEXT" | "YES_NO" | "SCALE" | "TIMESTAMP" | "SELECT";
  required: boolean;
  options?: string[];
}

export interface ChecklistSection {
  title: string;
  questions: ChecklistQuestion[];
}

export interface ChecklistResult {
  complaintCategory: ComplaintCategory;
  sections: ChecklistSection[];
}

export interface SummaryResult {
  summary: string;
  keyFindings: string[];
  urgencyLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
}

export interface HandoffResult {
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
}

export const COMPLAINT_CATEGORIES = [
  "SHORTNESS_OF_BREATH",
  "CHEST_PAIN",
  "FEVER",
  "FALL",
  "MENTAL_STATUS_CHANGE",
  "PAIN",
  "MEDICATION_ISSUE",
  "WOUND_CONCERN",
  "ABNORMAL_VITALS",
  "BEHAVIORAL_CONCERN",
  "NAUSEA_VOMITING",
  "URINARY_CONCERN",
  "SKIN_INTEGRITY",
  "GI_CONCERN",
  "REFUSAL_OF_CARE",
  "OTHER",
] as const;

export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const DISCLAIMER =
  "This checklist is AI-generated and should be reviewed by clinical staff.";
