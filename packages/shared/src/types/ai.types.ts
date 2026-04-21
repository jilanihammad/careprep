export type AiArtifactType =
  | "checklist_augmentation"
  | "clinical_synthesis"
  | "sbar"
  | "message_draft"
  | "chart_note_draft";

export type AiProviderState = "available" | "unavailable" | "disabled";

export type AiFallbackReason =
  | "timeout"
  | "provider_error"
  | "validation_failure"
  | "disabled"
  | "safety"
  | "circuit_open"
  | "deterministic_only"
  | "deterministic_fallback"
  | "invalid_response"
  | "missing_api_key"
  | "invalid_api_key"
  | "legacy_migration";

export type AiOutcome = "success" | "fallback" | "disabled" | "blocked" | "error";

export interface AiRuntimeMetadata {
  artifactType: AiArtifactType;
  provider: string | null;
  model: string | null;
  promptId: string | null;
  promptVersion: number | null;
  latencyMs: number | null;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  fallbackUsed: boolean;
  fallbackReason: AiFallbackReason | null;
  cacheHit: boolean;
  outcome: AiOutcome;
  generatedAt: string | null;
  providerState: AiProviderState | null;
}
