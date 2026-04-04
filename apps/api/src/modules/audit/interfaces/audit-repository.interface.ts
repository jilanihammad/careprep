import type { AuditEntry, AuditQueryFilters, CreateAuditEntry } from "../types/audit.types.js";

/**
 * Append-only audit repository.
 * UPDATE and DELETE must be REVOKED at the DB level for HIPAA compliance.
 */
export interface IAuditRepository {
  /** Append a single audit entry. No update/delete allowed. */
  append(entry: CreateAuditEntry): Promise<AuditEntry>;

  /** Partitioned read with filters for compliance queries. */
  findMany(filters: AuditQueryFilters): Promise<{ entries: AuditEntry[]; total: number }>;
}
