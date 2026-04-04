import type { SessionStatus } from "@careprep/db";

/**
 * Valid session state transitions:
 *   IN_PROGRESS → READY
 *   IN_PROGRESS → ABANDONED
 *   READY → COMPLETED
 *
 * No other transitions are allowed.
 */
const VALID_TRANSITIONS: Record<string, string[]> = {
  IN_PROGRESS: ["READY", "ABANDONED"],
  READY: ["COMPLETED"],
  COMPLETED: [],
  ABANDONED: [],
};

export function isValidTransition(from: SessionStatus, to: string): boolean {
  const allowed = VALID_TRANSITIONS[from];
  if (!allowed) return false;
  return allowed.includes(to);
}

export function getValidTransitions(from: SessionStatus): string[] {
  return VALID_TRANSITIONS[from] ?? [];
}
