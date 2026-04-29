import { z } from "zod";

export const createTaskSchema = z.object({
  patientId: z.string().uuid(),
  sessionId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(1200).nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
  priority: z.enum(["ROUTINE", "URGENT"]).default("ROUTINE"),
  source: z
    .enum([
      "MANUAL",
      "MISSING_DATA_SUGGESTION",
      "PROVIDER_RESPONSE_SUGGESTION",
      "RECOMMENDATION_SUGGESTION",
      "AI_SUGGESTION",
    ])
    .default("MANUAL"),
  sourceDetail: z.string().trim().max(500).nullable().optional(),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  description: z.string().trim().max(1200).nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
  priority: z.enum(["ROUTINE", "URGENT"]).optional(),
  status: z.enum(["OPEN", "COMPLETED", "CANCELED"]).optional(),
});

export const cancelTaskSchema = z.object({
  reason: z.string().trim().max(500).nullable().optional(),
});

export const taskListQuerySchema = z.object({
  status: z.enum(["OPEN", "COMPLETED", "CANCELED"]).optional(),
  patientId: z.string().uuid().optional(),
  sessionId: z.string().uuid().optional(),
  dueBefore: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
