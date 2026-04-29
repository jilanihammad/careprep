import type { FastifyRequest, FastifyReply } from "fastify";
import { ValidationError, resolveStatusAlias, mapQuestionType } from "@careprep/shared";
import type { Session as SharedSession } from "@careprep/shared";
import type { ISessionService } from "./interfaces/session-service.interface.js";
import type { SessionOutput } from "./types/session.types.js";
import { createSessionSchema } from "./dtos/create-session.dto.js";
import { selectComplaintSchema } from "./dtos/select-complaint.dto.js";
import { generateChecklistSchema } from "./dtos/generate-checklist.dto.js";
import { updateResponseSchema } from "./dtos/update-response.dto.js";
import { extractResponsesSchema } from "./dtos/extract-responses.dto.js";
import type { ChecklistExtractionService } from "./services/checklist-extraction.service.js";

type SessionParams = { id: string };
type SessionListQuery = { patientId?: string; status?: string };

export interface PatientInfoLookup {
  getPatientInfo(
    patientId: string,
    facilityId: string,
  ): Promise<{ name: string; room: string; mrn: string } | null>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(id: string, label: string): void {
  if (!UUID_RE.test(id)) {
    throw new ValidationError(`Invalid ${label} format — expected UUID`);
  }
}

export class SessionController {
  constructor(
    private readonly sessionService: ISessionService,
    private readonly patientLookup: PatientInfoLookup | null = null,
    private readonly extractionService: ChecklistExtractionService | null = null,
  ) {}

  /** GET /sessions?patientId=...&status=active (patientId optional — omit for facility-wide) */
  async list(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const q = request.query as SessionListQuery;
    const facilityId = request.user.fid;
    const statuses = q.status ? resolveStatusAlias(q.status) : undefined;

    let sessions: SessionOutput[];
    if (q.patientId) {
      assertUuid(q.patientId, "patientId");
      sessions = await this.sessionService.listByPatient(
        q.patientId,
        facilityId,
        statuses ? { statuses } : undefined,
      );
    } else {
      sessions = await this.sessionService.listByFacility(
        facilityId,
        statuses ? { statuses } : undefined,
      );
    }

    // Batch-load patient info for enrichment
    const patientInfoMap = new Map<string, { name: string; room: string; mrn: string }>();
    if (this.patientLookup) {
      const uniquePatientIds = [...new Set(sessions.map((s) => s.patientId))];
      await Promise.all(
        uniquePatientIds.map(async (pid) => {
          const info = await this.patientLookup!.getPatientInfo(pid, facilityId);
          if (info) patientInfoMap.set(pid, info);
        }),
      );
    }

    await reply.send(
      sessions.map((s) => toSessionResponse(s, patientInfoMap.get(s.patientId))),
    );
  }

  /** POST /sessions */
  async create(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const parsed = createSessionSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ValidationError("Invalid session data", parsed.error.flatten());
    }

    const session = await this.sessionService.create({
      userId: request.user.sub,
      facilityId: request.user.fid,
      patientId: parsed.data.patientId,
      chiefComplaintText: parsed.data.chiefComplaintText,
      mode: parsed.data.mode,
      priority: parsed.data.priority,
      idempotencyKey: parsed.data.idempotencyKey,
    });

    await reply.status(201).send(toSessionResponse(session));
  }

  /** GET /sessions/:id */
  async getById(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    assertUuid(id, "session ID");
    const facilityId = request.user.fid;

    const session = await this.sessionService.getById(id, facilityId);
    const patientInfo = this.patientLookup
      ? await this.patientLookup.getPatientInfo(session.patientId, facilityId)
      : null;
    await reply.send(toSessionResponse(session, patientInfo));
  }

  /** PATCH /sessions/:id */
  async updateStatus(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    assertUuid(id, "session ID");
    const facilityId = request.user.fid;
    const body = request.body as { status?: string };

    if (!body.status) {
      throw new ValidationError("Status is required");
    }

    const session = await this.sessionService.updateStatus(id, facilityId, body.status);
    await reply.send(toSessionResponse(session));
  }

  /** POST /sessions/:id/select-complaint */
  async selectComplaint(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    assertUuid(id, "session ID");
    const facilityId = request.user.fid;

    const parsed = selectComplaintSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ValidationError("Invalid complaint data", parsed.error.flatten());
    }

