import { NotFoundError, ValidationError } from "@careprep/shared";
import type { IPatientService } from "../interfaces/patient-service.interface.js";
import type {
  CreatePatientInput,
  UpdatePatientInput,
  ListPatientsInput,
  SearchPatientsInput,
  BulkCreateInput,
  GetContextInput,
} from "../interfaces/patient-service.interface.js";
import type { IPatientRepository } from "../interfaces/patient-repository.interface.js";
import type {
  PatientOutput,
  PatientContext,
  EhrSection,
  SearchResult,
  BulkCreateResult,
} from "../types/patient.types.js";
import { toPatientOutput } from "../dtos/patient-output.dto.js";
import { createPatientSchema } from "../dtos/create-patient.dto.js";

const DEFAULT_LIMIT_VALUE = 25;
const MAX_LIMIT_VALUE = 100;

const EHR_TIMEOUT_MS = 3_000;

/**
 * Sections relevant to each complaint category. Demographics and allergies
 * are always returned regardless of category.
 */
const CATEGORY_SECTIONS: Record<
  string,
  readonly (keyof Omit<PatientContext, "demographics" | "status">)[]
> = {
  cardiac: ["medications", "vitals", "labs", "allergies"],
  respiratory: ["medications", "vitals", "allergies"],
  pain: ["medications", "allergies"],
  gi: ["medications", "labs", "allergies"],
  neuro: ["medications", "vitals", "labs", "allergies"],
  default: ["medications", "vitals", "labs", "allergies"],
};

/** Minimal interface for EHR data fetching — decoupled from the EHR module. */
export interface EHRProvider {
  fetchAll(query: {
    facilityId: string;
    patientId: string;
  }): Promise<
    Record<
      string,
      { ok: boolean; envelope?: { data: unknown; meta: { fetchedAt: string } }; error?: string }
    >
  >;
}

/** Lookup function to find active session IDs by patient. */
export interface ActiveSessionLookup {
  findActiveSessionIds(
    facilityId: string,
    patientIds: string[],
  ): Promise<Map<string, string>>;
}

export interface PatientServiceOptions {
  defaultLimit?: number;
  maxLimit?: number;
  ehrProvider?: EHRProvider;
  sessionLookup?: ActiveSessionLookup;
}

/**
 * Patient CRUD and search orchestration.
 *
 * PHI encryption/decryption is handled transparently by the Prisma PHI
 * encryption extension — this service passes plaintext names/DOBs to the
 * repository and receives decrypted values back.
 *
 * DEFERRED (AC7): EHR sync — depends on EHR integration being wired into this module.
 * DEFERRED (AC8): Redis distributed lock — depends on EHR integration being wired into this module.
 */
export class PatientService implements IPatientService {
  private readonly defaultLimit: number;
  private readonly maxLimit: number;
  private readonly ehrProvider: EHRProvider | null;
  private readonly sessionLookup: ActiveSessionLookup | null;

  constructor(
    private readonly repo: IPatientRepository,
    options?: PatientServiceOptions,
  ) {
    this.defaultLimit = options?.defaultLimit ?? DEFAULT_LIMIT_VALUE;
    this.maxLimit = options?.maxLimit ?? MAX_LIMIT_VALUE;
    this.ehrProvider = options?.ehrProvider ?? null;
    this.sessionLookup = options?.sessionLookup ?? null;
  }

  async getById(id: string, facilityId: string): Promise<PatientOutput> {
    const patient = await this.repo.findById(id, facilityId);
    if (!patient) {
      throw new NotFoundError("Patient", id);
    }
    return toPatientOutput(patient);
  }

  async list(input: ListPatientsInput): Promise<SearchResult<PatientOutput>> {
    const limit = this.clampLimit(input.limit);
    const { items, total } = await this.repo.findMany({
      facilityId: input.facilityId,
      cursor: input.cursor,
      limit: limit + 1, // fetch one extra to determine nextCursor
      includeAll: input.includeAll,
    });

    const hasNext = items.length > limit;
    const page = hasNext ? items.slice(0, limit) : items;
    const lastItem = page[page.length - 1];
    const nextCursor = hasNext && lastItem ? lastItem.id : null;

    // Enrich with active session IDs if session lookup is available
    let sessionMap = new Map<string, string>();
    if (this.sessionLookup && page.length > 0) {
      sessionMap = await this.sessionLookup.findActiveSessionIds(
        input.facilityId,
        page.map((p) => p.id),
      );
    }

    return {
      items: page.map((p) => toPatientOutput(p, sessionMap.get(p.id))),
      nextCursor,
      total,
    };
  }

