DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AccountType') THEN
    CREATE TYPE "AccountType" AS ENUM ('PARENT_GUARDIAN', 'LEARNER');
  END IF;
END $$;

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "accountType" "AccountType" NOT NULL DEFAULT 'PARENT_GUARDIAN';
ALTER TABLE "Learner" ADD COLUMN IF NOT EXISTS "relationshipOther" TEXT;
ALTER TABLE "Learner" ADD COLUMN IF NOT EXISTS "emergencyContactName" TEXT;
ALTER TABLE "Learner" ADD COLUMN IF NOT EXISTS "emergencyContactNumber" TEXT;
ALTER TABLE "Learner" ADD COLUMN IF NOT EXISTS "alternativeEmergencyContactNumber" TEXT;
ALTER TABLE "Learner" ADD COLUMN IF NOT EXISTS "parentAlternativePhone" TEXT;
