import type {
  AnalyticsQuery,
  AnalyticsResult,
  TelemetryEvent,
  UnresolvedRiskQuery,
} from "../types/analytics.types.js";
import type { UnresolvedRiskResult } from "@careprep/shared";

export interface IAnalyticsService {
  /**
   * Run the full analytics query for a facility.
   */
  query(params: AnalyticsQuery): Promise<AnalyticsResult>;

  /**
   * Export analytics as CSV rows (array of string lines).
   */
  exportCsv(params: AnalyticsQuery): Promise<string>;

  unresolvedRisk?(params: UnresolvedRiskQuery): Promise<UnresolvedRiskResult>;

  /**
   * Enqueue a telemetry event (non-blocking).
   */
  recordTelemetryEvent(event: TelemetryEvent): void;
}
