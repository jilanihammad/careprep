/**
 * SBAR handoff validator.
 * Enforces: <=800 chars total, all 4 required sections present.
 */

import { SBAR_SECTIONS, SBAR_MAX_CHARS } from "../types/summary.types.js";
import type { SbarHandoff, SbarSection } from "../types/summary.types.js";

export interface SbarValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateSbar(handoff: SbarHandoff): SbarValidationResult {
  const errors: string[] = [];

  // Check all 4 required sections present and non-empty
  for (const section of SBAR_SECTIONS) {
    const value = handoff[section as SbarSection];
    if (!value || value.trim().length === 0) {
      errors.push(`Missing required SBAR section: ${section}`);
    }
  }

  // Check total character count
  const totalChars =
    (handoff.situation?.length ?? 0) +
    (handoff.background?.length ?? 0) +
    (handoff.assessment?.length ?? 0) +
    (handoff.recommendation?.length ?? 0);

  if (totalChars > SBAR_MAX_CHARS) {
    errors.push(`SBAR total length ${totalChars} exceeds max ${SBAR_MAX_CHARS} characters`);
  }

  return { valid: errors.length === 0, errors };
}
