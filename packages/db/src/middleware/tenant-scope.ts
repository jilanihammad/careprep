import { Prisma } from "@prisma/client";

/**
 * Tenant-scoped models that require facilityId filtering.
 * All queries on these models are automatically scoped to the
 * facilityId provided via the Prisma client extension context.
 *
 * Usage:
 *   const xprisma = prisma.$extends(tenantScopeExtension("facility-uuid"));
 *   const patients = await xprisma.patient.findMany(); // auto-filtered
 */
const TENANT_SCOPED_MODELS = new Set(["Patient", "Session", "QuestionBankItem"]);

type TenantScopedAction =
  | "findFirst"
  | "findMany"
  | "findUnique"
  | "update"
  | "updateMany"
  | "delete"
  | "deleteMany";

const SCOPED_ACTIONS = new Set<TenantScopedAction>([
  "findFirst",
  "findMany",
  "findUnique",
  "update",
  "updateMany",
  "delete",
  "deleteMany",
]);

/**
 * Creates a Prisma client extension that automatically appends
 * a facilityId filter to all tenant-scoped model operations.
 *
 * Downstream services should create an extended client per-request:
 *
 * ```ts
 * // In your request handler / middleware:
 * const facilityId = req.user.facilityId;
 * const scopedDb = prisma.$extends(tenantScopeExtension(facilityId));
 * // All subsequent queries on Patient, Session, QuestionBankItem
 * // are automatically filtered to this facility.
 * ```
 */
export function tenantScopeExtension(facilityId: string) {
  return Prisma.defineExtension({
    name: "tenant-scope",
    query: {
      $allOperations({ model, operation, args, query }) {
        if (!model || !TENANT_SCOPED_MODELS.has(model)) {
          return query(args);
        }

        if (!SCOPED_ACTIONS.has(operation as TenantScopedAction)) {
          return query(args);
        }

        const where = (args as { where?: Record<string, unknown> }).where ?? {};
        (args as { where: Record<string, unknown> }).where = {
          ...where,
          facilityId,
        };

        return query(args);
      },
    },
  });
}
