import { Prisma } from "@prisma/client";
import type { z } from "zod";
import {
  checklistSchema,
  responsesSchema,
  readinessSchema,
  organizationSettingsSchema,
  providerMetadataSchema,
  summaryArtifactSchema,
} from "@careprep/shared";

/**
 * Field-to-schema mapping for JSONB validation.
 * Maps "ModelName.fieldName" to its Zod schema.
 */
const JSONB_FIELD_SCHEMAS: Record<string, Record<string, z.ZodTypeAny>> = {
  Session: {
    checklistJson: checklistSchema,
    responsesJson: responsesSchema,
    readinessJson: readinessSchema,
    synthesisJson: summaryArtifactSchema,
    providerMetadata: providerMetadataSchema,
  },
  Organization: {
    settings: organizationSettingsSchema,
  },
};

/**
 * Validates JSONB fields against their Zod schemas before
 * create or update operations.
 *
 * Throws a descriptive error if validation fails, preventing
 * malformed JSON from reaching the database.
 */
export function jsonbValidationExtension() {
  return Prisma.defineExtension({
    name: "jsonb-validation",
    query: {
      $allOperations({ model, operation, args, query }) {
        if (!model) return query(args);

        const isWrite =
          operation === "create" ||
          operation === "update" ||
          operation === "createMany" ||
          operation === "updateMany" ||
          operation === "upsert";

        if (!isWrite) return query(args);

        const fieldSchemas = JSONB_FIELD_SCHEMAS[model];
        if (!fieldSchemas) return query(args);

        const data = extractData(operation, args);
        if (!data) return query(args);

        for (const [field, schema] of Object.entries(fieldSchemas)) {
          const value = (data as Record<string, unknown>)[field];
          if (value === undefined || value === null) continue;

          const result = schema.safeParse(value);
          if (!result.success) {
            const issues = result.error.issues
              .map(
                (issue: { path: (string | number)[]; message: string }) =>
                  `${issue.path.join(".")}: ${issue.message}`,
              )
              .join("; ");
            throw new Error(`JSONB validation failed for ${model}.${field}: ${issues}`);
          }
        }

        return query(args);
      },
    },
  });
}

/** Extracts the data payload from different write operations. */
function extractData(
  operation: string,
  args: Record<string, unknown>,
): Record<string, unknown> | null {
  if (operation === "upsert") {
    const upsertArgs = args as {
      create?: Record<string, unknown>;
      update?: Record<string, unknown>;
    };
    return upsertArgs.create ?? upsertArgs.update ?? null;
  }
  return (args as { data?: Record<string, unknown> }).data ?? null;
}
