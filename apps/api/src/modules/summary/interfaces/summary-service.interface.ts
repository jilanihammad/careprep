/**
 * Summary service interface — orchestrates summary generation lifecycle.
 */

import type { SummaryOutput, GenerateSummaryInput } from "../types/summary.types.js";

export interface ISummaryService {
  generate(input: GenerateSummaryInput): Promise<SummaryOutput>;
  getBySessionId(sessionId: string, facilityId?: string): Promise<SummaryOutput>;
  updateRecommendation(sessionId: string, recommendation: string, facilityId?: string): Promise<SummaryOutput>;
  updateProviderResponse(
    sessionId: string,
    facilityId: string,
    userId: string,
    providerResponse: string,
  ): Promise<SummaryOutput>;
  getHandoff(sessionId: string, facilityId?: string): Promise<SummaryOutput>;
}
