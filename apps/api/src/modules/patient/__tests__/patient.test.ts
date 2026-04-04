import { describe, it, expect, vi, beforeEach } from "vitest";
import { PatientService } from "../services/patient.service.js";
import { PatientContextService } from "../services/patient-context.service.js";
import type { IPatientRepository } from "../interfaces/patient-repository.interface.js";
import type { Patient } from "@careprep/db";
import { PatientStatus } from "@careprep/db";
import { createPatientSchema } from "../dtos/create-patient.dto.js";
import { updatePatientSchema } from "../dtos/update-patient.dto.js";
import { patientSearchSchema } from "../dtos/patient-search.dto.js";
import { bulkCreateSchema } from "../dtos/bulk-create-patient.dto.js";
import { toPatientOutput } from "../dtos/patient-output.dto.js";

// ============================
// Test helpers
// ============================

function makePatient(overrides: Partial<Patient> = {}): Patient {
  return {
    id: "pat-001",
    facilityId: "fac-001",
    externalPatientId: null,
    mrn: "MRN-1234",
    nameEncrypted: "Jane Doe",
    dobEncrypted: "1980-01-15",
    allergiesEncrypted: "Penicillin",
    codeStatusEncrypted: "Full Code",
    roomNumber: "204A",
    roomUpdatedAt: null,
    status: PatientStatus.ACTIVE,
    deletedAt: null,
    createdAt: new Date("2025-01-01"),
    updatedAt: new Date("2025-01-01"),
    ...overrides,
  };
}

function buildMockRepo(): IPatientRepository {
  return {
    findById: vi.fn(),
    findMany: vi.fn(),
    search: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    softDelete: vi.fn(),
  };
}

// ============================
// PatientService — CRUD
// ============================
describe("PatientService", () => {
  let service: PatientService;
  let repo: IPatientRepository;

  beforeEach(() => {
    repo = buildMockRepo();
    service = new PatientService(repo);
  });

  it("creates a patient and returns output", async () => {
    const patient = makePatient();
    vi.mocked(repo.create).mockResolvedValue(patient);

    const result = await service.create({
      facilityId: "fac-001",
      mrn: "MRN-1234",
      name: "Jane Doe",
      dob: "1980-01-15",
      roomNumber: "204A",
    });

    expect(repo.create).toHaveBeenCalledWith({
      facilityId: "fac-001",
      mrn: "MRN-1234",
      nameEncrypted: "Jane Doe",
      dobEncrypted: "1980-01-15",
      roomNumber: "204A",
    });
    expect(result.id).toBe("pat-001");
    expect(result.name).toBe("Jane Doe");
    expect(result.mrn).toBe("MRN-1234");
  });

  it("gets a patient by id", async () => {
    vi.mocked(repo.findById).mockResolvedValue(makePatient());

    const result = await service.getById("pat-001", "fac-001");

    expect(repo.findById).toHaveBeenCalledWith("pat-001", "fac-001");
    expect(result.id).toBe("pat-001");
    expect(result.name).toBe("Jane Doe");
  });

  it("throws NotFoundError for missing patient", async () => {
    vi.mocked(repo.findById).mockResolvedValue(null);

    await expect(service.getById("missing", "fac-001")).rejects.toThrow("not found");
  });

  it("searches patients by name", async () => {
    const patients = [makePatient(), makePatient({ id: "pat-002", nameEncrypted: "John Smith" })];
    vi.mocked(repo.search).mockResolvedValue({ items: patients, total: 2 });

    const result = await service.search({
      facilityId: "fac-001",
      query: "Jane",
      limit: 20,
    });

    expect(repo.search).toHaveBeenCalledWith({
      facilityId: "fac-001",
      query: "Jane",
      cursor: undefined,
      limit: 21, // limit + 1 for cursor detection
      includeAll: undefined,
    });
    expect(result.items).toHaveLength(2);
    expect(result.total).toBe(2);
  });

  it("soft-deletes a patient", async () => {
    vi.mocked(repo.findById).mockResolvedValue(makePatient());
    vi.mocked(repo.softDelete).mockResolvedValue(makePatient({ deletedAt: new Date() }));

    await service.softDelete("pat-001", "fac-001");

    expect(repo.findById).toHaveBeenCalledWith("pat-001", "fac-001");
    expect(repo.softDelete).toHaveBeenCalledWith("pat-001", "fac-001");
  });

  it("soft-delete throws NotFoundError for missing patient", async () => {
    vi.mocked(repo.findById).mockResolvedValue(null);

    await expect(service.softDelete("missing", "fac-001")).rejects.toThrow("not found");
    expect(repo.softDelete).not.toHaveBeenCalled();
  });

  it("updates a patient name and room", async () => {
    vi.mocked(repo.findById).mockResolvedValue(makePatient());
    vi.mocked(repo.update).mockResolvedValue(
      makePatient({ nameEncrypted: "Jane Smith", roomNumber: "305B" }),
    );

    const result = await service.update("pat-001", "fac-001", {
      name: "Jane Smith",
      roomNumber: "305B",
    });

    expect(repo.update).toHaveBeenCalledWith("pat-001", "fac-001", {
      nameEncrypted: "Jane Smith",
      roomNumber: "305B",
    });
    expect(result.name).toBe("Jane Smith");
    expect(result.roomNumber).toBe("305B");
  });

  it("uses configurable default limit", async () => {
    const customRepo = buildMockRepo();
    vi.mocked(customRepo.findMany).mockResolvedValue({ items: [], total: 0 });
    const customService = new PatientService(customRepo, { defaultLimit: 10, maxLimit: 50 });

    await customService.list({ facilityId: "fac-001" });

    expect(customRepo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 11 }), // 10 + 1 for cursor detection
    );
  });

  it("uses configurable max limit", async () => {
    const customRepo = buildMockRepo();
    vi.mocked(customRepo.findMany).mockResolvedValue({ items: [], total: 0 });
    const customService = new PatientService(customRepo, { maxLimit: 30 });

    await customService.list({ facilityId: "fac-001", limit: 50 });

    expect(customRepo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 31 }), // clamped to 30 + 1
    );
  });
});