  async search(input: SearchPatientsInput): Promise<SearchResult<PatientOutput>> {
    const limit = this.clampLimit(input.limit);
    const { items, total } = await this.repo.search({
      facilityId: input.facilityId,
      query: input.query,
      cursor: input.cursor,
      limit: limit + 1,
      includeAll: input.includeAll,
    });

    const hasNext = items.length > limit;
    const page = hasNext ? items.slice(0, limit) : items;
    const lastSearchItem = page[page.length - 1];
    const nextCursor = hasNext && lastSearchItem ? lastSearchItem.id : null;

    return {
      items: page.map((p) => toPatientOutput(p)),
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

  async bulkCreate(input: BulkCreateInput): Promise<BulkCreateResult> {
    const MAX_BULK = 50;
    if (input.patients.length > MAX_BULK) {
      throw new ValidationError(`Bulk create limited to ${MAX_BULK} patients`, {});
    }

    const created: PatientOutput[] = [];
    const errors: Array<{ index: number; message: string }> = [];

    for (let i = 0; i < input.patients.length; i++) {
      const raw = input.patients[i];
      const parsed = createPatientSchema.safeParse({
        ...raw,
        facilityId: input.facilityId,
      });

      if (!parsed.success) {
        errors.push({ index: i, message: parsed.error.issues.map((e) => e.message).join("; ") });
        continue;
      }

      try {
        const patient = await this.repo.create({
          facilityId: input.facilityId,
          mrn: parsed.data.mrn,
          nameEncrypted: parsed.data.name,
          dobEncrypted: parsed.data.dob,
          roomNumber: parsed.data.roomNumber,
        });
        created.push(toPatientOutput(patient));
      } catch (err) {
        errors.push({ index: i, message: err instanceof Error ? err.message : "Unknown error" });
      }
    }

    return { created, errors };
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

  async getContext(
    id: string,
    facilityId: string,
    options?: GetContextInput,
  ): Promise<PatientContext> {
    const demographics = await this.getById(id, facilityId);

    const category = options?.complaintCategory ?? "default";
    const sections = CATEGORY_SECTIONS[category] ?? CATEGORY_SECTIONS["default"]!;

    // Use EHR provider when available, otherwise return placeholders.
    // Wrap all EHR calls in a 3s timeout to prevent slow adapters from blocking.
    const ehrCall = this.ehrProvider
      ? this.fetchEhrSections(facilityId, id, sections)
      : buildEhrSections(sections);

    const ehrResult = await Promise.race([
      ehrCall,
      timeoutAfter<Partial<Omit<PatientContext, "demographics" | "status">>>(EHR_TIMEOUT_MS),
    ]);

    const timedOut = ehrResult === null;
    const resolved = ehrResult ?? {};

    return {
      demographics,
      medications: resolved.medications ?? buildEhrPlaceholder(),
      vitals: resolved.vitals ?? buildEhrPlaceholder(),
      labs: resolved.labs ?? buildEhrPlaceholder(),
      allergies: resolved.allergies ?? buildEhrPlaceholder(),
      status: timedOut ? ("partial" as const) : ("complete" as const),
    };
  }

  /**
   * Fetches EHR data via the injected provider and maps results into
   * the patient context section format.
   */
  private async fetchEhrSections(
    facilityId: string,
    patientId: string,
    sections: readonly (keyof Omit<PatientContext, "demographics" | "status">)[],
  ): Promise<Partial<Omit<PatientContext, "demographics" | "status">>> {
    if (!this.ehrProvider) return buildEhrSections(sections);

    try {
      const ehrData = await this.ehrProvider.fetchAll({ facilityId, patientId });
      const result: Partial<Omit<PatientContext, "demographics" | "status">> = {};

      for (const section of sections) {
        const resource = ehrData[section];
        if (resource?.ok && resource.envelope) {
          const items = Array.isArray(resource.envelope.data)
            ? resource.envelope.data
            : [resource.envelope.data];
          result[section] = {
            source: "ehr" as const,
            status: "connected" as const,
            items,
            lastRefreshed: resource.envelope.meta.fetchedAt,
          } satisfies EhrSection;
        } else {
          result[section] = buildEhrPlaceholder();
        }
      }
      return result;
    } catch {
      // Fallback to placeholders if EHR fetch fails entirely
      return buildEhrSections(sections);
    }
  }

  private clampLimit(limit?: number): number {
    if (!limit || limit < 1) return this.defaultLimit;
    return Math.min(limit, this.maxLimit);
  }
}

function buildEhrPlaceholder() {
  return {
    source: "ehr" as const,
    status: "not_connected" as const,
    items: [] as never[],
    lastRefreshed: null,
  };
}

async function buildEhrSections(
  sections: readonly (keyof Omit<PatientContext, "demographics" | "status">)[],
): Promise<Partial<Omit<PatientContext, "demographics" | "status">>> {
  const result: Partial<Omit<PatientContext, "demographics" | "status">> = {};
  for (const section of sections) {
    result[section] = buildEhrPlaceholder();
  }
  return result;
}

function timeoutAfter<T>(ms: number): Promise<T | null> {
  return new Promise((resolve) => setTimeout(() => resolve(null), ms));
}
