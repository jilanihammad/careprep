import type { PrismaClient } from "@careprep/db";
import type { IRefreshTokenRepository } from "../interfaces/auth-repository.interface.js";

export class RefreshTokenRepository implements IRefreshTokenRepository {
  constructor(private readonly db: PrismaClient) {}

  async create(userId: string, token: string, expiresAt: Date): Promise<void> {
    await this.db.refreshToken.create({
      data: { userId, token, expiresAt },
    });
  }

  async findByToken(token: string) {
    return this.db.refreshToken.findUnique({
      where: { token },
      select: { id: true, userId: true, expiresAt: true, revokedAt: true },
    });
  }

  async revoke(token: string): Promise<void> {
    await this.db.refreshToken.update({
      where: { token },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.db.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
