/**
 * Summary service interface — orchestrates summary generation lifecycle.
 */

import type { SummaryOutput, GenerateSummaryInput } from "../types/summary.types.js";

export interface ISummaryService {
  generate(input: GenerateSummaryInput): Promise<SummaryOutput>;
  getBySessionId(sessionId: string): Promise<SummaryOutput>;
  updateRecommendation(sessionId: string, recommendation: string): Promise<SummaryOutput>;
  getHandoff(sessionId: string): Promise<SummaryOutput>;
}
