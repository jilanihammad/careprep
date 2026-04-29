import type { PrismaClient } from "@careprep/db";
import type {
  ISummaryRepository,
  SaveSummaryData,
  SessionSummaryData,
  UpdateRecommendationData,
  UpdateProviderResponseData,
} from "../interfaces/summary-repository.interface.js";

export class SummaryRepository implements ISummaryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getSession(sessionId: string, facilityId?: string): Promise<SessionSummaryData | null> {
    return this.prisma.session.findFirst({
      where: { id: sessionId, facilityId },
      select: {
        synthesisJson: true,
        clinicianRecommendation: true,
        providerResponseText: true,
        providerResponseUpdatedAt: true,
        providerResponseUserId: true,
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
    await this.prisma.session.updateMany({
      where: { id: data.sessionId, facilityId: data.facilityId },
      data: {
        clinicianRecommendation: data.clinicianRecommendation,
      },
    });
  }

  async updateProviderResponse(data: UpdateProviderResponseData): Promise<number> {
    const result = await this.prisma.session.updateMany({
      where: { id: data.sessionId, facilityId: data.facilityId },
      data: {
        providerResponseText: data.providerResponse,
        providerResponseUpdatedAt: data.providerResponse ? new Date() : null,
        providerResponseUserId: data.providerResponse ? data.userId : null,
      },
    });
    return result.count;
  }
}
