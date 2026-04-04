-- Manual deployment step: REVOKE UPDATE and DELETE on AuditLog table
-- Prisma does not support REVOKE in migrations, so this must be applied
-- as part of the deployment setup (e.g., IaC, post-migration script).
--
-- Purpose: Enforces append-only behavior at the DB level for HIPAA compliance.
-- The application layer already omits update/delete methods, but this provides
-- defense-in-depth at the PostgreSQL level.
--
-- Replace 'careprep' with the actual DB role used by the application.

REVOKE UPDATE, DELETE ON "AuditLog" FROM careprep;
