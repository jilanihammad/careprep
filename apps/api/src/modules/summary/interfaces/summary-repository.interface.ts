import type { SummaryArtifact } from "../types/summary.types.js";

export interface SessionSummaryData {
  synthesisJson: SummaryArtifact | unknown | null;
  clinicianRecommendation: string | null;
  summaryText: string | null;
  handoffText: string | null;
}

export interface SaveSummaryData {
  sessionId: string;
  synthesis: SummaryArtifact;
  clinicianRecommendation: string | null;
  summaryText: string | null;
  handoffText: string | null;
}

export interface UpdateRecommendationData {
  sessionId: string;
  clinicianRecommendation: string | null;
}

export interface ISummaryRepository {
  getSession(sessionId: string): Promise<SessionSummaryData | null>;
  saveSummary(data: SaveSummaryData): Promise<void>;
  updateRecommendation(data: UpdateRecommendationData): Promise<void>;
}
