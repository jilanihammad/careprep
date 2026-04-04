import type { LoginResponse, TokenPair } from "../types/auth.types.js";

export interface MfaSetupResult {
  secret: string;
  otpauthUrl: string;
  backupCodes: string[];
}

export interface IAuthService {
  login(
    email: string,
    password: string,
    facilityId: string,
    ipAddress?: string,
    deviceFingerprint?: string,
  ): Promise<LoginResponse>;
  verifyMfa(
    mfaToken: string,
    code: string,
    ipAddress?: string,
    deviceFingerprint?: string,
  ): Promise<TokenPair>;
  refresh(refreshToken: string, ipAddress?: string, targetFacilityId?: string): Promise<TokenPair>;
  logout(
    accessToken: string,
    refreshToken: string,
    userId: string,
    ipAddress?: string,
  ): Promise<void>;
  adminResetMfa(
    targetUserId: string,
    requestingUserId: string,
    requestingRole: string,
    requestingFacilityId: string,
  ): Promise<void>;
}

export interface IJwtService {
  signAccess(payload: { sub: string; role: string; fid: string }): string;
  signMfaToken(userId: string): string;
  verifyAccess(token: string): { sub: string; role: string; fid: string; iat: number; exp: number };
  verifyMfaToken(token: string): { sub: string };
}

export interface IMfaService {
  setup(userId: string): Promise<MfaSetupResult>;
  verifyTotp(userId: string, code: string): Promise<boolean>;
  verifyBackupCode(userId: string, code: string): Promise<boolean>;
}

export interface ITokenDenylist {
  add(token: string, ttlSeconds: number): Promise<void>;
  has(token: string): Promise<boolean>;
}
