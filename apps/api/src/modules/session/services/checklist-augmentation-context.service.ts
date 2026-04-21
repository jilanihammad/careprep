import type { PrismaClient } from "@careprep/db";
import type { ChecklistGenerationInput } from "../types/checklist.types.js";
import type { ChecklistAugmentationInput, ComplaintCategory } from "../../llm/types/llm.types.js";

const RECENT_SESSION_LIMIT = 3;

type GuardrailProjection = ChecklistAugmentationInput["guardrails"];

export class ChecklistAugmentationContextService {
  constructor(private readonly prisma: PrismaClient) {}

  async build(input: ChecklistGenerationInput): Promise<ChecklistAugmentationInput> {
    const [session, recentSessions] = await Promise.all([
      this.prisma.session.findUnique({
        where: { id: input.sessionId },
        select: {
          readinessJson: true,
          patient: {
            select: {
              dobEncrypted: true,
              allergiesEncrypted: true,
              codeStatusEncrypted: true,
            },
          },
        },
      }),
      this.prisma.session.findMany({
        where: {
          facilityId: input.facilityId,
          patientId: input.patientId,
          id: { not: input.sessionId },
          status: { not: "ABANDONED" },
        },
        orderBy: { createdAt: "desc" },
        take: RECENT_SESSION_LIMIT,
        select: {
          createdAt: true,
          chiefComplaintText: true,
          priority: true,
          status: true,
          complaintCategory: {
            select: {
              code: true,
            },
          },
        },
      }),
    ]);

    return {
      chiefComplaint: input.chiefComplaintText,
      category: toComplaintCategory(input.complaintCategory),
      mode: input.mode as ChecklistAugmentationInput["mode"],
      priority: input.priority as ChecklistAugmentationInput["priority"],
      patient: {
        ageBand: toAgeBand(session?.patient?.dobEncrypted ?? null),
        codeStatus: cleanPhiString(session?.patient?.codeStatusEncrypted ?? null),
        allergiesSummary: cleanPhiString(session?.patient?.allergiesEncrypted ?? null),
      },
      guardrails: this.buildGuardrailProjection(session?.readinessJson),
      recentSessions: recentSessions.map((item) => ({
        occurredAt: item.createdAt.toISOString(),
        complaint: item.chiefComplaintText,
        category: item.complaintCategory.code,
        priority: item.priority,
        status: item.status,
      })),
    };
  }

  private buildGuardrailProjection(readinessJson: unknown): GuardrailProjection {
    if (!readinessJson || typeof readinessJson !== "object") {
      return { status: "READY", blockers: [], warnings: [] };
    }

    const raw = readinessJson as {
      status?: GuardrailProjection["status"];
      blockers?: Array<{ code?: string; message?: string }>;
      warnings?: Array<{ code?: string; message?: string }>;
    };

    return {
      status: raw.status ?? "READY",
      blockers: (raw.blockers ?? [])
        .slice(0, 3)
        .map((item) => ({ code: item.code ?? "UNKNOWN", message: item.message ?? "Unknown blocker" })),
      warnings: (raw.warnings ?? [])
        .slice(0, 3)
        .map((item) => ({ code: item.code ?? "UNKNOWN", message: item.message ?? "Unknown warning" })),
    };
  }
}

function cleanPhiString(value: string | null): string | null {
  if (!value) return null;
  return value.replace(/^enc:/, "").trim() || null;
}

function toAgeBand(rawDob: string | null): string | null {
  const dob = cleanPhiString(rawDob);
  if (!dob) return null;

  const birthDate = new Date(dob);
  if (Number.isNaN(birthDate.getTime())) return null;

  const age = Math.floor((Date.now() - birthDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
  if (age < 65) return "under_65";
  if (age < 75) return "65_to_74";
  if (age < 85) return "75_to_84";
  return "85_plus";
}

function toComplaintCategory(category: string): ComplaintCategory {
  return (category === "GENERIC" ? "OTHER" : category) as ComplaintCategory;
}
