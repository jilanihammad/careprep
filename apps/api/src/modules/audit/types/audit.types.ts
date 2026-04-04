/**
 * Audit action enum — all HIPAA-relevant actions tracked by the system.
 * 15 distinct actions covering PHI access, auth lifecycle, and compliance.
 */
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
  /** User role change — API route deferred to next iteration */
  USER_ROLE_CHANGE = "USER_ROLE_CHANGE",
}

export interface AuditEntry {
  id: string;
  userId: string;
  action: AuditAction;
  entityType: string;
  entityId: string;
  ipAddress: string | null;
  timestamp: Date;
  detailsJson: AuditDetails | null;
}

export interface AuditDetails {
  emergencyAccess?: boolean;
  emergencyReason?: string;
  facilityId?: string;
  success?: boolean;
  reason?: string;
  [key: string]: unknown;
}

export interface CreateAuditEntry {
  userId: string;
  action: AuditAction;
  entityType: string;
  entityId: string;
  ipAddress?: string | null;
  userAgent?: string;
  detailsJson?: AuditDetails | null;
}

export interface AuditQueryFilters {
  userId?: string;
  action?: AuditAction;
  entityType?: string;
  entityId?: string;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
}
