import bcrypt from "bcryptjs";
import { UnauthorizedError, ValidationError } from "@careprep/shared";
import type { IAuthService } from "../interfaces/auth-service.interface.js";
import type {
  IAuthRepository,
  IRefreshTokenRepository,
} from "../interfaces/auth-repository.interface.js";
import type { LoginResponse, TokenPair } from "../types/auth.types.js";
import type { JwtService } from "./jwt.service.js";
import type { MfaService } from "./mfa.service.js";
import type { ITokenDenylist } from "../interfaces/auth-service.interface.js";
import { validatePassword } from "../validators/password-policy.validator.js";
import { authEventBus } from "../events/event-bus.js";

const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const SALT_ROUNDS = 12;

export class AuthService implements IAuthService {
  constructor(
    private readonly authRepo: IAuthRepository,
    private readonly refreshTokenRepo: IRefreshTokenRepository,
    private readonly jwtService: JwtService,
    private readonly mfaService: MfaService,
    private readonly tokenDenylist: ITokenDenylist,
  ) {}

  async login(
    email: string,
    password: string,
    facilityId: string,
    ipAddress?: string,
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

    // Verify user has access to the requested facility
    const hasFacility = user.userFacilities.some((uf) => uf.facilityId === facilityId);
    if (!hasFacility) {
      throw new UnauthorizedError("No access to specified facility");
    }

    // MFA check
    if (user.mfaEnabled) {
      const mfaToken = this.jwtService.signMfaToken(user.id);
      return { requiresMfa: true, mfaToken };
    }

    await this.authRepo.updateLastLogin(user.id);
    const tokens = await this.issueTokens(user.id, user.role, facilityId);

    authEventBus.emitAuthEvent({
      type: "AUTH_LOGIN_SUCCESS",
      userId: user.id,
      facilityId,
      ipAddress,
      timestamp: new Date(),
    });

    return { requiresMfa: false, tokens };
  }

  async verifyMfa(mfaToken: string, code: string, ipAddress?: string): Promise<TokenPair> {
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
    const facilityId = user.userFacilities[0]?.facilityId;
    if (!facilityId) throw new UnauthorizedError("No facility assigned");

    return this.issueTokens(user.id, user.role, facilityId);
  }

  async refresh(refreshToken: string, ipAddress?: string): Promise<TokenPair> {
    const stored = await this.refreshTokenRepo.findByToken(refreshToken);
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedError("Invalid or expired refresh token");
    }

    // Rotate: revoke old, issue new
    await this.refreshTokenRepo.revoke(refreshToken);

    const user = await this.authRepo.findUserById(stored.userId);
    if (!user) throw new UnauthorizedError("User not found");

    const facilityId = user.userFacilities[0]?.facilityId;
    if (!facilityId) throw new UnauthorizedError("No facility assigned");

    authEventBus.emitAuthEvent({
      type: "AUTH_TOKEN_REFRESH",
      userId: stored.userId,
      ipAddress,
      timestamp: new Date(),
    });

    return this.issueTokens(user.id, user.role, facilityId);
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
      type: "AUTH_LOGOUT",
      userId,
      ipAddress,
      timestamp: new Date(),
    });
  }

  private async issueTokens(userId: string, role: string, facilityId: string): Promise<TokenPair> {
    const accessToken = this.jwtService.signAccess({ sub: userId, role, fid: facilityId });
    const refreshTokenValue = this.jwtService.generateRefreshToken();
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

    await this.refreshTokenRepo.create(userId, refreshTokenValue, expiresAt);
    return { accessToken, refreshToken: refreshTokenValue };
  }

  /** Hash a password (for user creation / password change). */
  static async hashPassword(password: string): Promise<string> {
    const result = validatePassword(password);
    if (!result.valid) {
      throw new ValidationError("Password does not meet policy", result.errors);
    }
    return bcrypt.hash(password, SALT_ROUNDS);
  }
}
