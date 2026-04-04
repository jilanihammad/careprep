/**
 * Safety filter types for LLM output validation.
 */

export interface SafetyFilterResult {
  passed: boolean;
  violations: SafetyViolation[];
}

export interface SafetyViolation {
  tier: "schema" | "regex" | "llm";
  message: string;
  match?: BannedPhraseMatch;
}

export interface BannedPhraseMatch {
  phrase: string;
  context: string;
  position: number;
}
