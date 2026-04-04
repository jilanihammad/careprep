import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import type { IEHRAdapter } from "../interfaces/ehr-adapter.interface.js";
import type {
  EHRPatient,
  Medication,
  Allergy,
  Vital,
  Lab,
  Condition,
  CarePlanEntry,
  DiagnosticReport,
  FunctionalStatus,
  EHRQuery,
} from "../types/ehr.types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(__dirname, "fixtures");

async function loadFixture<T>(filename: string): Promise<T> {
  const raw = await readFile(join(fixturesDir, filename), "utf-8");
  return JSON.parse(raw) as T;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- lightweight FHIR shaping */
type FHIRBundle = { entry?: Array<{ resource: any }> };
type FHIRPatient = {
  id: string;
  identifier?: Array<{ value: string }>;
  name?: Array<{ family: string; given: string[] }>;
  birthDate: string;
  gender: string;
};
type FHIRMedRequest = {
  id: string;
  status: string;
  medicationCodeableConcept?: { text: string };
  dosageInstruction?: Array<{
    text: string;
    route?: { text: string };
    timing?: { code?: { text: string } };
  }>;
  authoredOn: string;
};
type FHIRAllergyIntolerance = {
  id: string;
  clinicalStatus?: { coding?: Array<{ code: string }> };
  code?: { text: string };
  reaction?: Array<{ manifestation?: Array<{ text: string }>; severity?: string }>;
};
type FHIRObservation = {
  id: string;
  code: { coding: Array<{ display: string }> };
  valueQuantity?: { value: number; unit: string };
  effectiveDateTime: string;
  referenceRange?: Array<{ text: string }>;
  status?: string;
};

/**
 * Mock EHR adapter returning realistic FHIR R4-style fixture data.
 * Used for local development and testing.
 */
export class MockEHRAdapter implements IEHRAdapter {
  async getPatient(query: EHRQuery): Promise<EHRPatient> {
    const raw = await loadFixture<FHIRPatient>("patient.json");
    return {
      id: raw.id,
      mrn: raw.identifier?.[0]?.value ?? "UNKNOWN",
      firstName: raw.name?.[0]?.given?.[0] ?? "",
      lastName: raw.name?.[0]?.family ?? "",
      dateOfBirth: raw.birthDate,
      gender: raw.gender,
      facilityId: query.facilityId,
    };
  }

  async getMedications(_query: EHRQuery): Promise<Medication[]> {
    const bundle = await loadFixture<FHIRBundle>("medications.json");
    return (bundle.entry ?? []).map((e) => {
      const r = e.resource as unknown as FHIRMedRequest;
      const dosage = r.dosageInstruction?.[0];
      return {
        id: r.id,
        name: r.medicationCodeableConcept?.text ?? "Unknown",
        dosage: dosage?.text ?? "",
        frequency: dosage?.timing?.code?.text ?? "",
        route: dosage?.route?.text ?? "",
        status: r.status as Medication["status"],
        prescribedDate: r.authoredOn,
      };
    });
  }

  async getAllergies(_query: EHRQuery): Promise<Allergy[]> {
    const bundle = await loadFixture<FHIRBundle>("allergies.json");
    return (bundle.entry ?? []).map((e) => {
      const r = e.resource as unknown as FHIRAllergyIntolerance;
      const reaction = r.reaction?.[0];
      return {
        id: r.id,
        substance: r.code?.text ?? "Unknown",
        reaction: reaction?.manifestation?.[0]?.text ?? "Unknown",
        severity: (reaction?.severity ?? "unable-to-assess") as Allergy["severity"],
        status: (r.clinicalStatus?.coding?.[0]?.code ?? "active") as Allergy["status"],
      };
    });
  }

  async getVitals(_query: EHRQuery): Promise<Vital[]> {
    const bundle = await loadFixture<FHIRBundle>("vitals.json");
    return (bundle.entry ?? []).map((e) => {
      const r = e.resource as unknown as FHIRObservation;
      return {
        id: r.id,
        type: r.code.coding[0]?.display ?? "Unknown",
        value: r.valueQuantity?.value ?? 0,
        unit: r.valueQuantity?.unit ?? "",
        recordedAt: r.effectiveDateTime,
      };
    });
  }

  async getLabs(_query: EHRQuery): Promise<Lab[]> {
    const bundle = await loadFixture<FHIRBundle>("labs.json");
    return (bundle.entry ?? []).map((e) => {
      const r = e.resource as unknown as FHIRObservation;
      return {
        id: r.id,
        testName: r.code.coding[0]?.display ?? "Unknown",
        value: r.valueQuantity?.value ?? 0,
        unit: r.valueQuantity?.unit ?? "",
        referenceRange: r.referenceRange?.[0]?.text ?? "",
        status: (r.status ?? "final") as Lab["status"],
        collectedAt: r.effectiveDateTime,
      };
    });
  }

  async getConditions(_query: EHRQuery): Promise<Condition[]> {
    return [
      {
        id: "cond-001",
        code: "E11.9",
        display: "Type 2 Diabetes Mellitus",
        clinicalStatus: "active",
        onsetDate: "2018-03-01",
      },
      {
        id: "cond-002",
        code: "I10",
        display: "Essential Hypertension",
        clinicalStatus: "active",
        onsetDate: "2015-06-15",
      },
    ];
  }

  async getCarePlan(_query: EHRQuery): Promise<CarePlanEntry[]> {
    return [
      {
        id: "cp-001",
        title: "Diabetes Management Plan",
        status: "active",
        description: "Blood glucose monitoring, diet, exercise, medication adherence",
        startDate: "2024-12-01",
      },
    ];
  }

  async getDiagnosticReports(_query: EHRQuery): Promise<DiagnosticReport[]> {
    return [
      {
        id: "dr-001",
        code: "58410-2",
        display: "CBC with Differential",
        status: "final",
        issuedAt: "2025-01-14T10:00:00Z",
        conclusion: "All values within normal limits",
      },
    ];
  }

  async getFunctionalStatus(_query: EHRQuery): Promise<FunctionalStatus[]> {
    return [
      {
        id: "fs-001",
        category: "ADL",
        score: 85,
        description:
          "Independent with most activities of daily living; requires assistance with bathing",
        assessedAt: "2025-01-10T14:00:00Z",
      },
    ];
  }

  async healthCheck(): Promise<boolean> {
    return true;
  }
}
