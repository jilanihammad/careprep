import type { PrismaClient } from "@careprep/db";
import type {
  ISummaryRepository,
  SaveSummaryData,
  SessionSummaryData,
  UpdateRecommendationData,
} from "../interfaces/summary-repository.interface.js";

export class SummaryRepository implements ISummaryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getSession(sessionId: string): Promise<SessionSummaryData | null> {
    return this.prisma.session.findUnique({
      where: { id: sessionId },
      select: {
        synthesisJson: true,
        clinicianRecommendation: true,
        summaryText: true,
        handoffText: true,
      },
    });
  }

  async saveSummary(data: SaveSummaryData): Promise<void> {
    await this.prisma.session.update({
      where: { id: data.sessionId },
      data: {
        synthesisJson: data.synthesis,
        clinicianRecommendation: data.clinicianRecommendation,
        summaryText: data.summaryText,
        handoffText: data.handoffText,
      },
    });
  }

  async updateRecommendation(data: UpdateRecommendationData): Promise<void> {
    await this.prisma.session.update({
      where: { id: data.sessionId },
      data: {
        clinicianRecommendation: data.clinicianRecommendation,
      },
    });
  }
}
