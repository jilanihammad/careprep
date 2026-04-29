/**
 * DTO for generate-summary request validation.
 */

import { z } from "zod";

export const generateSummarySchema = z.object({
  nurseRecommendation: z.string().max(500).optional(),
});

export type GenerateSummaryDto = z.infer<typeof generateSummarySchema>;

export const updateRecommendationSchema = z.object({
  nurseRecommendation: z.string().max(500),
});

export type UpdateRecommendationDto = z.infer<typeof updateRecommendationSchema>;

export const updateProviderResponseSchema = z.object({
  providerResponse: z.string().max(2000),
});

export type UpdateProviderResponseDto = z.infer<typeof updateProviderResponseSchema>;
