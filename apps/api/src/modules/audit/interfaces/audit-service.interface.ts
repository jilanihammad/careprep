import type { AuditEntry, AuditQueryFilters, CreateAuditEntry } from "../types/audit.types.js";

export interface IAuditService {
  log(entry: CreateAuditEntry): Promise<void>;
  query(filters: AuditQueryFilters): Promise<{ entries: AuditEntry[]; total: number }>;
}
