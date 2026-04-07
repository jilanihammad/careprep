import type { Patient } from "@careprep/db";
import type { PatientOutput } from "../types/patient.types.js";

/**
 * Maps a Prisma Patient row to the decrypted output shape.
 *
 * PHI fields (nameEncrypted, dobEncrypted, allergiesEncrypted, codeStatusEncrypted)
 * are decrypted transparently by the PHI encryption Prisma extension registered
 * at the database layer. By the time this mapper runs, the encrypted fields
 * already contain plaintext values.
 */
export function toPatientOutput(
  row: Patient,
  activeSessionId?: string | null,
): PatientOutput {
  return {
    id: row.id,
    facilityId: row.facilityId,
    mrn: row.mrn,
    name: row.nameEncrypted,
    dob: row.dobEncrypted,
    allergies: row.allergiesEncrypted ?? null,
    codeStatus: row.codeStatusEncrypted ?? null,
    roomNumber: row.roomNumber ?? null,
    status: row.status,
    activeSessionId: activeSessionId ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
