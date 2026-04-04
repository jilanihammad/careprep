import type { AnalyticsQuery, AnalyticsResult, TelemetryEvent } from "../types/analytics.types.js";

export interface IAnalyticsService {
  /**
   * Run the full analytics query for a facility.
   */
  query(params: AnalyticsQuery): Promise<AnalyticsResult>;

  /**
   * Export analytics as CSV rows (array of string lines).
   */
  exportCsv(params: AnalyticsQuery): Promise<string>;

  /**
   * Enqueue a telemetry event (non-blocking).
   */
  recordTelemetryEvent(event: TelemetryEvent): void;
}
