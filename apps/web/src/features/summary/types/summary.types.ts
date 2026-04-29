import type { SummaryOutput, SummaryCommunicationDraft } from "@careprep/shared";

export type {
  SummaryOutput,
  SummaryCommunicationDraft,
  SummaryCommunicationSegment,
  SummaryContentSource,
} from "@careprep/shared";

export interface SummaryViewProps {
  summary: SummaryOutput;
  recommendation: string;
  onRecommendationChange: (value: string) => void;
  providerResponse?: string;
  onProviderResponseChange?: (value: string) => void;
  isSavingRecommendation: boolean;
  isSavingProviderResponse?: boolean;
  providerResponseError?: string | null;
  onRetryProviderResponse?: () => void;
  isGenerating: boolean;
  onGenerate: () => void;
}

export interface SummaryDraftPanelProps {
  draft: SummaryCommunicationDraft;
}

export interface NurseRecommendationProps {
  value: string;
  onChange: (value: string) => void;
  isSaving: boolean;
}