// ============================
// Bulk Create
// ============================
describe("Bulk Create", () => {
  let service: PatientService;
  let repo: IPatientRepository;

  beforeEach(() => {
    repo = buildMockRepo();
    service = new PatientService(repo);
  });

  it("bulk creates patients and returns results", async () => {
    vi.mocked(repo.create)
      .mockResolvedValueOnce(makePatient({ id: "p1" }))
      .mockResolvedValueOnce(makePatient({ id: "p2" }));

    const result = await service.bulkCreate({
      facilityId: "a0000000-0000-0000-0000-000000000001",
      patients: [
        { mrn: "M1", name: "Alice", dob: "1990-01-01" },
        { mrn: "M2", name: "Bob", dob: "1991-02-02" },
      ],
    });

    expect(result.created).toHaveLength(2);
    expect(result.errors).toHaveLength(0);
  });

  it("rejects bulk create over 50 patients", async () => {
    const patients = Array.from({ length: 51 }, (_, i) => ({
      mrn: `M${i}`,
      name: `Patient ${i}`,
      dob: "1990-01-01",
    }));

    await expect(
      service.bulkCreate({ facilityId: "a0000000-0000-0000-0000-000000000001", patients }),
    ).rejects.toThrow("Bulk create limited to 50 patients");
  });

  it("collects validation errors per item", async () => {
    vi.mocked(repo.create).mockResolvedValueOnce(makePatient({ id: "p1" }));

    const result = await service.bulkCreate({
      facilityId: "a0000000-0000-0000-0000-000000000001",
      patients: [
        { mrn: "M1", name: "Alice", dob: "1990-01-01" },
        { mrn: "", name: "Bob", dob: "1991-02-02" }, // invalid: empty MRN
      ],
    });

    expect(result.created).toHaveLength(1);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]!.index).toBe(1);
  });
});

// ============================
// Exclude DISCHARGED
// ============================
describe("DISCHARGED exclusion", () => {
  let service: PatientService;
  let repo: IPatientRepository;

  beforeEach(() => {
    repo = buildMockRepo();
    service = new PatientService(repo);
  });

  it("list passes includeAll=undefined by default", async () => {
    vi.mocked(repo.findMany).mockResolvedValue({ items: [], total: 0 });

    await service.list({ facilityId: "fac-001" });

    expect(repo.findMany).toHaveBeenCalledWith(expect.objectContaining({ includeAll: undefined }));
  });

  it("list passes includeAll=true when set", async () => {
    vi.mocked(repo.findMany).mockResolvedValue({ items: [], total: 0 });

    await service.list({ facilityId: "fac-001", includeAll: true });

    expect(repo.findMany).toHaveBeenCalledWith(expect.objectContaining({ includeAll: true }));
  });

  it("search passes includeAll=undefined by default", async () => {
    vi.mocked(repo.search).mockResolvedValue({ items: [], total: 0 });

    await service.search({ facilityId: "fac-001", query: "test" });

    expect(repo.search).toHaveBeenCalledWith(expect.objectContaining({ includeAll: undefined }));
  });
});

