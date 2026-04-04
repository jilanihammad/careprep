-- Partial index: active patients per facility (excludes soft-deleted)
CREATE INDEX "Patient_facilityId_status_active_idx"
  ON "Patient" ("facilityId", "status")
  WHERE "deletedAt" IS NULL;
