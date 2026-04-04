import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@careprep/db";
import { UserRepository } from "./repositories/user.repository.js";
import { RefreshTokenRepository } from "./repositories/refresh-token.repository.js";
import { DeviceTrustRepository } from "./repositories/device-trust.repository.js";
import { JwtService } from "./services/jwt.service.js";
import { MfaService } from "./services/mfa.service.js";
import { AuthService } from "./services/auth.service.js";
import { AuthController } from "./auth.controller.js";
import { buildAuthRoutes } from "./auth.routes.js";
import { buildAuthenticatePlugin } from "../../plugins/authenticate.js";
import { authRateLimit } from "../../plugins/rate-limit.js";
import { InMemoryTokenDenylist, RedisTokenDenylist } from "../../plugins/token-denylist.js";
import type { ITokenDenylist } from "./interfaces/auth-service.interface.js";

export const authModule: FastifyPluginAsync = async (app) => {
  // --- DI Wiring ---
  if (process.env.NODE_ENV === "production" && !process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET required in production");
  }
  const jwtSecret = process.env.JWT_SECRET ?? "dev-secret-change-me";

  // Token denylist: use Redis if REDIS_URL is set, else in-memory
  let tokenDenylist: ITokenDenylist;
  if (process.env.REDIS_URL) {
    const { default: Redis } = await import("ioredis");
    const redis = new Redis(process.env.REDIS_URL);
    tokenDenylist = new RedisTokenDenylist(
      redis as unknown as {
        set: (...args: unknown[]) => Promise<unknown>;
        get: (key: string) => Promise<string | null>;
      },
    );
  } else {
    tokenDenylist = new InMemoryTokenDenylist();
  }

  // Repositories (ONLY place with Prisma queries)
  const userRepo = new UserRepository(prisma);
  const refreshTokenRepo = new RefreshTokenRepository(prisma);
  const deviceTrustRepo = new DeviceTrustRepository(prisma);

  // Services
  const jwtService = new JwtService({
    secret: jwtSecret,
    accessExpiry: process.env.JWT_ACCESS_EXPIRY,
    mfaTokenExpiry: process.env.JWT_MFA_TOKEN_EXPIRY,
  });
  const mfaService = new MfaService(userRepo);
  const authService = new AuthService(
    userRepo,
    refreshTokenRepo,
    jwtService,
    mfaService,
    tokenDenylist,
    deviceTrustRepo,
    {
      refreshTokenTtlMs: process.env.REFRESH_TOKEN_TTL_MS
        ? parseInt(process.env.REFRESH_TOKEN_TTL_MS, 10)
        : undefined,
      saltRounds: process.env.BCRYPT_SALT_ROUNDS
        ? parseInt(process.env.BCRYPT_SALT_ROUNDS, 10)
        : undefined,
    },
  );

  // Controller
  const controller = new AuthController(authService, mfaService);

  // Authenticate plugin (reusable for other modules)
  const authenticatePlugin = buildAuthenticatePlugin(jwtService, tokenDenylist);

  // Rate limiting on auth routes
  await app.register(authRateLimit);

  // Routes
  await app.register(buildAuthRoutes(controller, authenticatePlugin));
};
