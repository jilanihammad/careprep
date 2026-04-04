/**
 * Global domain event types — discriminated union of ALL domain events.
 * The auth module's events feed into this global bus.
 */

// --- Auth domain events (re-exported from auth module types) ---

interface BaseEvent {
  userId: string;
  ipAddress?: string;
  timestamp: Date;
}

export interface AuthLoginSuccessEvent extends BaseEvent {
  type: "AUTH_LOGIN_SUCCESS";
  facilityId: string;
}

export interface AuthLoginFailureEvent extends BaseEvent {
  type: "AUTH_LOGIN_FAILURE";
  reason: string;
}

export interface AuthLogoutEvent extends BaseEvent {
  type: "AUTH_LOGOUT";
}

export interface AuthMfaVerifyEvent extends BaseEvent {
  type: "AUTH_MFA_VERIFY";
  success: boolean;
}

export interface AuthTokenRefreshEvent extends BaseEvent {
  type: "AUTH_TOKEN_REFRESH";
}

export interface AuthRevocationEvent extends BaseEvent {
  type: "AUTH_REVOCATION";
  reason: string;
}

export interface AuthRoleCheckEvent extends BaseEvent {
  type: "AUTH_ROLE_CHECK";
  requiredRoles: string[];
  granted: boolean;
}

// --- PHI access events ---

export interface PhiAccessEvent extends BaseEvent {
  type: "PHI_ACCESS";
  entityType: string;
  entityId: string;
  action: string;
  facilityId?: string;
  userAgent?: string;
}

// --- Emergency access events ---

export interface EmergencyAccessEvent extends BaseEvent {
  type: "EMERGENCY_ACCESS";
  entityType: string;
  entityId: string;
  reason: string;
  facilityId?: string;
}

// --- Discriminated union ---

export type DomainEvent =
  | AuthLoginSuccessEvent
  | AuthLoginFailureEvent
  | AuthLogoutEvent
  | AuthMfaVerifyEvent
  | AuthTokenRefreshEvent
  | AuthRevocationEvent
  | AuthRoleCheckEvent
  | PhiAccessEvent
  | EmergencyAccessEvent;
