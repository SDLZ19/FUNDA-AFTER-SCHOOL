DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "User"
    GROUP BY lower(btrim("email"))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot add normalized email uniqueness: duplicate normalized email values exist.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "Registration"
    WHERE "status" NOT IN ('CANCELLED', 'DECLINED')
    GROUP BY "learnerId", "programmeId", coalesce("academicYear", ''), coalesce("intakeName", '')
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot add active registration uniqueness: duplicate learner, programme, and intake registrations exist.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "Payment"
    WHERE "paymentReference" IS NOT NULL
    GROUP BY "paymentReference"
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot add payment reference uniqueness: duplicate payment references exist.';
  END IF;
END $$;

CREATE UNIQUE INDEX "User_normalized_email_key"
  ON "User" (lower(btrim("email")));

CREATE UNIQUE INDEX "Payment_paymentReference_key"
  ON "Payment" ("paymentReference")
  WHERE "paymentReference" IS NOT NULL;

CREATE UNIQUE INDEX "Registration_one_active_learner_programme_intake_key"
  ON "Registration" (
    "learnerId",
    "programmeId",
    coalesce("academicYear", ''),
    coalesce("intakeName", '')
  )
  WHERE "status" NOT IN ('CANCELLED', 'DECLINED');

ALTER TABLE "Subject"
  ADD CONSTRAINT "Subject_fee_nonnegative_check"
  CHECK ("fee" IS NULL OR "fee" >= 0);

ALTER TABLE "Programme"
  ADD CONSTRAINT "Programme_fee_nonnegative_check"
  CHECK ("fee" >= 0),
  ADD CONSTRAINT "Programme_registrationFee_nonnegative_check"
  CHECK ("registrationFee" IS NULL OR "registrationFee" >= 0);

ALTER TABLE "Registration"
  ADD CONSTRAINT "Registration_fee_snapshots_nonnegative_check"
  CHECK (
    ("programmeFeeSnapshot" IS NULL OR "programmeFeeSnapshot" >= 0)
    AND ("registrationFeeSnapshot" IS NULL OR "registrationFeeSnapshot" >= 0)
    AND ("discountAmountSnapshot" IS NULL OR "discountAmountSnapshot" >= 0)
    AND ("totalAmountSnapshot" IS NULL OR "totalAmountSnapshot" >= 0)
    AND ("registrationFeeCents" IS NULL OR "registrationFeeCents" >= 0)
  );

ALTER TABLE "RegistrationSubject"
  ADD CONSTRAINT "RegistrationSubject_unitPriceSnapshot_nonnegative_check"
  CHECK ("unitPriceSnapshot" IS NULL OR "unitPriceSnapshot" >= 0);

ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_amounts_nonnegative_check"
  CHECK (
    "amountDue" >= 0
    AND ("amountClaimed" IS NULL OR "amountClaimed" >= 0)
    AND ("amountCents" IS NULL OR "amountCents" >= 0)
    AND ("amountClaimedCents" IS NULL OR "amountClaimedCents" >= 0)
  );

ALTER TABLE "PaymentProof"
  ADD CONSTRAINT "PaymentProof_amounts_nonnegative_check"
  CHECK (
    "amountClaimed" >= 0
    AND ("amountClaimedCents" IS NULL OR "amountClaimedCents" >= 0)
  ),
  ADD CONSTRAINT "PaymentProof_fileSizeBytes_nonnegative_check"
  CHECK ("fileSizeBytes" >= 0);

ALTER TABLE "ResultsDocument"
  ADD CONSTRAINT "ResultsDocument_fileSizeBytes_nonnegative_check"
  CHECK ("fileSizeBytes" >= 0);

ALTER TABLE "Courseware"
  ADD CONSTRAINT "Courseware_fileSizeBytes_nonnegative_check"
  CHECK ("fileSizeBytes" >= 0);

ALTER TABLE "Learner" DROP CONSTRAINT "Learner_userId_fkey";
ALTER TABLE "Learner"
  ADD CONSTRAINT "Learner_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Registration" DROP CONSTRAINT "Registration_learnerId_fkey";
ALTER TABLE "Registration"
  ADD CONSTRAINT "Registration_learnerId_fkey"
  FOREIGN KEY ("learnerId") REFERENCES "Learner"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Payment" DROP CONSTRAINT "Payment_registrationId_fkey";
ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_registrationId_fkey"
  FOREIGN KEY ("registrationId") REFERENCES "Registration"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaymentProof" DROP CONSTRAINT "PaymentProof_registrationId_fkey";
ALTER TABLE "PaymentProof"
  ADD CONSTRAINT "PaymentProof_registrationId_fkey"
  FOREIGN KEY ("registrationId") REFERENCES "Registration"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaymentProof" DROP CONSTRAINT "PaymentProof_paymentId_fkey";
ALTER TABLE "PaymentProof"
  ADD CONSTRAINT "PaymentProof_paymentId_fkey"
  FOREIGN KEY ("paymentId") REFERENCES "Payment"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION prevent_audit_log_mutation() RETURNS trigger AS $$
BEGIN
  IF pg_trigger_depth() > 1 THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'AuditLog records are append-only.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "AuditLog_append_only"
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
