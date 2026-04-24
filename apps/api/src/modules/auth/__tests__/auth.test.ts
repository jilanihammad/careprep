import { describe, it, expect, vi, beforeEach } from "vitest";
import { validatePassword } from "../validators/password-policy.validator.js";
import { JwtService } from "../services/jwt.service.js";
import { AuthService } from "../services/auth.service.js";
import { loginSchema } from "../dtos/login.dto.js";
import { authorize, ROLE_HIERARCHY } from "../../../middleware/rbac.js";
import { UserRole } from "@careprep/db";
import type {
  IAuthRepository,
  IRefreshTokenRepository,
  UserWithFacilities,
} from "../interfaces/auth-repository.interface.js";
import type { ITokenDenylist } from "../interfaces/auth-service.interface.js";
import type { MfaService } from "../services/mfa.service.js";
import type { FastifyRequest, FastifyReply, HookHandlerDoneFunction } from "fastify";
import bcrypt from "bcryptjs";

// Suppress event bus emissions in tests
vi.mock("../events/event-bus.js", () => ({
  authEventBus: {
    emitAuthEvent: vi.fn(),
    on: vi.fn(),
    emit: vi.fn(),
  },
}));

vi.mock("../../../modules/auth/events/event-bus.js", () => ({
  authEventBus: {
    emitAuthEvent: vi.fn(),
    on: vi.fn(),
    emit: vi.fn(),
  },
}));

