import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { EncryptionConfig } from "./encryption.config.js";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // 96-bit IV recommended for GCM
const AUTH_TAG_LENGTH = 16;
const DEK_LENGTH = 32; // 256-bit data encryption key

/**
 * Envelope encryption format:
 *   [IV (12)] [encrypted DEK (32)] [auth tag for DEK (16)] [encrypted data] [auth tag for data (16)]
 *
 * Encrypt flow: generate random DEK -> encrypt data with DEK -> encrypt DEK with master key
 * Decrypt flow: decrypt DEK with master key -> decrypt data with DEK
 */
export class EncryptionService {
  private readonly masterKey: Buffer;
  private readonly previousMasterKey: Buffer | null;

  constructor(config: EncryptionConfig) {
    this.masterKey = Buffer.from(config.masterKeyHex, "hex");
    this.previousMasterKey = config.previousMasterKeyHex
      ? Buffer.from(config.previousMasterKeyHex, "hex")
      : null;
  }

  encrypt(plaintext: string): string {
    // Generate random DEK
    const dek = randomBytes(DEK_LENGTH);
    const iv = randomBytes(IV_LENGTH);

    // Encrypt DEK with master key
    const dekIv = randomBytes(IV_LENGTH);
    const dekCipher = createCipheriv(ALGORITHM, this.masterKey, dekIv);
    const encryptedDek = Buffer.concat([dekCipher.update(dek), dekCipher.final()]);
    const dekAuthTag = dekCipher.getAuthTag();

    // Encrypt data with DEK
    const dataCipher = createCipheriv(ALGORITHM, dek, iv);
    const encryptedData = Buffer.concat([dataCipher.update(plaintext, "utf8"), dataCipher.final()]);
    const dataAuthTag = dataCipher.getAuthTag();

    // Pack: dekIv + encryptedDek + dekAuthTag + dataIv + encryptedData + dataAuthTag
    const packed = Buffer.concat([dekIv, encryptedDek, dekAuthTag, iv, encryptedData, dataAuthTag]);

    return packed.toString("base64");
  }

  decrypt(ciphertext: string): string {
    const packed = Buffer.from(ciphertext, "base64");

    // Try current master key first
    try {
      return this.decryptWithKey(packed, this.masterKey);
    } catch {
      // If current key fails and we have a previous key, try that (rotation window)
      if (this.previousMasterKey) {
        return this.decryptWithKey(packed, this.previousMasterKey);
      }
      throw new EncryptionError("Decryption failed — invalid key or corrupted data");
    }
  }

  private decryptWithKey(packed: Buffer, masterKey: Buffer): string {
    let offset = 0;

    // Extract dekIv
    const dekIv = packed.subarray(offset, offset + IV_LENGTH);
    offset += IV_LENGTH;

    // Extract encrypted DEK
    const encryptedDek = packed.subarray(offset, offset + DEK_LENGTH);
    offset += DEK_LENGTH;

    // Extract DEK auth tag
    const dekAuthTag = packed.subarray(offset, offset + AUTH_TAG_LENGTH);
    offset += AUTH_TAG_LENGTH;

    // Extract data IV
    const dataIv = packed.subarray(offset, offset + IV_LENGTH);
    offset += IV_LENGTH;

    // Remaining is encrypted data + data auth tag
    const encryptedData = packed.subarray(offset, packed.length - AUTH_TAG_LENGTH);
    const dataAuthTag = packed.subarray(packed.length - AUTH_TAG_LENGTH);

    // Decrypt DEK
    const dekDecipher = createDecipheriv(ALGORITHM, masterKey, dekIv);
    dekDecipher.setAuthTag(dekAuthTag);
    const dek = Buffer.concat([dekDecipher.update(encryptedDek), dekDecipher.final()]);

    // Decrypt data
    const dataDecipher = createDecipheriv(ALGORITHM, dek, dataIv);
    dataDecipher.setAuthTag(dataAuthTag);
    const plaintext = Buffer.concat([dataDecipher.update(encryptedData), dataDecipher.final()]);

    return plaintext.toString("utf8");
  }
}

export class EncryptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EncryptionError";
  }
}
