/**
 * Core analytics and telemetry types.
 */

export type MetricType =
  | "call_volume"
  | "completion_rate"
  | "avg_prep_time"
  | "top_complaints"
  | "repeat_session_rate";

export type Granularity = "hour" | "day" | "week" | "month";

export type Shift = "day" | "night" | "all";

export interface ShiftBoundary {
  dayStart: string; // "07:00"
  nightStart: string; // "19:00"
}

export interface AnalyticsQuery {
  facilityId: string;
  from: Date;
  to: Date;
  granularity: Granularity;
  shift: Shift;
  complaintCategoryId?: string;
  nurseId?: string;
}

export interface UnresolvedRiskQuery {
  facilityId: string;
  from: Date;
  to: Date;
  limit: number;
}

export interface MetricBucket {
  period: string; // ISO date or hour label
  value: number;
}

export interface ComplaintCount {
  categoryId: string;
  label: string;
  count: number;
}

export interface AnalyticsResult {
  facilityId: string;
  from: string;
  to: string;
  granularity: Granularity;
  shift: Shift;
  callVolume: MetricBucket[];
  completionRate: MetricBucket[];
  avgPrepTimeSeconds: MetricBucket[];
  topComplaints: ComplaintCount[];
  repeatSessionRate: number;
}

export interface TelemetryEvent {
  id?: string;
  facilityId: string;
  userId: string;
  eventType: string;
  payload: Record<string, unknown>;
  occurredAt: Date;
}
