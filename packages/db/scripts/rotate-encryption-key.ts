/**
 * Batch re-encryption utility for PHI field key rotation.
 *
 * Usage:
 *   PHI_ENCRYPTION_KEY=<new-key> PHI_ENCRYPTION_KEY_PREVIOUS=<old-key> pnpm key:rotate
 *
 * This script:
 *   1. Reads all Patient rows in batches of 100
 *   2. Decrypts PHI fields using the dual-key window (tries new key, falls back to old key)
 *   3. Re-encrypts all PHI fields with the new (current) key
 *   4. Updates the rows in-place
 *
 * The EncryptionService already supports dual-key decryption via previousMasterKeyHex,
 * so rows encrypted with either key will decrypt successfully during the rotation window.
 */

import { PrismaClient } from "@prisma/client";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// --- Encryption constants (must match apps/api/src/security/encryption.service.ts) ---
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const DEK_LENGTH = 32;

const BATCH_SIZE = 100;

// --- Minimal encryption helpers (standalone, no app imports) ---

function encrypt(plaintext: string, masterKey: Buffer): string {
  const dek = randomBytes(DEK_LENGTH);
  const iv = randomBytes(IV_LENGTH);

  const dekIv = randomBytes(IV_LENGTH);
  const dekCipher = createCipheriv(ALGORITHM, masterKey, dekIv);
  const encryptedDek = Buffer.concat([dekCipher.update(dek), dekCipher.final()]);
  const dekAuthTag = dekCipher.getAuthTag();

  const dataCipher = createCipheriv(ALGORITHM, dek, iv);
  const encryptedData = Buffer.concat([dataCipher.update(plaintext, "utf8"), dataCipher.final()]);
  const dataAuthTag = dataCipher.getAuthTag();

  const packed = Buffer.concat([dekIv, encryptedDek, dekAuthTag, iv, encryptedData, dataAuthTag]);
  return packed.toString("base64");
}

function decryptWithKey(packed: Buffer, masterKey: Buffer): string {
  let offset = 0;

  const dekIv = packed.subarray(offset, offset + IV_LENGTH);
  offset += IV_LENGTH;

  const encryptedDek = packed.subarray(offset, offset + DEK_LENGTH);
  offset += DEK_LENGTH;

  const dekAuthTag = packed.subarray(offset, offset + AUTH_TAG_LENGTH);
  offset += AUTH_TAG_LENGTH;

  const dataIv = packed.subarray(offset, offset + IV_LENGTH);
  offset += IV_LENGTH;

  const encryptedData = packed.subarray(offset, packed.length - AUTH_TAG_LENGTH);
  const dataAuthTag = packed.subarray(packed.length - AUTH_TAG_LENGTH);

  const dekDecipher = createDecipheriv(ALGORITHM, masterKey, dekIv);
  dekDecipher.setAuthTag(dekAuthTag);
  const dek = Buffer.concat([dekDecipher.update(encryptedDek), dekDecipher.final()]);

  const dataDecipher = createDecipheriv(ALGORITHM, dek, dataIv);
  dataDecipher.setAuthTag(dataAuthTag);
  const plaintext = Buffer.concat([dataDecipher.update(encryptedData), dataDecipher.final()]);

  return plaintext.toString("utf8");
}

function decrypt(ciphertext: string, newKey: Buffer, oldKey: Buffer | null): string {
  const packed = Buffer.from(ciphertext, "base64");
  try {
    return decryptWithKey(packed, newKey);
  } catch {
    if (oldKey) {
      return decryptWithKey(packed, oldKey);
    }
    throw new Error("Decryption failed — invalid key or corrupted data");
  }
}

// --- Main ---

async function main() {
  const newKeyHex = process.env.PHI_ENCRYPTION_KEY;
  const oldKeyHex = process.env.PHI_ENCRYPTION_KEY_PREVIOUS;

  if (!newKeyHex || newKeyHex.length !== 64) {
    console.error("PHI_ENCRYPTION_KEY must be set to a 64-char hex string (new key).");
    process.exit(1);
  }

  if (!oldKeyHex || oldKeyHex.length !== 64) {
    console.error("PHI_ENCRYPTION_KEY_PREVIOUS must be set to a 64-char hex string (old key).");
    process.exit(1);
  }

  const newKey = Buffer.from(newKeyHex, "hex");
  const oldKey = Buffer.from(oldKeyHex, "hex");

  const prisma = new PrismaClient();

  try {
    const totalPatients = await prisma.patient.count();
    console.log(`Starting key rotation for ${totalPatients} patient(s)...`);

    let processed = 0;
    let reEncrypted = 0;
    let skip = 0;

    while (true) {
      const batch = await prisma.patient.findMany({
        take: BATCH_SIZE,
        skip,
        orderBy: { id: "asc" },
      });

      if (batch.length === 0) break;

      for (const patient of batch) {
        // Decrypt with dual-key window, re-encrypt with new key
        const nameDecrypted = decrypt(patient.nameEncrypted, newKey, oldKey);
        const dobDecrypted = decrypt(patient.dobEncrypted, newKey, oldKey);
        const allergiesDecrypted = patient.allergiesEncrypted
          ? decrypt(patient.allergiesEncrypted, newKey, oldKey)
          : null;
        const codeStatusDecrypted = patient.codeStatusEncrypted
          ? decrypt(patient.codeStatusEncrypted, newKey, oldKey)
          : null;

        const nameReEncrypted = encrypt(nameDecrypted, newKey);
        const dobReEncrypted = encrypt(dobDecrypted, newKey);
        const allergiesReEncrypted = allergiesDecrypted
          ? encrypt(allergiesDecrypted, newKey)
          : null;
        const codeStatusReEncrypted = codeStatusDecrypted
          ? encrypt(codeStatusDecrypted, newKey)
          : null;

        await prisma.patient.update({
          where: { id: patient.id },
          data: {
            nameEncrypted: nameReEncrypted,
            dobEncrypted: dobReEncrypted,
            allergiesEncrypted: allergiesReEncrypted,
            codeStatusEncrypted: codeStatusReEncrypted,
          },
        });

        reEncrypted++;
      }

      processed += batch.length;
      skip += BATCH_SIZE;
      console.log(`  Processed ${processed}/${totalPatients} patients...`);
    }

    console.log(`Key rotation complete. ${reEncrypted} patient(s) re-encrypted.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Key rotation failed:", err);
  process.exit(1);
});
