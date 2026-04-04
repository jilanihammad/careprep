export type { SBARSection, SBARSummary, SummaryOutput } from "@careprep/shared";

export interface SummaryViewProps {
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
  nurseRecommendation: string;
  generatedAt: string;
  status: "draft" | "final";
}

export interface SbarHandoffProps {
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
}

export interface NurseRecommendationProps {
  value: string;
  onChange: (value: string) => void;
}
