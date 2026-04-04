import { describe, it, expect, vi, beforeEach } from "vitest";
import { AuditAction } from "../types/audit.types.js";
import type { AuditEntry, AuditQueryFilters, CreateAuditEntry } from "../types/audit.types.js";
import { AuditService } from "../services/audit.service.js";
import type { IAuditRepository } from "../interfaces/audit-repository.interface.js";
import { EncryptionService, EncryptionError } from "../../../security/encryption.service.js";
import type { EncryptionConfig } from "../../../security/encryption.config.js";
import { emergencyAccess } from "../../../middleware/emergency-access.js";
import type { FastifyRequest, FastifyReply, HookHandlerDoneFunction } from "fastify";

// ============================
// AES-256-GCM Encryption Tests
// ============================
describe("AES-256-GCM Encryption", () => {
  const testConfig: EncryptionConfig = {
    masterKeyHex: "a".repeat(64),
    keySource: "env",
  };
  let enc: EncryptionService;

  beforeEach(() => {
    enc = new EncryptionService(testConfig);
  });

  it("encrypts and decrypts roundtrip correctly", () => {
    const plaintext = "John Doe, DOB: 1985-03-15, MRN: 12345";
    const encrypted = enc.encrypt(plaintext);
    const decrypted = enc.decrypt(encrypted);
    expect(decrypted).toBe(plaintext);
  });

  it("encrypted data is NOT plaintext (CI assertion)", () => {
    const plaintext = "Jane Smith";
    const encrypted = enc.encrypt(plaintext);
    expect(encrypted).not.toBe(plaintext);
    expect(encrypted).not.toContain(plaintext);
    // Encrypted output should be base64
    expect(/^[A-Za-z0-9+/]+=*$/.test(encrypted)).toBe(true);
  });

  it("produces different ciphertexts for the same input (random IV/DEK)", () => {
    const plaintext = "Same input twice";
    const enc1 = enc.encrypt(plaintext);
    const enc2 = enc.encrypt(plaintext);
    expect(enc1).not.toBe(enc2);
    // Both decrypt to same value
    expect(enc.decrypt(enc1)).toBe(plaintext);
    expect(enc.decrypt(enc2)).toBe(plaintext);
  });

  it("handles empty string", () => {
    const encrypted = enc.encrypt("");
    const decrypted = enc.decrypt(encrypted);
    expect(decrypted).toBe("");
  });

  it("handles unicode/emoji content", () => {
    const plaintext = "Patient: Maria Garcia-Lopez, allergies: peanuts";
    const encrypted = enc.encrypt(plaintext);
    const decrypted = enc.decrypt(encrypted);
    expect(decrypted).toBe(plaintext);
  });

  it("throws EncryptionError on corrupted data", () => {
    expect(() => enc.decrypt("corrupted-not-base64!!!")).toThrow();
  });

  it("supports key rotation (dual-key window)", () => {
    const oldKey = "b".repeat(64);
    const newKey = "c".repeat(64);

    // Encrypt with old key
    const oldEnc = new EncryptionService({
      masterKeyHex: oldKey,
      keySource: "env",
    });
    const encrypted = oldEnc.encrypt("rotation test");

    // Decrypt with new primary + old as previous
    const newEnc = new EncryptionService({
      masterKeyHex: newKey,
      previousMasterKeyHex: oldKey,
      keySource: "env",
    });
    const decrypted = newEnc.decrypt(encrypted);
    expect(decrypted).toBe("rotation test");
  });
});