// ============================
// Password Policy Tests
// ============================
describe("Password Policy Validator", () => {
  it("rejects passwords shorter than 8 characters", () => {
    const result = validatePassword("short");
    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Password must be at least 8 characters");
  });

  it("accepts valid passwords of 8+ characters", () => {
    const result = validatePassword("secureP@ss99");
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("rejects common/breached passwords", () => {
    const result = validatePassword("password123");
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain("too common");
  });

  it("rejects passwords longer than 128 characters", () => {
    const result = validatePassword("a".repeat(129));
    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Password must be at most 128 characters");
  });
});

// ============================
// JWT Service Tests
// ============================
describe("JWT Service", () => {
  const secret = "test-secret-key-for-jwt-testing";
  let jwtService: JwtService;

  beforeEach(() => {
    jwtService = new JwtService({ secret });
  });

  it("signs and verifies access tokens with correct payload shape", () => {
    const payload = { sub: "user-123", role: "NURSE", fid: "facility-456" };
    const token = jwtService.signAccess(payload);
    const decoded = jwtService.verifyAccess(token);

    expect(decoded.sub).toBe(payload.sub);
    expect(decoded.role).toBe(payload.role);
    expect(decoded.fid).toBe(payload.fid);
    expect(typeof decoded.iat).toBe("number");
    expect(typeof decoded.exp).toBe("number");
    // Verify NO PII in payload
    expect(decoded).not.toHaveProperty("email");
    expect(decoded).not.toHaveProperty("name");
  });

  it("rejects expired tokens", async () => {
    const jwt = await import("jsonwebtoken");
    const expiredToken = jwt.default.sign(
      { sub: "user-123", role: "NURSE", fid: "fac-1" },
      secret,
      { expiresIn: "0s" },
    );

    // Small delay to ensure token is expired
    await new Promise((r) => setTimeout(r, 50));

    expect(() => jwtService.verifyAccess(expiredToken)).toThrow();
  });

  it("signs and verifies MFA tokens", () => {
    const token = jwtService.signMfaToken("user-789");
    const decoded = jwtService.verifyMfaToken(token);
    expect(decoded.sub).toBe("user-789");
  });

  it("rejects non-MFA tokens as MFA tokens", () => {
    const token = jwtService.signAccess({ sub: "user-1", role: "NURSE", fid: "fac-1" });
    expect(() => jwtService.verifyMfaToken(token)).toThrow("Invalid MFA token");
  });

  it("generates unique refresh tokens", () => {
    const t1 = jwtService.generateRefreshToken();
    const t2 = jwtService.generateRefreshToken();
    expect(t1).not.toBe(t2);
    expect(typeof t1).toBe("string");
  });
});

// ============================
// Auth Service Tests
// ============================
describe("Auth Service", () => {
  const jwtSecret = "test-secret-key-for-jwt-testing";
  let authService: AuthService;
  let mockAuthRepo: IAuthRepository;
  let mockRefreshRepo: IRefreshTokenRepository;
  let mockDenylist: ITokenDenylist;
  let jwtService: JwtService;

  const mockUser: UserWithFacilities = {
    id: "user-001",
    email: "nurse@test.com",
    name: "Test Nurse",
    role: UserRole.NURSE,
    passwordHash: "", // set per test
    mfaSecret: null,
    backupCodes: [],
    externalUserId: null,
    mfaEnabled: false,
    lastLogin: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    userFacilities: [
      {
        id: "uf-1",
        userId: "user-001",
        facilityId: "fac-001",
        assignedAt: new Date(),
        facility: { id: "fac-001", name: "Test Facility" },
      },
    ],
  };

  beforeEach(async () => {
    const hashed = await bcrypt.hash("correctPassword1", 10);

    mockAuthRepo = {
      findUserByEmail: vi.fn().mockResolvedValue({ ...mockUser, passwordHash: hashed }),
      findUserById: vi.fn().mockResolvedValue({ ...mockUser, passwordHash: hashed }),
      updateLastLogin: vi.fn().mockResolvedValue(undefined),
      saveMfaSecret: vi.fn().mockResolvedValue(undefined),
      enableMfa: vi.fn().mockResolvedValue(undefined),
      consumeBackupCode: vi.fn().mockResolvedValue(false),
      resetMfa: vi.fn().mockResolvedValue(undefined),
    };

    mockRefreshRepo = {
      create: vi.fn().mockResolvedValue(undefined),
      findByToken: vi.fn().mockResolvedValue(null),
      revoke: vi.fn().mockResolvedValue(undefined),
      revokeAllForUser: vi.fn().mockResolvedValue(undefined),
    };

    mockDenylist = {
      add: vi.fn().mockResolvedValue(undefined),
      has: vi.fn().mockResolvedValue(false),
    };

    jwtService = new JwtService({ secret: jwtSecret });
    const mockMfaService = {} as MfaService;
    authService = new AuthService(
      mockAuthRepo,
      mockRefreshRepo,
      jwtService,
      mockMfaService,
      mockDenylist,
    );
  });

  it("successful login returns tokens", async () => {
    const result = await authService.login("nurse@test.com", "correctPassword1", "fac-001");

    expect(result.requiresMfa).toBe(false);
    if (!result.requiresMfa) {
      expect(result.tokens.accessToken).toBeDefined();
      expect(result.tokens.refreshToken).toBeDefined();
      expect(typeof result.tokens.accessToken).toBe("string");
    }
    expect(mockAuthRepo.updateLastLogin).toHaveBeenCalledWith("user-001");
    expect(mockRefreshRepo.create).toHaveBeenCalled();
  });

  it("accepts the demo facility short code alias", async () => {
    const hashed = await bcrypt.hash("correctPassword1", 10);

    vi.mocked(mockAuthRepo.findUserByEmail).mockResolvedValue({
      ...mockUser,
      passwordHash: hashed,
      userFacilities: [
        {
          id: "uf-demo",
          userId: "user-001",
          facilityId: "00000000-0000-4000-a000-000000000001",
          assignedAt: new Date(),
          facility: { id: "00000000-0000-4000-a000-000000000001", name: "Sunrise Senior Living" },
        },
      ],
    });

    const result = await authService.login("nurse@test.com", "correctPassword1", "1234");

    expect(result.requiresMfa).toBe(false);
    if (!result.requiresMfa) {
      const payload = jwtService.verifyAccess(result.tokens.accessToken);
      expect(payload.fid).toBe("00000000-0000-4000-a000-000000000001");
    }
  });

  it("wrong password returns error", async () => {
    await expect(authService.login("nurse@test.com", "wrongPassword!", "fac-001")).rejects.toThrow(
      "Invalid email or password",
    );
  });

  it("non-existent user returns error", async () => {
    vi.mocked(mockAuthRepo.findUserByEmail).mockResolvedValue(null);

    await expect(authService.login("nobody@test.com", "password123", "fac-001")).rejects.toThrow(
      "Invalid email or password",
    );
  });

  it("user without facility access is rejected", async () => {
    await expect(
      authService.login("nurse@test.com", "correctPassword1", "other-facility"),
    ).rejects.toThrow("No access to specified facility");
  });
});

describe("loginSchema", () => {
  it("accepts a short facility code", () => {
    const result = loginSchema.safeParse({
      email: "nurse@test.com",
      password: "correctPassword1",
      facilityId: "1234",
    });

    expect(result.success).toBe(true);
  });
});

// ============================
// RBAC Middleware Tests
// ============================
describe("RBAC Middleware", () => {
  function createMockRequest(
    role: string,
    fid: string,
    params?: Record<string, string>,
  ): FastifyRequest {
    return {
      user: { sub: "user-1", role, fid, iat: 0, exp: 0 },
      params: params ?? {},
      query: {},
      body: {},
    } as unknown as FastifyRequest;
  }

  it("allows user with sufficient role", () => {
    const handler = authorize([UserRole.NURSE]);
    const req = createMockRequest(UserRole.CHARGE_NURSE, "fac-1");
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith();
  });

  it("blocks user with insufficient role", () => {
    const handler = authorize([UserRole.FACILITY_ADMIN]);
    const req = createMockRequest(UserRole.NURSE, "fac-1");
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
  });

  it("blocks access to wrong facility (returns 403)", () => {
    const handler = authorize([UserRole.NURSE]);
    const req = createMockRequest(UserRole.NURSE, "fac-1", { facilityId: "fac-OTHER" });
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
  });

  it("SUPER_ADMIN bypasses facility check", () => {
    const handler = authorize([UserRole.NURSE]);
    const req = createMockRequest(UserRole.SUPER_ADMIN, "fac-1", { facilityId: "fac-OTHER" });
    const done = vi.fn();

    handler(req, {} as FastifyReply, done as unknown as HookHandlerDoneFunction);
    expect(done).toHaveBeenCalledWith();
  });

  it("role hierarchy values are correct", () => {
    expect(ROLE_HIERARCHY[UserRole.NURSE]).toBe(1);
    expect(ROLE_HIERARCHY[UserRole.CHARGE_NURSE]).toBe(2);
    expect(ROLE_HIERARCHY[UserRole.FACILITY_ADMIN]).toBe(3);
    expect(ROLE_HIERARCHY[UserRole.SUPER_ADMIN]).toBe(4);
  });
});
