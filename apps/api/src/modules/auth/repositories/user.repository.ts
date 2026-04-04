import type { PrismaClient } from "@careprep/db";
import type {
  IAuthRepository,
  UserWithFacilities,
} from "../interfaces/auth-repository.interface.js";

export class UserRepository implements IAuthRepository {
  constructor(private readonly db: PrismaClient) {}

  async findUserByEmail(email: string): Promise<UserWithFacilities | null> {
    return this.db.user.findUnique({
      where: { email },
      include: {
        userFacilities: {
          include: { facility: { select: { id: true, name: true } } },
        },
      },
    }) as Promise<UserWithFacilities | null>;
  }

  async findUserById(id: string): Promise<UserWithFacilities | null> {
    return this.db.user.findUnique({
      where: { id },
      include: {
        userFacilities: {
          include: { facility: { select: { id: true, name: true } } },
        },
      },
    }) as Promise<UserWithFacilities | null>;
  }

  async updateLastLogin(userId: string): Promise<void> {
    await this.db.user.update({
      where: { id: userId },
      data: { lastLogin: new Date() },
    });
  }

  async saveMfaSecret(userId: string, secret: string, backupCodes: string[]): Promise<void> {
    await this.db.user.update({
      where: { id: userId },
      data: { mfaSecret: secret, backupCodes },
    });
  }

  async enableMfa(userId: string): Promise<void> {
    await this.db.user.update({
      where: { id: userId },
      data: { mfaEnabled: true },
    });
  }

  async consumeBackupCode(userId: string, code: string): Promise<boolean> {
    const user = await this.db.user.findUnique({
      where: { id: userId },
      select: { backupCodes: true },
    });
    if (!user) return false;

    const idx = user.backupCodes.indexOf(code);
    if (idx === -1) return false;

    const updatedCodes = [...user.backupCodes];
    updatedCodes.splice(idx, 1);
    await this.db.user.update({
      where: { id: userId },
      data: { backupCodes: updatedCodes },
    });
    return true;
  }

  async resetMfa(userId: string): Promise<void> {
    await this.db.user.update({
      where: { id: userId },
      data: { mfaSecret: null, backupCodes: [], mfaEnabled: false },
    });
  }
}
