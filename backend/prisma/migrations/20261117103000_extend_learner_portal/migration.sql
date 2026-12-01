ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'PENDING_PAYMENT';
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'PAYMENT_UNDER_VERIFICATION';
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'PAYMENT_REJECTED';
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'CONFIRMED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COURSEWARE_AVAILABLE';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CoursewareType') THEN
    CREATE TYPE "CoursewareType" AS ENUM ('PDF', 'IMAGE', 'VIDEO', 'DOCUMENT', 'OTHER');
  END IF;
END $$;

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "residentialAddress" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "dateOfBirth" TIMESTAMP(3);
ALTER TABLE "Learner" ADD COLUMN IF NOT EXISTS "gender" TEXT;
ALTER TABLE "Learner" ADD COLUMN IF NOT EXISTS "academicYear" TEXT;
ALTER TABLE "Programme" ADD COLUMN IF NOT EXISTS "duration" TEXT;
ALTER TABLE "Programme" ADD COLUMN IF NOT EXISTS "eligibilityRequirements" TEXT;
ALTER TABLE "Subject" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "Subject" ADD COLUMN IF NOT EXISTS "fee" DECIMAL(10,2);
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "programmeFeeSnapshot" DECIMAL(10,2);
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "registrationFeeSnapshot" DECIMAL(10,2);
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "discountAmountSnapshot" DECIMAL(10,2);
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "totalAmountSnapshot" DECIMAL(10,2);
ALTER TABLE "RegistrationSubject" ADD COLUMN IF NOT EXISTS "subjectNameSnapshot" TEXT;
ALTER TABLE "RegistrationSubject" ADD COLUMN IF NOT EXISTS "unitPriceSnapshot" DECIMAL(10,2);
ALTER TABLE "PaymentProof" ADD COLUMN IF NOT EXISTS "notes" TEXT;

CREATE TABLE IF NOT EXISTS "NextOfKin" (
  "id" TEXT NOT NULL,
  "learnerId" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "relationship" TEXT NOT NULL,
  "contactNumber" TEXT NOT NULL,
  "alternateNumber" TEXT,
  "email" TEXT,
  "residentialAddress" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NextOfKin_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "NextOfKin_learnerId_key" ON "NextOfKin"("learnerId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'NextOfKin_learnerId_fkey'
  ) THEN
    ALTER TABLE "NextOfKin"
      ADD CONSTRAINT "NextOfKin_learnerId_fkey"
      FOREIGN KEY ("learnerId") REFERENCES "Learner"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "Courseware" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "type" "CoursewareType" NOT NULL,
  "storedFilename" TEXT NOT NULL,
  "originalName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSizeBytes" INTEGER NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "programmeId" TEXT NOT NULL,
  "subjectId" TEXT NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Courseware_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Courseware_programmeId_subjectId_isActive_idx"
  ON "Courseware"("programmeId", "subjectId", "isActive");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Courseware_programmeId_fkey') THEN
    ALTER TABLE "Courseware" ADD CONSTRAINT "Courseware_programmeId_fkey"
      FOREIGN KEY ("programmeId") REFERENCES "Programme"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Courseware_subjectId_fkey') THEN
    ALTER TABLE "Courseware" ADD CONSTRAINT "Courseware_subjectId_fkey"
      FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Courseware_uploadedById_fkey') THEN
    ALTER TABLE "Courseware" ADD CONSTRAINT "Courseware_uploadedById_fkey"
      FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
