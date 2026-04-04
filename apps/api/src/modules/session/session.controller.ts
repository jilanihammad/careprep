import type { FastifyRequest, FastifyReply } from "fastify";
import { ValidationError } from "@careprep/shared";
import type { ISessionService } from "./interfaces/session-service.interface.js";
import { createSessionSchema } from "./dtos/create-session.dto.js";
import { selectComplaintSchema } from "./dtos/select-complaint.dto.js";
import { generateChecklistSchema } from "./dtos/generate-checklist.dto.js";
import { updateResponseSchema } from "./dtos/update-response.dto.js";

type SessionParams = { id: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(id: string, label: string): void {
  if (!UUID_RE.test(id)) {
    throw new ValidationError(`Invalid ${label} format — expected UUID`);
  }
}

export class SessionController {
  constructor(private readonly sessionService: ISessionService) {}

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

    await reply.status(201).send(session);
  }

  /** GET /sessions/:id */
  async getById(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as SessionParams;
    assertUuid(id, "session ID");
    const facilityId = request.user.fid;

    const session = await this.sessionService.getById(id, facilityId);
    await reply.send(session);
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
    await reply.send(session);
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
    await reply.send(session);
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
    await reply.send(session);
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
    await reply.send(session);
  }
}
