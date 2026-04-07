import type { FastifyRequest, FastifyReply } from "fastify";
import { ValidationError, resolveStatusAlias, mapQuestionType } from "@careprep/shared";
import type { Session as SharedSession } from "@careprep/shared";
import type { ISessionService } from "./interfaces/session-service.interface.js";
import type { SessionOutput } from "./types/session.types.js";
import { createSessionSchema } from "./dtos/create-session.dto.js";
import { selectComplaintSchema } from "./dtos/select-complaint.dto.js";
import { generateChecklistSchema } from "./dtos/generate-checklist.dto.js";
import { updateResponseSchema } from "./dtos/update-response.dto.js";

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
  ) {}

  /** GET /sessions?patientId=...&status=active */
  async list(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const q = request.query as SessionListQuery;
    if (!q.patientId) {
      throw new ValidationError("patientId query parameter is required");
    }
    assertUuid(q.patientId, "patientId");

    const facilityId = request.user.fid;
    const statuses = q.status ? resolveStatusAlias(q.status) : undefined;

    const sessions = await this.sessionService.listByPatient(
      q.patientId,
      facilityId,
      statuses ? { statuses } : undefined,
    );

    await reply.send(sessions.map((s) => toSessionResponse(s)));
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

    const session = await this.sessionService.updateResponse(id, facilityId, {
      questionId: parsed.data.questionId,
      value: parsed.data.value,
      skipped: parsed.data.skipped,
    });
    await reply.send(toSessionResponse(session));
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
          sections: output.checklist.sections.map((s) => ({
            id: s.id,
            title: s.title,
            questions: s.questions.map((q) => ({
              id: q.id,
              text: q.text,
              type: mapQuestionType(q.type),
              required: q.required,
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
    version: output.version,
    createdAt: output.createdAt.toISOString(),
    updatedAt: output.updatedAt.toISOString(),
    completedAt: output.completedAt?.toISOString() ?? null,
    patientName,
    patientRoom: patientInfo?.room || undefined,
    patientMrn: patientInfo?.mrn || undefined,
  };
}
