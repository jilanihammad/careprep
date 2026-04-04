import { NotFoundError } from "@careprep/shared";
import type { IPatientService } from "../interfaces/patient-service.interface.js";
import type {
  CreatePatientInput,
  UpdatePatientInput,
  ListPatientsInput,
  SearchPatientsInput,
} from "../interfaces/patient-service.interface.js";
import type { IPatientRepository } from "../interfaces/patient-repository.interface.js";
import type { PatientOutput, SearchResult } from "../types/patient.types.js";
import { toPatientOutput } from "../dtos/patient-output.dto.js";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/**
 * Patient CRUD and search orchestration.
 *
 * PHI encryption/decryption is handled transparently by the Prisma PHI
 * encryption extension — this service passes plaintext names/DOBs to the
 * repository and receives decrypted values back.
 */
export class PatientService implements IPatientService {
  constructor(private readonly repo: IPatientRepository) {}

  async getById(id: string, facilityId: string): Promise<PatientOutput> {
    const patient = await this.repo.findById(id, facilityId);
    if (!patient) {
      throw new NotFoundError("Patient", id);
    }
    return toPatientOutput(patient);
  }

  async list(input: ListPatientsInput): Promise<SearchResult<PatientOutput>> {
    const limit = clampLimit(input.limit);
    const { items, total } = await this.repo.findMany({
      facilityId: input.facilityId,
      cursor: input.cursor,
      limit: limit + 1, // fetch one extra to determine nextCursor
    });

    const hasNext = items.length > limit;
    const page = hasNext ? items.slice(0, limit) : items;
    const lastItem = page[page.length - 1];
    const nextCursor = hasNext && lastItem ? lastItem.id : null;

    return {
      items: page.map(toPatientOutput),
      nextCursor,
      total,
    };
  }

  async search(input: SearchPatientsInput): Promise<SearchResult<PatientOutput>> {
    const limit = clampLimit(input.limit);
    const { items, total } = await this.repo.search({
      facilityId: input.facilityId,
      query: input.query,
      cursor: input.cursor,
      limit: limit + 1,
    });

    const hasNext = items.length > limit;
    const page = hasNext ? items.slice(0, limit) : items;
    const lastSearchItem = page[page.length - 1];
    const nextCursor = hasNext && lastSearchItem ? lastSearchItem.id : null;

    return {
      items: page.map(toPatientOutput),
      nextCursor,
      total,
    };
  }

  async create(input: CreatePatientInput): Promise<PatientOutput> {
    const patient = await this.repo.create({
      facilityId: input.facilityId,
      mrn: input.mrn,
      nameEncrypted: input.name,
      dobEncrypted: input.dob,
      roomNumber: input.roomNumber,
    });
    return toPatientOutput(patient);
  }

  async update(id: string, facilityId: string, input: UpdatePatientInput): Promise<PatientOutput> {
    // Verify existence first
    await this.getById(id, facilityId);

    const updateData: { nameEncrypted?: string; roomNumber?: string; status?: string } = {};
    if (input.name !== undefined) updateData.nameEncrypted = input.name;
    if (input.roomNumber !== undefined) updateData.roomNumber = input.roomNumber;
    if (input.status !== undefined) updateData.status = input.status;

    const patient = await this.repo.update(id, facilityId, updateData);
    return toPatientOutput(patient);
  }

  async softDelete(id: string, facilityId: string): Promise<void> {
    // Verify existence first
    await this.getById(id, facilityId);
    await this.repo.softDelete(id, facilityId);
  }

  async getContext(id: string, facilityId: string): ReturnType<IPatientService["getContext"]> {
    const demographics = await this.getById(id, facilityId);
    const placeholder = buildEhrPlaceholder();

    return {
      demographics,
      medications: placeholder,
      vitals: placeholder,
      labs: placeholder,
      allergies: placeholder,
    };
  }
}

function clampLimit(limit?: number): number {
  if (!limit || limit < 1) return DEFAULT_LIMIT;
  return Math.min(limit, MAX_LIMIT);
}

function buildEhrPlaceholder() {
  return {
    source: "ehr" as const,
    status: "not_connected" as const,
    items: [] as never[],
    lastRefreshed: null,
  };
}
