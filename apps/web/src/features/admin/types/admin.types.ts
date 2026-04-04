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

/** Hour-of-day usage data for peak-hours widget */
export interface PeakHourEntry {
  hour: number; // 0–23
  count: number;
}

/** Full analytics payload from the API */
export interface AnalyticsData {
  callVolume: TimeSeriesPoint[];
  completionRate: number;
  topComplaints: ComplaintEntry[];
  averagePrepTimeMinutes: number;
  missingInfoBlockers: BlockerEntry[];
  peakHours: PeakHourEntry[];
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

/** Audit action types (mirrors API AuditAction enum for client reference) */
export enum AuditAction {
  VIEW_PATIENT = "VIEW_PATIENT",
  VIEW_SESSION = "VIEW_SESSION",
  CREATE_SESSION = "CREATE_SESSION",
  UPDATE_SESSION = "UPDATE_SESSION",
  GENERATE_CHECKLIST = "GENERATE_CHECKLIST",
  GENERATE_SUMMARY = "GENERATE_SUMMARY",
  EXPORT_DATA = "EXPORT_DATA",
  PRINT_DATA = "PRINT_DATA",
  LOGIN = "LOGIN",
  LOGOUT = "LOGOUT",
  FAILED_LOGIN = "FAILED_LOGIN",
  FAILED_ACCESS = "FAILED_ACCESS",
  EMERGENCY_ACCESS = "EMERGENCY_ACCESS",
  VIEW_AUDIT_LOG = "VIEW_AUDIT_LOG",
  MFA_VERIFY = "MFA_VERIFY",
  CREATE_QUESTION = "CREATE_QUESTION",
  UPDATE_QUESTION = "UPDATE_QUESTION",
  FORK_QUESTION = "FORK_QUESTION",
  REVIEW_QUESTION = "REVIEW_QUESTION",
  /** Added for user role change tracking. API route deferred to next iteration. */
  USER_ROLE_CHANGE = "USER_ROLE_CHANGE",
}
