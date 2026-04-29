import type { SummaryArtifact } from "../types/summary.types.js";

export interface SessionSummaryData {
  synthesisJson: SummaryArtifact | unknown | null;
  clinicianRecommendation: string | null;
  providerResponseText?: string | null;
  providerResponseUpdatedAt?: Date | null;
  providerResponseUserId?: string | null;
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
  facilityId?: string;
  clinicianRecommendation: string | null;
}

export interface UpdateProviderResponseData {
  sessionId: string;
  facilityId: string;
  providerResponse: string | null;
  userId: string;
}

export interface ISummaryRepository {
  getSession(sessionId: string, facilityId?: string): Promise<SessionSummaryData | null>;
  saveSummary(data: SaveSummaryData): Promise<void>;
  updateRecommendation(data: UpdateRecommendationData): Promise<void>;
  updateProviderResponse?(data: UpdateProviderResponseData): Promise<number>;
}
