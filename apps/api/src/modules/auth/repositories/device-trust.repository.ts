import type { PrismaClient } from "@careprep/db";
import type { IDeviceTrustRepository } from "../interfaces/auth-repository.interface.js";

export class DeviceTrustRepository implements IDeviceTrustRepository {
  constructor(private readonly db: PrismaClient) {}

  async findTrusted(
    userId: string,
    deviceFingerprint: string,
    facilityId: string,
  ): Promise<{ id: string; expiresAt: Date } | null> {
    return this.db.deviceTrust.findFirst({
      where: {
        userId,
        deviceFingerprint,
        facilityId,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, expiresAt: true },
    });
  }

  async create(
    userId: string,
    deviceFingerprint: string,
    facilityId: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.db.deviceTrust.create({
      data: { userId, deviceFingerprint, facilityId, expiresAt },
    });
  }
}
