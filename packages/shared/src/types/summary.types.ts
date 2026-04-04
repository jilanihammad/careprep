/** Summary types shared between API and web. */

export interface SBARSection {
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
}

export interface SBARSummary {
  sbar: SBARSection;
  generatedAt: string;
  modelVersion: string;
}

export interface SummaryOutput {
  id: string;
  sessionId: string;
  patientId: string;
  sbar: SBARSection;
  nurseRecommendation: string;
  generatedAt: string;
  status: "draft" | "final";
  createdAt: string;
  updatedAt: string;
}
