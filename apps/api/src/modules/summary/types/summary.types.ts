/**
 * Summary module types — lifecycle, SBAR sections, and output shapes.
 */

export type SummaryStatus = "NONE" | "GENERATING" | "READY" | "STALE";

export type SbarSection = "situation" | "background" | "assessment" | "recommendation";

export const SBAR_SECTIONS: readonly SbarSection[] = [
  "situation",
  "background",
  "assessment",
  "recommendation",
] as const;

export const SBAR_MAX_CHARS = 800;

/** LLM provider metadata attached to each generated summary (AC13). */
export interface ProviderMetadata {
  provider?: string;
  model: string;
  tokens: number;
  promptTokens?: number;
  completionTokens?: number;
  promptId?: string;
  promptVersion?: number;
  latencyMs: number;
  fallbackUsed: boolean;
  fallbackReason?: string | null;
  providerState?: string;
  generatedAt?: string;
}

export interface SummaryOutput {
  sessionId: string;
  status: SummaryStatus;
  summaryText: string | null;
  handoffText: string | null;
  version: number;
  generatedAt: string | null;
  providerMetadata?: ProviderMetadata;
}

export interface SbarHandoff {
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
}

export interface GenerateSummaryInput {
  sessionId: string;
  userId: string;
  nurseRecommendation?: string;
}