// ============================
// Facility Scoping
// ============================
describe("Facility Scoping", () => {
  let service: PatientService;
  let repo: IPatientRepository;

  beforeEach(() => {
    repo = buildMockRepo();
    service = new PatientService(repo);
  });

  it("cannot access patient from another facility", async () => {
    // Patient exists in fac-001 but we query from fac-002
    vi.mocked(repo.findById).mockResolvedValue(null);

    await expect(service.getById("pat-001", "fac-002")).rejects.toThrow("not found");
    expect(repo.findById).toHaveBeenCalledWith("pat-001", "fac-002");
  });

  it("list is scoped to facilityId", async () => {
    vi.mocked(repo.findMany).mockResolvedValue({ items: [], total: 0 });

    await service.list({ facilityId: "fac-002" });

    expect(repo.findMany).toHaveBeenCalledWith(expect.objectContaining({ facilityId: "fac-002" }));
  });

  it("search is scoped to facilityId", async () => {
    vi.mocked(repo.search).mockResolvedValue({ items: [], total: 0 });

    await service.search({ facilityId: "fac-003", query: "test" });

    expect(repo.search).toHaveBeenCalledWith(expect.objectContaining({ facilityId: "fac-003" }));
  });
});

// ============================
// Cursor Pagination
// ============================
describe("Cursor Pagination", () => {
  let service: PatientService;
  let repo: IPatientRepository;

  beforeEach(() => {
    repo = buildMockRepo();
    service = new PatientService(repo);
  });

  it("returns nextCursor when more items exist", async () => {
    // Request limit=2, repo returns 3 items (2+1 extra)
    const items = [makePatient({ id: "p1" }), makePatient({ id: "p2" }), makePatient({ id: "p3" })];
    vi.mocked(repo.findMany).mockResolvedValue({ items, total: 5 });

    const result = await service.list({ facilityId: "fac-001", limit: 2 });

    expect(result.items).toHaveLength(2);
    expect(result.nextCursor).toBe("p2");
    expect(result.total).toBe(5);
  });

  it("returns null nextCursor on last page", async () => {
    const items = [makePatient({ id: "p1" })];
    vi.mocked(repo.findMany).mockResolvedValue({ items, total: 1 });

    const result = await service.list({ facilityId: "fac-001", limit: 25 });

    expect(result.items).toHaveLength(1);
    expect(result.nextCursor).toBeNull();
  });

  it("passes cursor to repository", async () => {
    vi.mocked(repo.findMany).mockResolvedValue({ items: [], total: 0 });

    await service.list({ facilityId: "fac-001", cursor: "p2", limit: 10 });

    expect(repo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ cursor: "p2", limit: 11 }),
    );
  });
});

// ============================
// Patient Context
// ============================
describe("PatientContextService", () => {
  it("assembles context with EHR placeholders", async () => {
    const repo = buildMockRepo();
    vi.mocked(repo.findById).mockResolvedValue(makePatient());
    const patientService = new PatientService(repo);
    const contextService = new PatientContextService(patientService);

    const ctx = await contextService.assemble("pat-001", "fac-001");

    expect(ctx.demographics.id).toBe("pat-001");
    expect(ctx.medications.status).toBe("not_connected");
    expect(ctx.vitals.status).toBe("not_connected");
    expect(ctx.labs.status).toBe("not_connected");
    expect(ctx.allergies.status).toBe("not_connected");
    expect(ctx.medications.items).toEqual([]);
    expect(ctx.vitals.lastRefreshed).toBeNull();
    expect(ctx.status).toBe("complete");
  });

  it("passes complaintCategory through to getContext", async () => {
    const repo = buildMockRepo();
    vi.mocked(repo.findById).mockResolvedValue(makePatient());
    const patientService = new PatientService(repo);
    const contextService = new PatientContextService(patientService);

    const ctx = await contextService.assemble("pat-001", "fac-001", {
      complaintCategory: "pain",
    });

    // Pain category returns medications and allergies; vitals/labs are placeholders
    expect(ctx.demographics.id).toBe("pat-001");
    expect(ctx.medications.status).toBe("not_connected");
    expect(ctx.allergies.status).toBe("not_connected");
    expect(ctx.status).toBe("complete");
  });

  it("returns status complete when EHR resolves in time", async () => {
    const repo = buildMockRepo();
    vi.mocked(repo.findById).mockResolvedValue(makePatient());
    const patientService = new PatientService(repo);

    const ctx = await patientService.getContext("pat-001", "fac-001");

    expect(ctx.status).toBe("complete");
  });
});

