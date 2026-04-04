-- AuditLog Partitioning Setup (PostgreSQL native range partitioning)
-- Prisma does not support native partitioning directly. This SQL must be
-- applied manually or via IaC (e.g., Terraform, Pulumi) after the initial
-- Prisma migration creates the AuditLog table.
--
-- Infrastructure bead: hq-2wiq1
--
-- Strategy:
--   - Range partition on "timestamp" column, one partition per month
--   - New partitions created ahead of time via cron job or IaC
--
-- Archival:
--   - Rows older than 12 months moved to cold storage (S3 via pg_dump or aws_s3 extension)
--   - Scheduled job runs monthly to detach old partitions and export to S3
--
-- Retention:
--   - 6-year minimum per HIPAA §164.530(j) (policies/procedures/actions)
--   - Cold-storage data retained for full 6-year window
--   - Hot partitions (PostgreSQL) cover rolling 12 months

-- Step 1: Convert existing AuditLog to a partitioned table
-- WARNING: This requires migrating data. Run during a maintenance window.

-- Create the partitioned parent table
CREATE TABLE "AuditLog_partitioned" (
  "id"          UUID         NOT NULL DEFAULT gen_random_uuid(),
  "userId"      UUID         NOT NULL,
  "action"      TEXT         NOT NULL,
  "entityType"  TEXT         NOT NULL,
  "entityId"    TEXT         NOT NULL,
  "ipAddress"   TEXT,
  "timestamp"   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  "detailsJson" JSONB,
  PRIMARY KEY ("id", "timestamp"),
  CONSTRAINT fk_audit_user FOREIGN KEY ("userId") REFERENCES "User"("id")
) PARTITION BY RANGE ("timestamp");

-- Step 2: Create monthly partitions (example for 2026)
CREATE TABLE "AuditLog_2026_01" PARTITION OF "AuditLog_partitioned"
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE "AuditLog_2026_02" PARTITION OF "AuditLog_partitioned"
  FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
CREATE TABLE "AuditLog_2026_03" PARTITION OF "AuditLog_partitioned"
  FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');
CREATE TABLE "AuditLog_2026_04" PARTITION OF "AuditLog_partitioned"
  FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');
-- ... continue for each month, automated via cron/IaC

-- Step 3: Create indexes on each partition (auto-created on parent in PG 11+)
CREATE INDEX idx_audit_part_entity ON "AuditLog_partitioned" ("entityType", "entityId");
CREATE INDEX idx_audit_part_user_ts ON "AuditLog_partitioned" ("userId", "timestamp");

-- Step 4: Migrate data from old table (run during maintenance window)
-- INSERT INTO "AuditLog_partitioned" SELECT * FROM "AuditLog";
-- ALTER TABLE "AuditLog" RENAME TO "AuditLog_old";
-- ALTER TABLE "AuditLog_partitioned" RENAME TO "AuditLog";

-- Monthly cron job (pseudocode):
--   1. CREATE TABLE "AuditLog_YYYY_MM" PARTITION OF "AuditLog" FOR VALUES FROM (...) TO (...)
--   2. For partitions > 12 months old: DETACH, pg_dump to S3, DROP
