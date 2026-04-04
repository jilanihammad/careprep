/**
 * Summary repository — persists summaryText and handoffText on Session.
 * Appends version to responsesJson for audit trail.
 */

import type { PrismaClient } from "@careprep/db";
import type {
  ISummaryRepository,
  SessionSummaryData,
} from "../interfaces/summary-repository.interface.js";

export class SummaryRepository implements ISummaryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getSession(sessionId: string): Promise<SessionSummaryData | null> {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      select: {
        summaryText: true,
        handoffText: true,
        responsesJson: true,
        status: true,
      },
    });
    return session;
  }

  async saveSummary(
    sessionId: string,
    summaryText: string,
    handoffText: string,
    version: number,
    providerMetadata?: unknown,
  ): Promise<void> {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      select: { responsesJson: true },
    });

    // Append version marker and provider metadata to responses for audit trail
    const responses = (session?.responsesJson as Record<string, unknown>) ?? {};
    const summaryVersions = (responses._summaryVersions as number[]) ?? [];
    summaryVersions.push(version);

    await this.prisma.session.update({
      where: { id: sessionId },
      data: {
        summaryText,
        handoffText,
        responsesJson: {
          ...responses,
          _summaryVersions: summaryVersions,
          ...(providerMetadata ? { _providerMetadata: providerMetadata } : {}),
        },
      },
    });
  }

  async updateStatus(_sessionId: string, _status: string): Promise<void> {
    // Status is tracked in-memory by the service; session table uses SessionStatus enum.
    // This is a no-op for now — status lifecycle is managed by SummaryService.
  }
}
