import type { FastifyRequest, FastifyReply } from "fastify";
import { ValidationError, ForbiddenError } from "@careprep/shared";
import type { IPatientService } from "./interfaces/patient-service.interface.js";
import { createPatientSchema } from "./dtos/create-patient.dto.js";
import { updatePatientSchema } from "./dtos/update-patient.dto.js";
import { patientSearchSchema } from "./dtos/patient-search.dto.js";
import { bulkCreateSchema } from "./dtos/bulk-create-patient.dto.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type FacilityParams = { facilityId: string };
type PatientParams = { id: string };
type CursorQuery = { cursor?: string; limit?: string; includeAll?: string };
type ContextQuery = { complaintCategory?: string };

export class PatientController {
  constructor(private readonly patientService: IPatientService) {}

  /** GET /facilities/:facilityId/patients */
  async list(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { facilityId } = request.params as FacilityParams;
    assertFacilityAccess(request, facilityId);

    const q = request.query as CursorQuery;
    const limit = q.limit ? parseInt(q.limit, 10) : undefined;
    const includeAll = q.includeAll === "true";

    const result = await this.patientService.list({
      facilityId,
      cursor: q.cursor,
      limit,
      includeAll,
    });
    await reply.send(result);
  }

  /** GET /patients/:id */
  async getById(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as PatientParams;
    if (!UUID_RE.test(id)) {
      throw new ValidationError("Invalid patient ID format — expected UUID");
    }
    const facilityId = request.user.fid;

    const patient = await this.patientService.getById(id, facilityId);
    await reply.send(patient);
  }

  /** GET /patients/:id/context */
  async getContext(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as PatientParams;
    if (!UUID_RE.test(id)) {
      throw new ValidationError("Invalid patient ID format — expected UUID");
    }
    const facilityId = request.user.fid;
    const q = request.query as ContextQuery;

    const context = await this.patientService.getContext(id, facilityId, {
      complaintCategory: q.complaintCategory,
    });
    await reply.send(context);
  }

  /** GET /facilities/:facilityId/patients/search */
  async search(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { facilityId } = request.params as FacilityParams;
    assertFacilityAccess(request, facilityId);

    const parsed = patientSearchSchema.safeParse(request.query);
    if (!parsed.success) {
      throw new ValidationError("Invalid search parameters", parsed.error.flatten());
    }

    const result = await this.patientService.search({
      facilityId,
      query: parsed.data.query,
      cursor: parsed.data.cursor,
      limit: parsed.data.limit,
    });
    await reply.send(result);
  }

  /** POST /facilities/:facilityId/patients */
  async create(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { facilityId } = request.params as FacilityParams;
    assertFacilityAccess(request, facilityId);

    const parsed = createPatientSchema.safeParse({
      ...(request.body as Record<string, unknown>),
      facilityId,
    });
    if (!parsed.success) {
      throw new ValidationError("Invalid patient data", parsed.error.flatten());
    }

    const patient = await this.patientService.create(parsed.data);
    await reply.status(201).send(patient);
  }

  /** POST /facilities/:facilityId/patients/bulk */
  async bulkCreate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { facilityId } = request.params as FacilityParams;
    assertFacilityAccess(request, facilityId);

    const parsed = bulkCreateSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ValidationError("Invalid bulk create data", parsed.error.flatten());
    }

    const result = await this.patientService.bulkCreate({
      facilityId,
      patients: parsed.data.patients,
    });
    await reply.status(201).send(result);
  }

  /** PATCH /patients/:id */
  async update(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as PatientParams;
    if (!UUID_RE.test(id)) {
      throw new ValidationError("Invalid patient ID format — expected UUID");
    }
    const facilityId = request.user.fid;

    const parsed = updatePatientSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new ValidationError("Invalid update data", parsed.error.flatten());
    }

    const patient = await this.patientService.update(id, facilityId, parsed.data);
    await reply.send(patient);
  }

  /** DELETE /patients/:id (soft-delete) */
  async remove(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const { id } = request.params as PatientParams;
    if (!UUID_RE.test(id)) {
      throw new ValidationError("Invalid patient ID format — expected UUID");
    }
    const facilityId = request.user.fid;

    await this.patientService.softDelete(id, facilityId);
    await reply.status(204).send();
  }
}

/** Verify the JWT fid claim matches the route facilityId. */
function assertFacilityAccess(request: FastifyRequest, facilityId: string): void {
  if (request.user.role !== "SUPER_ADMIN" && request.user.fid !== facilityId) {
    throw new ForbiddenError("Access denied for this facility");
  }
}
