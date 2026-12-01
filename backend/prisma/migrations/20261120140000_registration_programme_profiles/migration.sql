ALTER TYPE "ProgrammeType" ADD VALUE IF NOT EXISTS 'BOARDING';

ALTER TABLE "Programme" ADD COLUMN IF NOT EXISTS "billingFrequency" TEXT NOT NULL DEFAULT 'MONTHLY';
ALTER TABLE "Learner" ADD COLUMN IF NOT EXISTS "contactNumber" TEXT;
ALTER TABLE "Learner" ADD COLUMN IF NOT EXISTS "residentialAddress" TEXT;
ALTER TABLE "Learner" ADD COLUMN IF NOT EXISTS "parentAddress" TEXT;
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "programmeNameSnapshot" TEXT;
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "accountHolderRoleSnapshot" TEXT;

UPDATE "Registration" AS registration
SET "programmeNameSnapshot" = programme."name"
FROM "Programme" AS programme
WHERE registration."programmeId" = programme."id"
  AND registration."programmeNameSnapshot" IS NULL;

UPDATE "Registration" AS registration
SET "programmeFeeSnapshot" = programme."fee"
FROM "Programme" AS programme
WHERE registration."programmeId" = programme."id"
  AND registration."programmeFeeSnapshot" IS NULL;

UPDATE "Registration" AS registration
SET "accountHolderRoleSnapshot" = account."accountType"::TEXT
FROM "Learner" AS learner
JOIN "User" AS account ON account."id" = learner."userId"
WHERE registration."learnerId" = learner."id"
  AND registration."accountHolderRoleSnapshot" IS NULL;