// ============================
// DTO Validation
// ============================
describe("DTO Schemas", () => {
  describe("createPatientSchema", () => {
    it("accepts valid input", () => {
      const result = createPatientSchema.safeParse({
        name: "Jane Doe",
        mrn: "MRN-1234",
        dob: "1980-01-15",
        facilityId: "a0000000-0000-0000-0000-000000000001",
      });
      expect(result.success).toBe(true);
    });

    it("rejects missing name", () => {
      const result = createPatientSchema.safeParse({
        mrn: "MRN-1234",
        dob: "1980-01-15",
        facilityId: "a0000000-0000-0000-0000-000000000001",
      });
      expect(result.success).toBe(false);
    });

    it("rejects invalid facilityId", () => {
      const result = createPatientSchema.safeParse({
        name: "Jane",
        mrn: "MRN-1234",
        dob: "1980-01-15",
        facilityId: "not-a-uuid",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("updatePatientSchema", () => {
    it("accepts partial update", () => {
      const result = updatePatientSchema.safeParse({ roomNumber: "305B" });
      expect(result.success).toBe(true);
    });

    it("rejects empty object", () => {
      const result = updatePatientSchema.safeParse({});
      expect(result.success).toBe(false);
    });

    it("accepts valid status enum", () => {
      const result = updatePatientSchema.safeParse({ status: "DISCHARGED" });
      expect(result.success).toBe(true);
    });
  });

  describe("patientSearchSchema", () => {
    it("accepts valid search", () => {
      const result = patientSearchSchema.safeParse({ query: "Jane", limit: "10" });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.limit).toBe(10);
      }
    });

    it("rejects empty query", () => {
      const result = patientSearchSchema.safeParse({ query: "" });
      expect(result.success).toBe(false);
    });

    it("applies default limit of 25", () => {
      const result = patientSearchSchema.safeParse({ query: "test" });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.limit).toBe(25);
      }
    });
  });

  describe("bulkCreateSchema", () => {
    it("accepts valid bulk input", () => {
      const result = bulkCreateSchema.safeParse({
        patients: [{ name: "Jane", mrn: "M1", dob: "1990-01-01" }],
      });
      expect(result.success).toBe(true);
    });

    it("rejects empty patients array", () => {
      const result = bulkCreateSchema.safeParse({ patients: [] });
      expect(result.success).toBe(false);
    });

    it("rejects more than 50 patients", () => {
      const patients = Array.from({ length: 51 }, (_, i) => ({
        name: `P${i}`,
        mrn: `M${i}`,
        dob: "1990-01-01",
      }));
      const result = bulkCreateSchema.safeParse({ patients });
      expect(result.success).toBe(false);
    });
  });
});

// ============================
// Output Mapper
// ============================
describe("toPatientOutput", () => {
  it("maps Prisma Patient to decrypted output shape", () => {
    const row = makePatient();
    const output = toPatientOutput(row);

    expect(output.id).toBe("pat-001");
    expect(output.name).toBe("Jane Doe");
    expect(output.dob).toBe("1980-01-15");
    expect(output.allergies).toBe("Penicillin");
    expect(output.codeStatus).toBe("Full Code");
    expect(output.roomNumber).toBe("204A");
    expect(output.status).toBe("ACTIVE");
  });

  it("handles null optional fields", () => {
    const row = makePatient({
      allergiesEncrypted: null,
      codeStatusEncrypted: null,
      roomNumber: null,
    });
    const output = toPatientOutput(row);

    expect(output.allergies).toBeNull();
    expect(output.codeStatus).toBeNull();
    expect(output.roomNumber).toBeNull();
  });
});
