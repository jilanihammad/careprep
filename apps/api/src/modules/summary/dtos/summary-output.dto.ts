/**
 * Summary output DTO — shape returned to the client.
 */

import type { SummaryOutput } from "../types/summary.types.js";

export function toSummaryOutput(
  sessionId: string,
  summaryText: string | null,
  handoffText: string | null,
  version: number,
  generatedAt: string | null,
  status: string,
): SummaryOutput {
  return {
    sessionId,
    status: status as SummaryOutput["status"],
    summaryText,
    handoffText,
    version,
    generatedAt,
  };
}