    const session = await this.sessionService.selectComplaint(id, facilityId, parsed.data);
    await reply.send(toSessionResponse(session));
  }

  /** POST /sessions/:id/generate-checklist */
  async generateChecklist(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    assertUuid(id, "session ID");
    const facilityId = request.user.fid;

    const parsed = generateChecklistSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ValidationError("Invalid checklist request", parsed.error.flatten());
    }

    const session = await this.sessionService.generateChecklist(
      id,
      facilityId,
      parsed.data.idempotencyKey,
    );
    await reply.send(toSessionResponse(session));
  }

  /** POST /sessions/:id/responses */
  async updateResponse(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    assertUuid(id, "session ID");
    const facilityId = request.user.fid;

    const parsed = updateResponseSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ValidationError("Invalid response data", parsed.error.flatten());
    }

    const session =
      "answers" in parsed.data
        ? await this.sessionService.updateResponse(id, facilityId, {
            responses: parsed.data.answers as Record<
              string,
              { value: unknown; answeredAt: string; skipped?: boolean }
            >,
          })
        : await this.sessionService.updateResponse(id, facilityId, {
            questionId: parsed.data.questionId,
            value: parsed.data.value,
            skipped: parsed.data.skipped,
          });
    await reply.send(toSessionResponse(session));
  }

  /** POST /sessions/:id/extract-responses */
  async extractResponses(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    if (!this.extractionService) {
      throw new ValidationError("Checklist extraction is not available");
    }
    const { id } = request.params as SessionParams;
    assertUuid(id, "session ID");
    const facilityId = request.user.fid;

    const parsed = extractResponsesSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      throw new ValidationError("Invalid dictated note", parsed.error.flatten());
    }

    const result = await this.extractionService.extract({
      sessionId: id,
      facilityId,
      transcript: parsed.data.transcript,
      timezone: parsed.data.timezone,
      checklistGeneratedAt: parsed.data.checklistGeneratedAt,
    });
    await reply.send(result);
  }
}

/**
 * Maps internal SessionOutput to the shared Session contract.
 * Converts dates to ISO strings, maps checklist question types to frontend enum.
 */
function toSessionResponse(
  output: SessionOutput,
  patientInfo?: { name: string; room: string; mrn: string } | null,
): SharedSession {
  const rawName = patientInfo?.name?.replace(/^enc:/, "") ?? "";
  const nameParts = rawName.includes("_") ? rawName.split("_") : rawName.split(" ");
  const patientName = nameParts.filter(Boolean).join(" ") || undefined;

  return {
    id: output.id,
    patientId: output.patientId,
    facilityId: output.facilityId,
    userId: output.userId,
    complaintCategoryId: output.complaintCategoryId,
    chiefComplaintText: output.chiefComplaintText,
    status: output.status,
    mode: output.mode,
    priority: output.priority,
    checklist: output.checklist
      ? {
          version: output.checklist.schema_version,
          source: output.checklist.source,
          generatedAt: output.checklist.generatedAt,
          runtime: output.checklist.runtime,
          sections: output.checklist.sections.map((s) => ({
            id: s.id,
            title: s.title,
            description: s.description,
            provenanceKind: s.provenanceKind,
            collapsedByDefault: s.collapsedByDefault,
            questions: s.questions.map((q) => ({
              id: q.id,
              text: q.text,
              type: mapQuestionType(q.type),
              required: q.required,
              source: q.source,
              provenance: q.provenance,
              options: q.options,
            })),
          })),
        }
      : null,
    responses: output.responses
      ? { version: output.responses.schema_version, answers: output.responses.answers }
      : null,
    readiness: output.readiness as SharedSession["readiness"],
    summaryText: output.summaryText,
    handoffText: output.handoffText,
    isEmergency: output.isEmergency,
    version: output.version,
    createdAt: output.createdAt.toISOString(),
    updatedAt: output.updatedAt.toISOString(),
    completedAt: output.completedAt?.toISOString() ?? null,
    patientName,
    patientRoom: patientInfo?.room || undefined,
    patientMrn: patientInfo?.mrn || undefined,
  };
}
