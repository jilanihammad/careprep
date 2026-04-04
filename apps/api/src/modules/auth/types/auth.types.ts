import type { UserRole } from "@careprep/db";

/** JWT access token payload — NO PII (no email, no name) */
export interface JwtPayload {
  sub: string;
  role: UserRole;
  fid: string;
  iat: number;
  exp: number;
}

export type MfaStatus = "DISABLED" | "SETUP_REQUIRED" | "ENABLED";

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface LoginResult {
  requiresMfa: false;
  tokens: TokenPair;
}

export interface LoginMfaRequired {
  requiresMfa: true;
  mfaToken: string;
}

export type LoginResponse = LoginResult | LoginMfaRequired;

// --- Auth Events (discriminated union) ---

interface BaseAuthEvent {
  userId: string;
  ipAddress?: string;
  timestamp: Date;
}

export interface LoginSuccessEvent extends BaseAuthEvent {
  type: "AUTH_LOGIN_SUCCESS";
  facilityId: string;
}

export interface LoginFailureEvent extends BaseAuthEvent {
  type: "AUTH_LOGIN_FAILURE";
  reason: string;
}

export interface LogoutEvent extends BaseAuthEvent {
  type: "AUTH_LOGOUT";
}

export interface MfaVerifyEvent extends BaseAuthEvent {
  type: "AUTH_MFA_VERIFY";
  success: boolean;
}

export interface TokenRefreshEvent extends BaseAuthEvent {
  type: "AUTH_TOKEN_REFRESH";
}

export interface AuthRevocationEvent extends BaseAuthEvent {
  type: "AUTH_REVOCATION";
  reason: string;
}

export interface AuthRoleCheckEvent extends BaseAuthEvent {
  type: "AUTH_ROLE_CHECK";
  requiredRoles: string[];
  granted: boolean;
}

export type AuthEvent =
  | LoginSuccessEvent
  | LoginFailureEvent
  | LogoutEvent
  | MfaVerifyEvent
  | TokenRefreshEvent
  | AuthRevocationEvent
  | AuthRoleCheckEvent;
