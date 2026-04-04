/**
 * Readiness engine types — deterministic evaluation of session completeness.
 */

export type ReadinessStatus = "NOT_READY" | "READY" | "OVERRIDE";

export interface MissingField {
  questionId: string;
  label: string;
  section: string;
  /** Machine-readable code identifying why the field is missing. */
  code: string;
}

export interface ReadinessResult {
  sessionId: string;
  status: ReadinessStatus;
  score: number;
  maxScore: number;
  missingFields: MissingField[];
  evaluatedAt: string;
  overrideInfo?: OverrideInfo;
}

export interface OverrideInfo {
  userId: string;
  userName: string;
  reason: string;
  timestamp: string;
}

export interface ReadinessRule {
  readonly code: string;
  readonly label: string;
  requiredFields(): RequiredField[];
}

export interface RequiredField {
  questionId: string;
  label: string;
  section: string;
}

export interface SessionResponses {
  answers: Record<string, { value: unknown; answeredAt: string; skipped?: boolean }>;
}

export interface OverrideInput {
  userId: string;
  userName: string;
  reason: string;
}
