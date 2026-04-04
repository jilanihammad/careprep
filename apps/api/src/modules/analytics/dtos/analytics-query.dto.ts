import { z } from "zod";

export const analyticsQuerySchema = z.object({
  granularity: z.enum(["hour", "day", "week", "month"]).default("day"),
  from: z
    .string()
    .datetime({ message: "Invalid ISO date for 'from'" })
    .transform((s) => new Date(s)),
  to: z
    .string()
    .datetime({ message: "Invalid ISO date for 'to'" })
    .transform((s) => new Date(s)),
  shift: z.enum(["day", "night", "all"]).default("all"),
  complaint_category_id: z.string().uuid().optional(),
  nurse_id: z.string().uuid().optional(),
});

export type AnalyticsQueryDto = z.infer<typeof analyticsQuerySchema>;
