import { Prisma } from "@careprep/db";
import type { EncryptionService } from "../security/encryption.service.js";

/**
 * PHI fields that are encrypted at rest.
 * These fields on the Patient model are auto-encrypted on write and decrypted on read.
 */
const PHI_FIELDS = [
  "nameEncrypted",
  "dobEncrypted",
  "allergiesEncrypted",
  "codeStatusEncrypted",
] as const;

type PhiField = (typeof PHI_FIELDS)[number];

/**
 * Prisma extension that auto-encrypts PHI fields on write and decrypts on read.
 * Intercepts Patient create/update to encrypt, find* to decrypt.
 */
export function phiEncryptionExtension(encryptionService: EncryptionService) {
  return Prisma.defineExtension({
    query: {
      patient: {
        async create({ args, query }) {
          encryptWriteFields(args.data, encryptionService);
          const result = await query(args);
          return decryptReadFields(result, encryptionService);
        },

        async update({ args, query }) {
          if (args.data) {
            encryptWriteFields(args.data, encryptionService);
          }
          const result = await query(args);
          return decryptReadFields(result, encryptionService);
        },

        async upsert({ args, query }) {
          encryptWriteFields(args.create, encryptionService);
          if (args.update) {
            encryptWriteFields(args.update, encryptionService);
          }
          const result = await query(args);
          return decryptReadFields(result, encryptionService);
        },

        async findUnique({ args, query }) {
          const result = await query(args);
          if (!result) return result;
          return decryptReadFields(result, encryptionService);
        },

        async findFirst({ args, query }) {
          const result = await query(args);
          if (!result) return result;
          return decryptReadFields(result, encryptionService);
        },

        async findMany({ args, query }) {
          const results = await query(args);
          return results.map((r: Record<string, unknown>) =>
            decryptReadFields(r, encryptionService),
          );
        },
      },
    },
  });
}

function encryptWriteFields(data: Record<string, unknown>, enc: EncryptionService): void {
  for (const field of PHI_FIELDS) {
    const value = data[field];
    if (typeof value === "string") {
      data[field] = enc.encrypt(value);
    }
  }
}

function decryptReadFields<T extends Record<string, unknown>>(
  record: T,
  enc: EncryptionService,
): T {
  for (const field of PHI_FIELDS) {
    const value = record[field as keyof T];
    if (typeof value === "string" && isEncryptedValue(value)) {
      (record as Record<string, unknown>)[field] = enc.decrypt(value);
    }
  }
  return record;
}

function isEncryptedValue(value: string): boolean {
  // Encrypted values are base64-encoded and at least 80 chars
  // (12 IV + 32 DEK + 16 tag + 12 IV + data + 16 tag, all base64)
  return value.length >= 80 && isBase64(value);
}

function isBase64(str: string): boolean {
  return /^[A-Za-z0-9+/]+=*$/.test(str);
}

export { PHI_FIELDS, type PhiField };
