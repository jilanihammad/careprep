import { generateSecret, generateURI, verifySync } from "otplib";
import { randomBytes } from "node:crypto";
import type { IMfaService, MfaSetupResult } from "../interfaces/auth-service.interface.js";
import type { IAuthRepository } from "../interfaces/auth-repository.interface.js";

const BACKUP_CODE_COUNT = 8;
const BACKUP_CODE_BYTES = 4;

export class MfaService implements IMfaService {
  constructor(private readonly authRepo: IAuthRepository) {}

  async setup(userId: string): Promise<MfaSetupResult> {
    const secret = generateSecret();
    const otpauthUrl = generateURI({
      issuer: "CarePrep",
      label: userId,
      secret,
    });
    const backupCodes = generateBackupCodes();

    await this.authRepo.saveMfaSecret(userId, secret, backupCodes);

    return { secret, otpauthUrl, backupCodes };
  }

  async verifyTotp(userId: string, code: string): Promise<boolean> {
    const user = await this.authRepo.findUserById(userId);
    if (!user?.mfaSecret) return false;

    const result = verifySync({ token: code, secret: user.mfaSecret });
    return result.valid;
  }

  async verifyBackupCode(userId: string, code: string): Promise<boolean> {
    return this.authRepo.consumeBackupCode(userId, code);
  }
}

function generateBackupCodes(): string[] {
  const codes: string[] = [];
  for (let i = 0; i < BACKUP_CODE_COUNT; i++) {
    codes.push(randomBytes(BACKUP_CODE_BYTES).toString("hex"));
  }
  return codes;
}
