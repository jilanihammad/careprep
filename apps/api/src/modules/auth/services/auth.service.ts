import bcrypt from "bcryptjs";
import { UnauthorizedError, ForbiddenError, ValidationError } from "@careprep/shared";
import { UserRole } from "@careprep/db";
import type { IAuthService } from "../interfaces/auth-service.interface.js";
import type {
  IAuthRepository,
  IRefreshTokenRepository,
  IDeviceTrustRepository,
} from "../interfaces/auth-repository.interface.js";
import type { LoginResponse, TokenPair } from "../types/auth.types.js";
import type { JwtService } from "./jwt.service.js";
import type { MfaService } from "./mfa.service.js";
import type { ITokenDenylist } from "../interfaces/auth-service.interface.js";
import { validatePassword } from "../validators/password-policy.validator.js";
import { authEventBus } from "../events/event-bus.js";

const DEFAULT_REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const DEFAULT_SALT_ROUNDS = 12;
const DEVICE_TRUST_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const DEMO_FACILITY_ID = "00000000-0000-4000-a000-000000000001";
const DEMO_FACILITY_LOGIN_CODE = "1234";

export interface AuthServiceOptions {
  refreshTokenTtlMs?: number;
  saltRounds?: number;
}

export class AuthService implements IAuthService {
  private readonly refreshTokenTtlMs: number;
  private readonly saltRounds: number;

  constructor(
    private readonly authRepo: IAuthRepository,
    private readonly refreshTokenRepo: IRefreshTokenRepository,
    private readonly jwtService: JwtService,
    private readonly mfaService: MfaService,
    private readonly tokenDenylist: ITokenDenylist,
    private readonly deviceTrustRepo?: IDeviceTrustRepository,
    options?: AuthServiceOptions,
  ) {
    this.refreshTokenTtlMs = options?.refreshTokenTtlMs ?? DEFAULT_REFRESH_TOKEN_TTL_MS;
    this.saltRounds = options?.saltRounds ?? DEFAULT_SALT_ROUNDS;
  }

  private normalizeFacilityIdentifier(facilityId: string): string {
    return facilityId.trim() === DEMO_FACILITY_LOGIN_CODE ? DEMO_FACILITY_ID : facilityId.trim();
  }

  async login(
    email: string,
    password: string,
    facilityId: string,
    ipAddress?: string,
    deviceFingerprint?: string,
  ): Promise<LoginResponse> {
    const user = await this.authRepo.findUserByEmail(email);
    if (!user || !user.passwordHash) {
      authEventBus.emitAuthEvent({
        type: "AUTH_LOGIN_FAILURE",
        userId: user?.id ?? "unknown",
        reason: !user ? "User not found" : "No password set (SSO user)",
        ipAddress,
        timestamp: new Date(),
      });
      throw new UnauthorizedError("Invalid email or password");
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      authEventBus.emitAuthEvent({
        type: "AUTH_LOGIN_FAILURE",
        userId: user.id,
        reason: "Invalid password",
        ipAddress,
        timestamp: new Date(),
      });
      throw new UnauthorizedError("Invalid email or password");
    }

    const resolvedFacilityId = this.normalizeFacilityIdentifier(facilityId);

    // Verify user has access to the requested facility
    const matchedFacility = user.userFacilities.find((uf) => uf.facilityId === resolvedFacilityId);
    if (!matchedFacility) {
      throw new UnauthorizedError("No access to specified facility");
    }
    const facilityName = (matchedFacility as Record<string, unknown>).facility
      ? ((matchedFacility as Record<string, unknown>).facility as { name?: string })?.name
      : undefined;

    // MFA check — skip if device is trusted
    if (user.mfaEnabled) {
      if (deviceFingerprint && this.deviceTrustRepo) {
        const trusted = await this.deviceTrustRepo.findTrusted(
          user.id,
          deviceFingerprint,
          resolvedFacilityId,
        );
        if (trusted) {
          // Device is trusted — skip MFA
          await this.authRepo.updateLastLogin(user.id);
          const tokens = await this.issueTokens(
            user.id,
            user.role,
            resolvedFacilityId,
            facilityName,
          );
          authEventBus.emitAuthEvent({
            type: "AUTH_LOGIN_SUCCESS",
            userId: user.id,
            facilityId: resolvedFacilityId,
            ipAddress,
            timestamp: new Date(),
          });
          return { requiresMfa: false, tokens };
        }
      }

      const mfaToken = this.jwtService.signMfaToken(user.id);
      return { requiresMfa: true, mfaToken };
    }

    await this.authRepo.updateLastLogin(user.id);
    const tokens = await this.issueTokens(user.id, user.role, resolvedFacilityId, facilityName);

    authEventBus.emitAuthEvent({
      type: "AUTH_LOGIN_SUCCESS",
      userId: user.id,
      facilityId: resolvedFacilityId,
      ipAddress,
      timestamp: new Date(),
    });

    return { requiresMfa: false, tokens };
  }

