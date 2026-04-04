/**
 * Summary repository interface — persistence contract for summary data.
 */

import type { SummaryStatus } from "../types/summary.types.js";

export interface SessionSummaryData {
  summaryText: string | null;
  handoffText: string | null;
  responsesJson: unknown;
  status: string;
}

export interface ISummaryRepository {
  getSession(sessionId: string): Promise<SessionSummaryData | null>;
  saveSummary(
    sessionId: string,
    summaryText: string,
    handoffText: string,
    version: number,
    providerMetadata?: unknown,
  ): Promise<void>;
  updateStatus(sessionId: string, status: SummaryStatus): Promise<void>;
}
