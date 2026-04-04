import type { User, UserFacility } from "@careprep/db";

export interface UserWithFacilities extends User {
  userFacilities: (UserFacility & { facility: { id: string; name: string } })[];
}

export interface IAuthRepository {
  findUserByEmail(email: string): Promise<UserWithFacilities | null>;
  findUserById(id: string): Promise<UserWithFacilities | null>;
  updateLastLogin(userId: string): Promise<void>;
  saveMfaSecret(userId: string, secret: string, backupCodes: string[]): Promise<void>;
  enableMfa(userId: string): Promise<void>;
  consumeBackupCode(userId: string, code: string): Promise<boolean>;
}

export interface IRefreshTokenRepository {
  create(userId: string, token: string, expiresAt: Date): Promise<void>;
  findByToken(
    token: string,
  ): Promise<{ id: string; userId: string; expiresAt: Date; revokedAt: Date | null } | null>;
  revoke(token: string): Promise<void>;
  revokeAllForUser(userId: string): Promise<void>;
}
