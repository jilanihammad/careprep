import type { IAuditService } from "../interfaces/audit-service.interface.js";
import type { IAuditRepository } from "../interfaces/audit-repository.interface.js";
import type { AuditEntry, AuditQueryFilters, CreateAuditEntry } from "../types/audit.types.js";

/**
 * Centralized audit log creation — the SINGLE canonical audit sink.
 * All audit writes flow through this service.
 * Fail-closed: if append fails, the error propagates (no silent fallback).
 */
export class AuditService implements IAuditService {
  constructor(private readonly repo: IAuditRepository) {}

  async log(entry: CreateAuditEntry): Promise<void> {
    // Fail-closed: let the error propagate so callers know audit failed.
    // The global error handler converts AuditWriteError to 503.
    await this.repo.append(entry);
  }

  async query(filters: AuditQueryFilters): Promise<{ entries: AuditEntry[]; total: number }> {
    return this.repo.findMany(filters);
  }
}
