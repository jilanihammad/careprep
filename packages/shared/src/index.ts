export { validateEnv } from "./env.js";
export type { Env } from "./env.js";

export {
  AppError,
  NotFoundError,
  UnauthorizedError,
  ForbiddenError,
  ValidationError,
  ConflictError,
} from "./errors.js";
export type { ApiError } from "./errors.js";

export {
  guardrailStateSchema,
  checklistSchema,
  responsesSchema,
  readinessSchema,
  organizationSettingsSchema,
  providerMetadataSchema,
  summaryArtifactSchema,
} from "./schemas/index.js";
export type {
  Checklist,
  Responses,
  Readiness,
  OrganizationSettings,
  ProviderMetadata,
  SummaryArtifact,
} from "./schemas/index.js";

// Domain types
export type { Patient, PatientListItem } from "./types/patient.types.js";
export type {
  AiArtifactType,
  AiProviderState,
  AiFallbackReason,
  AiOutcome,
  AiRuntimeMetadata,
} from "./types/ai.types.js";
export { mapQuestionType, resolveStatusAlias } from "./types/session.types.js";
export type {
  GuardrailState,
  AnswerType,
  ChecklistQuestionProvenanceKind,
  ChecklistQuestionProvenance,
  ChecklistRuntimeMetadata,
  ChecklistQuestion,
  ChecklistSection,
  ChecklistItem,
  ResponseValue,
  SessionResponses,
  GuardrailStatus,
  GuardrailFinding,
  GuardrailProceedState,
  GuardrailOverrideInfo,
  GuardrailEmergencyInfo,
  ReadinessSeverity,
  ReadinessFlag,
  ReadinessState,
  Session,
  SessionStatus,
  SessionStatusAlias,
  ChecklistExtractionReviewStatus,
  ChecklistExtractionSuggestion,
  ChecklistExtractionResult,
} from "./types/session.types.js";
export type {
  SummaryRouteState,
  SummaryContentSource,
  SummaryArtifactState,
  SummarySectionAvailabilityState,
  SummaryOmissionSeverity,
  SummaryFactItem,
  SummarySourceFacts,
  SummaryGuardrails,
  SummaryListItem,
  SummaryTextBlock,
  SummaryArtifactText,
  SummaryListBlock,
  SummaryMissingItem,
  SummaryMissingListBlock,
  SummaryClinicalSynthesis,
  SummaryCommunicationSegment,
  SummaryCommunicationDraft,
  SummaryCommunication,
  SummaryDerivedContext,
  SummaryChartContextGroup,
  SummaryChartContext,
  SummaryClinicianAuthored,
  SummaryArtifactProvenance,
  SummaryProvenance,
  SummaryLegacyViews,
  SBARSection,
  SBARSummary,
  SummaryOutput,
} from "./types/summary.types.js";
export type {
  FollowUpTask,
  FollowUpTaskStatus,
  FollowUpTaskSource,
  FollowUpTaskPriority,
  FollowUpTaskSuggestion,
  ShiftPriorityKind,
  ShiftPrioritySeverity,
  ShiftPriorityItem,
  ShiftPrioritiesResult,
  UnresolvedRiskDrilldownItem,
  UnresolvedRiskResult,
} from "./types/workflow.types.js";