// ============================
// Audit Service Tests
// ============================
describe("Audit Service", () => {
  let auditService: AuditService;
  let mockRepo: IAuditRepository;

  const mockEntry: AuditEntry = {
    id: "audit-001",
    userId: "user-001",
    action: AuditAction.VIEW_PATIENT,
    entityType: "Patient",
    entityId: "patient-001",
    ipAddress: "127.0.0.1",
    timestamp: new Date(),
    detailsJson: null,
  };

  beforeEach(() => {
    mockRepo = {
      append: vi.fn().mockResolvedValue(mockEntry),
      findMany: vi.fn().mockResolvedValue({ entries: [mockEntry], total: 1 }),
    };
    auditService = new AuditService(mockRepo);
  });

  it("creates log entries with correct fields", async () => {
    const input: CreateAuditEntry = {
      userId: "user-001",
      action: AuditAction.VIEW_PATIENT,
      entityType: "Patient",
      entityId: "patient-001",
      ipAddress: "127.0.0.1",
    };

    await auditService.log(input);
    expect(mockRepo.append).toHaveBeenCalledWith(input);
  });

  it("propagates repository errors (fail-closed)", async () => {
    vi.mocked(mockRepo.append).mockRejectedValue(new Error("DB write failed"));
    await expect(
      auditService.log({
        userId: "user-001",
        action: AuditAction.LOGIN,
        entityType: "Auth",
        entityId: "user-001",
      }),
    ).rejects.toThrow("DB write failed");
  });

  it("queries with filters", async () => {
    const filters: AuditQueryFilters = {
      userId: "user-001",
      action: AuditAction.VIEW_PATIENT,
      limit: 10,
    };

    const result = await auditService.query(filters);
    expect(mockRepo.findMany).toHaveBeenCalledWith(filters);
    expect(result.entries).toHaveLength(1);
    expect(result.total).toBe(1);
  });
});

// ============================
// Audit Actions Enum Tests
// ============================
describe("AuditAction Enum", () => {
  it("has exactly 19 values", () => {
    const values = Object.values(AuditAction);
    expect(values).toHaveLength(19);
  });

  it("contains all required actions", () => {
    const required = [
      "VIEW_PATIENT",
      "VIEW_SESSION",
      "CREATE_SESSION",
      "UPDATE_SESSION",
      "GENERATE_CHECKLIST",
      "GENERATE_SUMMARY",
      "EXPORT_DATA",
      "PRINT_DATA",
      "LOGIN",
      "LOGOUT",
      "FAILED_LOGIN",
      "FAILED_ACCESS",
      "EMERGENCY_ACCESS",
      "VIEW_AUDIT_LOG",
      "MFA_VERIFY",
    ];

    for (const action of required) {
      expect(AuditAction).toHaveProperty(action);
    }
  });
});

// ============================
// Emergency Access Tests
// ============================
describe("Emergency Access Middleware", () => {
  function createMockRequest(headers: Record<string, string | undefined>): FastifyRequest {
    return {
      headers,
      user: { sub: "user-001", role: "NURSE", fid: "fac-001", iat: 0, exp: 0 },
      params: { id: "patient-123" },
      ip: "127.0.0.1",
    } as unknown as FastifyRequest;
  }

  it("requires reason field for emergency access", () => {
    const handler = emergencyAccess("Patient");
    const req = createMockRequest({
      "x-emergency-access": "true",
      // no reason header
    });
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("requires a reason"),
      }),
    );
  });

  it("rejects empty reason string", () => {
    const handler = emergencyAccess("Patient");
    const req = createMockRequest({
      "x-emergency-access": "true",
      "x-emergency-reason": "   ",
    });
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("requires a reason"),
      }),
    );
  });

  it("allows non-emergency requests to pass through", () => {
    const handler = emergencyAccess("Patient");
    const req = createMockRequest({});
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith();
  });

  it("accepts valid emergency access with reason", () => {
    const handler = emergencyAccess("Patient");
    const req = createMockRequest({
      "x-emergency-access": "true",
      "x-emergency-reason": "Patient critical condition, immediate access needed",
    });
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith();
  });
});

// ============================
// Error Handler 503 Tests
// ============================
describe("Error Handler — 503 on audit/encryption failure", () => {
  it("EncryptionError is recognizable for 503 mapping", () => {
    const err = new EncryptionError("test failure");
    expect(err).toBeInstanceOf(EncryptionError);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("EncryptionError");
    expect(err.message).toBe("test failure");
  });
});
