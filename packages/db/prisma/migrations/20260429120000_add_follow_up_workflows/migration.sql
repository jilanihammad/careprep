-- Provider response capture
ALTER TABLE "Session"
  ADD COLUMN "providerResponseText" TEXT,
  ADD COLUMN "providerResponseUpdatedAt" TIMESTAMP(3),
  ADD COLUMN "providerResponseUserId" UUID;

ALTER TABLE "Session"
  ADD CONSTRAINT "Session_providerResponseUserId_fkey"
  FOREIGN KEY ("providerResponseUserId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Follow-up task workflow
CREATE TYPE "FollowUpTaskStatus" AS ENUM ('OPEN', 'COMPLETED', 'CANCELED');
CREATE TYPE "FollowUpTaskSource" AS ENUM (
  'MANUAL',
  'MISSING_DATA_SUGGESTION',
  'PROVIDER_RESPONSE_SUGGESTION',
  'RECOMMENDATION_SUGGESTION',
  'AI_SUGGESTION'
);
CREATE TYPE "FollowUpTaskPriority" AS ENUM ('ROUTINE', 'URGENT');

CREATE TABLE "FollowUpTask" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "facilityId" UUID NOT NULL,
  "patientId" UUID NOT NULL,
  "sessionId" UUID,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "dueAt" TIMESTAMP(3),
  "priority" "FollowUpTaskPriority" NOT NULL DEFAULT 'ROUTINE',
  "status" "FollowUpTaskStatus" NOT NULL DEFAULT 'OPEN',
  "source" "FollowUpTaskSource" NOT NULL DEFAULT 'MANUAL',
  "sourceDetail" TEXT,
  "createdByUserId" UUID NOT NULL,
  "completedByUserId" UUID,
  "canceledByUserId" UUID,
  "completedAt" TIMESTAMP(3),
  "canceledAt" TIMESTAMP(3),
  "cancelReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "FollowUpTask_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FollowUpTask_facilityId_status_dueAt_idx" ON "FollowUpTask"("facilityId", "status", "dueAt");
CREATE INDEX "FollowUpTask_patientId_status_idx" ON "FollowUpTask"("patientId", "status");
CREATE INDEX "FollowUpTask_sessionId_idx" ON "FollowUpTask"("sessionId");

ALTER TABLE "FollowUpTask"
  ADD CONSTRAINT "FollowUpTask_facilityId_fkey"
  FOREIGN KEY ("facilityId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FollowUpTask"
  ADD CONSTRAINT "FollowUpTask_patientId_fkey"
  FOREIGN KEY ("patientId") REFERENCES "Patient"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FollowUpTask"
  ADD CONSTRAINT "FollowUpTask_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FollowUpTask"
  ADD CONSTRAINT "FollowUpTask_createdByUserId_fkey"
  FOREIGN KEY ("createdByUserId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FollowUpTask"
  ADD CONSTRAINT "FollowUpTask_completedByUserId_fkey"
  FOREIGN KEY ("completedByUserId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FollowUpTask"
  ADD CONSTRAINT "FollowUpTask_canceledByUserId_fkey"
  FOREIGN KEY ("canceledByUserId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
