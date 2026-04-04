/**
 * Summary service interface — orchestrates summary generation lifecycle.
 */

import type { SummaryOutput, GenerateSummaryInput } from "../types/summary.types.js";

export interface ISummaryService {
  generate(input: GenerateSummaryInput): Promise<SummaryOutput>;
  getBySessionId(sessionId: string): Promise<SummaryOutput>;
  /** AC11 — Retrieve summary by version: "latest", "all", or a specific number. */
  getByVersion(sessionId: string, version: "latest" | "all" | number): Promise<SummaryOutput>;
  getHandoff(sessionId: string): Promise<SummaryOutput>;
}
