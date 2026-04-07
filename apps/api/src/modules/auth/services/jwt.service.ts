import jwt, { type SignOptions } from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import type { IJwtService } from "../interfaces/auth-service.interface.js";

type ExpiresIn = NonNullable<SignOptions["expiresIn"]>;

export interface JwtServiceOptions {
  secret: string;
  accessExpiry?: string;
  mfaTokenExpiry?: string;
}

export class JwtService implements IJwtService {
  private readonly secret: string;
  private readonly accessExpiry: string;
  private readonly mfaTokenExpiry: string;

  constructor(options: JwtServiceOptions) {
    this.secret = options.secret;
    this.accessExpiry = options.accessExpiry ?? "15m";
    this.mfaTokenExpiry = options.mfaTokenExpiry ?? "5m";
  }

  signAccess(payload: { sub: string; role: string; fid: string; fname?: string }): string {
    return jwt.sign(payload, this.secret, {
      expiresIn: this.accessExpiry as ExpiresIn,
    });
  }

  signMfaToken(userId: string): string {
    return jwt.sign({ sub: userId, purpose: "mfa" }, this.secret, {
      expiresIn: this.mfaTokenExpiry as ExpiresIn,
    });
  }

  verifyAccess(token: string): {
    sub: string;
    role: string;
    fid: string;
    iat: number;
    exp: number;
  } {
    const decoded = jwt.verify(token, this.secret) as {
      sub: string;
      role: string;
      fid: string;
      iat: number;
      exp: number;
    };
    return decoded;
  }

  verifyMfaToken(token: string): { sub: string } {
    const decoded = jwt.verify(token, this.secret) as { sub: string; purpose?: string };
    if (decoded.purpose !== "mfa") {
      throw new Error("Invalid MFA token");
    }
    return { sub: decoded.sub };
  }

  /** Generate a random refresh token (UUID, NOT a JWT) */
  generateRefreshToken(): string {
    return randomUUID();
  }
}
