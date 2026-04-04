/** Roles available in the system */
export type UserRole = "NURSE" | "CHARGE_NURSE" | "FACILITY_ADMIN" | "SUPER_ADMIN";

/** A user record enriched with role info */
export interface UserWithRole {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  facilityId: string;
  lastLoginAt: string | null;
  createdAt: string;
}

/** Single data point for time-series analytics */
export interface TimeSeriesPoint {
  date: string;
  value: number;
}

/** A complaint entry ranked by frequency */
export interface ComplaintEntry {
  label: string;
  count: number;
}

/** Missing-info blocker entry */
export interface BlockerEntry {
  label: string;
  count: number;
  severity: "low" | "medium" | "high";
}

/** Full analytics payload from the API */
export interface AnalyticsData {
  callVolume: TimeSeriesPoint[];
  completionRate: number;
  topComplaints: ComplaintEntry[];
  averagePrepTimeMinutes: number;
  missingInfoBlockers: BlockerEntry[];
}

/** Date range filter for analytics */
export interface DateRange {
  from: Date;
  to: Date;
  label: string;
}

/** Question bank item */
export interface QuestionBankItem {
  id: string;
  text: string;
  category: string;
  source: "manual" | "llm_suggested";
  status: "approved" | "pending" | "rejected";
  createdAt: string;
  updatedAt: string;
}

/** Paginated API response */
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Admin sub-navigation tab */
export type AdminTab = "analytics" | "users" | "questions" | "billing";
