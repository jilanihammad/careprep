/**
 * PHI encryption configuration.
 * Dev: master key from env var PHI_ENCRYPTION_KEY (32 bytes hex = 64 hex chars).
 * Prod: would use AWS KMS ARN (placeholder for future).
 */

export interface EncryptionConfig {
  /** Current master key (32 bytes as hex string) */
  masterKeyHex: string;
  /** Previous master key for dual-key rotation window (optional) */
  previousMasterKeyHex?: string;
  /** Key source: 'env' for dev, 'kms' for production */
  keySource: "env" | "kms";
  /** KMS key ARN (for production) */
  kmsKeyArn?: string;
}

export function loadEncryptionConfig(): EncryptionConfig {
  const masterKeyHex = process.env.PHI_ENCRYPTION_KEY;

  if (!masterKeyHex) {
    throw new Error("PHI_ENCRYPTION_KEY is required. Set a 64-character hex string (32 bytes).");
  }

  if (masterKeyHex.length !== 64 || !/^[0-9a-fA-F]+$/.test(masterKeyHex)) {
    throw new Error("PHI_ENCRYPTION_KEY must be exactly 64 hex characters (32 bytes).");
  }

  return {
    masterKeyHex,
    previousMasterKeyHex: process.env.PHI_ENCRYPTION_KEY_PREVIOUS || undefined,
    keySource: process.env.PHI_KEY_SOURCE === "kms" ? "kms" : "env",
    kmsKeyArn: process.env.PHI_KMS_KEY_ARN,
  };
}
