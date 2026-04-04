/**
 * SBAR template service — generates deterministic template-only handoff.
 * Used as fallback when LLM is unavailable (within 500ms).
 */

import type { SbarHandoff } from "../types/summary.types.js";

interface ResponseAnswers {
  answers: Record<string, { value: unknown; answeredAt: string; skipped?: boolean }>;
}

/**
 * Build a template-based SBAR from structured responses (no LLM).
 * Guaranteed to complete synchronously.
 */
export function buildSbarFromTemplate(
  chiefComplaint: string,
  responses: ResponseAnswers,
  nurseName: string,
  callbackNumber: string,
  nurseRecommendation?: string,
): SbarHandoff {
  const answered = Object.entries(responses.answers)
    .filter(([, a]) => a.value != null && !a.skipped)
    .map(([key, a]) => `${formatKey(key)}: ${String(a.value)}`);

  const situation = truncate(
    `Nurse ${nurseName} calling re: ${chiefComplaint}. Callback: ${callbackNumber}.`,
    180,
  );

  const background = truncate(
    answered.length > 0
      ? `Assessment findings: ${answered.slice(0, 5).join("; ")}.`
      : "No completed assessment responses available.",
    250,
  );

  const assessment = truncate(
    `Pre-call assessment for ${chiefComplaint}. ${answered.length} responses collected.`,
    180,
  );

  const recommendation = truncate(
    nurseRecommendation ?? "Awaiting provider review and callback.",
    180,
  );

  return { situation, background, assessment, recommendation };
}

function formatKey(key: string): string {
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function truncate(text: string, max: number): string {
  return text.length > max ? text.slice(0, max - 3) + "..." : text;
}