  async verifyMfa(
    mfaToken: string,
    code: string,
    ipAddress?: string,
    deviceFingerprint?: string,
  ): Promise<TokenPair> {
    const { sub: userId } = this.jwtService.verifyMfaToken(mfaToken);
    const user = await this.authRepo.findUserById(userId);
    if (!user) throw new UnauthorizedError("User not found");

    // Try TOTP first, then backup code
    const isTotp = /^\d{6}$/.test(code);
    let valid: boolean;
    if (isTotp) {
      valid = await this.mfaService.verifyTotp(userId, code);
    } else {
      valid = await this.mfaService.verifyBackupCode(userId, code);
    }

    authEventBus.emitAuthEvent({
      type: "AUTH_MFA_VERIFY",
      userId,
      success: valid,
      ipAddress,
      timestamp: new Date(),
    });

    if (!valid) throw new UnauthorizedError("Invalid MFA code");

    await this.authRepo.updateLastLogin(user.id);
    const uf = user.userFacilities[0];
    const facilityId = uf?.facilityId;
    if (!facilityId) throw new UnauthorizedError("No facility assigned");
    const fname = (uf as Record<string, unknown>).facility
      ? ((uf as Record<string, unknown>).facility as { name?: string })?.name
      : undefined;

    // Create DeviceTrust entry after successful MFA verification
    if (deviceFingerprint && this.deviceTrustRepo) {
      const expiresAt = new Date(Date.now() + DEVICE_TRUST_TTL_MS);
      await this.deviceTrustRepo.create(user.id, deviceFingerprint, facilityId, expiresAt);
    }

    return this.issueTokens(user.id, user.role, facilityId, fname);
  }

  async refresh(
    refreshToken: string,
    ipAddress?: string,
    targetFacilityId?: string,
  ): Promise<TokenPair> {
    const stored = await this.refreshTokenRepo.findByToken(refreshToken);
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedError("Invalid or expired refresh token");
    }

    // Rotate: revoke old, issue new
    await this.refreshTokenRepo.revoke(refreshToken);

    const user = await this.authRepo.findUserById(stored.userId);
    if (!user) throw new UnauthorizedError("User not found");

    // Determine facility — use target if provided and user has access, else default
    let facilityId: string | undefined;
    let matchedUf: (typeof user.userFacilities)[number] | undefined;
    if (targetFacilityId) {
      matchedUf = user.userFacilities.find((uf) => uf.facilityId === targetFacilityId);
      if (!matchedUf) {
        throw new UnauthorizedError("No access to specified facility");
      }
      facilityId = targetFacilityId;
    } else {
      matchedUf = user.userFacilities[0];
      facilityId = matchedUf?.facilityId;
    }
    if (!facilityId) throw new UnauthorizedError("No facility assigned");
    const fname = matchedUf
      ? ((matchedUf as Record<string, unknown>).facility as { name?: string })?.name
      : undefined;

    authEventBus.emitAuthEvent({
      type: "AUTH_TOKEN_REFRESH",
      userId: stored.userId,
      ipAddress,
      timestamp: new Date(),
    });

    return this.issueTokens(user.id, user.role, facilityId, fname);
  }

  async logout(
    accessToken: string,
    refreshToken: string,
    userId: string,
    ipAddress?: string,
  ): Promise<void> {
    // Add access token to denylist with TTL matching remaining expiry
    try {
      const decoded = this.jwtService.verifyAccess(accessToken);
      const remainingTtl = decoded.exp - Math.floor(Date.now() / 1000);
      if (remainingTtl > 0) {
        await this.tokenDenylist.add(accessToken, remainingTtl);
      }
    } catch {
      // Token may already be expired — still revoke refresh token
    }

    await this.refreshTokenRepo.revoke(refreshToken);

    authEventBus.emitAuthEvent({
      type: "AUTH_REVOCATION",
      userId,
      reason: "User logout",
      ipAddress,
      timestamp: new Date(),
    });

    authEventBus.emitAuthEvent({
      type: "AUTH_LOGOUT",
      userId,
      ipAddress,
      timestamp: new Date(),
    });
  }

  async adminResetMfa(
    targetUserId: string,
    requestingUserId: string,
    requestingRole: string,
    requestingFacilityId: string,
  ): Promise<void> {
    const targetUser = await this.authRepo.findUserById(targetUserId);
    if (!targetUser) throw new UnauthorizedError("User not found");

    // Non-SUPER_ADMIN must be in same facility as target
    if (requestingRole !== UserRole.SUPER_ADMIN) {
      const targetInFacility = targetUser.userFacilities.some(
        (uf) => uf.facilityId === requestingFacilityId,
      );
      if (!targetInFacility) {
        throw new ForbiddenError("Cannot reset MFA for user in a different facility");
      }
    }

    await this.authRepo.resetMfa(targetUserId);

    authEventBus.emitAuthEvent({
      type: "AUTH_REVOCATION",
      userId: requestingUserId,
      reason: `Admin MFA reset for user ${targetUserId}`,
      timestamp: new Date(),
    });
  }

  private async issueTokens(
    userId: string,
    role: string,
    facilityId: string,
    facilityName?: string,
  ): Promise<TokenPair> {
    const accessToken = this.jwtService.signAccess({
      sub: userId,
      role,
      fid: facilityId,
      fname: facilityName,
    });
    const refreshTokenValue = this.jwtService.generateRefreshToken();
    const expiresAt = new Date(Date.now() + this.refreshTokenTtlMs);

    await this.refreshTokenRepo.create(userId, refreshTokenValue, expiresAt);
    return { accessToken, refreshToken: refreshTokenValue };
  }

  /** Hash a password (for user creation / password change). */
  async hashPassword(password: string): Promise<string> {
    const result = validatePassword(password);
    if (!result.valid) {
      throw new ValidationError("Password does not meet policy", result.errors);
    }
    return bcrypt.hash(password, this.saltRounds);
  }
}
