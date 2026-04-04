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

// --- Question bank events ---

export interface QuestionCreateEvent extends BaseEvent {
  type: "QUESTION_CREATE";
  questionId: string;
  category: string;
  facilityId: string | null;
}

export interface QuestionUpdateEvent extends BaseEvent {
  type: "QUESTION_UPDATE";
  questionId: string;
  previousId: string;
}

export interface QuestionForkEvent extends BaseEvent {
  type: "QUESTION_FORK";
  sourceQuestionId: string;
  newQuestionId: string;
  facilityId: string;
}

export interface QuestionReviewEvent extends BaseEvent {
  type: "QUESTION_REVIEW";
  questionId: string;
  decision: "approve" | "reject";
  rejectionReason?: string;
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
  | EmergencyAccessEvent
  | QuestionCreateEvent
  | QuestionUpdateEvent
  | QuestionForkEvent
  | QuestionReviewEvent;
