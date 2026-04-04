import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import type { IJwtService } from "../interfaces/auth-service.interface.js";

const ACCESS_EXPIRY = "15m";
const MFA_TOKEN_EXPIRY = "5m";

export class JwtService implements IJwtService {
  constructor(private readonly secret: string) {}

  signAccess(payload: { sub: string; role: string; fid: string }): string {
    return jwt.sign(payload, this.secret, { expiresIn: ACCESS_EXPIRY });
  }

  signMfaToken(userId: string): string {
    return jwt.sign({ sub: userId, purpose: "mfa" }, this.secret, {
      expiresIn: MFA_TOKEN_EXPIRY,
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
