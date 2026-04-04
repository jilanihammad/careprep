import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export { PrismaClient };
export { Prisma } from "@prisma/client";

// Re-export all generated model types
export type {
  Organization,
  User,
  UserFacility,
  Patient,
  ComplaintCategory,
  Session,
  QuestionBankItem,
  AuditLog,
  Subscription,
  RefreshToken,
  DeviceTrust,
} from "@prisma/client";

// Re-export enums
export {
  UserRole,
  PatientStatus,
  SessionMode,
  SessionPriority,
  SessionStatus,
  SubscriptionTier,
  AnswerType,
  ReviewStatus,
} from "@prisma/client";

// Middleware / extensions
export { tenantScopeExtension } from "./middleware/tenant-scope.js";
export { jsonbValidationExtension } from "./middleware/jsonb-validation.js";
