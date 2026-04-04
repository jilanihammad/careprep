import type { AnalyticsQuery, ComplaintCount } from "../types/analytics.types.js";
import type { TelemetryEvent } from "../types/analytics.types.js";

export interface SessionAggRow {
  period: string;
  total: number;
  completed: number;
  totalDurationSeconds: number;
}

export interface IAnalyticsRepository {
  /**
   * Aggregate sessions by period (daily rollup).
   */
  aggregateSessions(query: AnalyticsQuery): Promise<SessionAggRow[]>;

  /**
   * Top N complaint categories for the facility in the given window.
   */
  topComplaints(query: AnalyticsQuery, limit: number): Promise<ComplaintCount[]>;

  /**
   * Repeat-session rate: fraction of patients with >1 session in the window.
   */
  repeatSessionRate(query: AnalyticsQuery): Promise<number>;

  /**
   * Bulk-insert telemetry events.
   */
  insertTelemetryBatch(events: TelemetryEvent[]): Promise<void>;
}
