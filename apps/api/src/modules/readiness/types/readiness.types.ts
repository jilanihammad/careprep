/**
 * Readiness / guardrail engine types — deterministic launch authority for
 * checklist progression and summary-generation eligibility.
 */

import type {
  GuardrailState,
  GuardrailFinding,
  GuardrailOverrideInfo,
} from "@careprep/shared";
import type { ChecklistQuestion } from "../../session/types/session.types.js";

export type ReadinessResult = GuardrailState & {
  sessionId: string;
};

export type OverrideInfo = GuardrailOverrideInfo;
export type MissingField = GuardrailFinding;

export interface GuardrailQuestionMatcher {
  code: string;
  label: string;
  section: string;
  textPatterns: string[];
  message: string;
}

export interface ReadinessRule {
  readonly code: string;
  readonly label: string;
  warningMatchers(): GuardrailQuestionMatcher[];
  findWarningQuestions(questions: ChecklistQuestion[]): ChecklistQuestion[];
}

export interface SessionResponses {
  answers: Record<string, { value: unknown; answeredAt: string; skipped?: boolean }>;
}

export interface OverrideInput {
  userId: string;
  actorLabel: string;
  reason: string;
}
