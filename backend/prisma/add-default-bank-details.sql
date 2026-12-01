-- Keep the active FUNDA payment account current, or create it if none exists.
UPDATE "BankDetails"
SET
  "bankName" = 'FNB',
  "accountHolder" = 'Funda The After School Programme',
  "accountNumber" = '63028790293',
  "accountType" = 'Current Account',
  "branchCode" = '',
  "paymentReferenceFormat" = 'Use the registration reference shown on your account',
  "additionalInstructions" = 'A non-refundable R1,000 registration fee is required to reserve a space. Please use your registration reference as the payment reference and upload proof of payment after transfer.',
  "updatedAt" = NOW()
WHERE "isActive" = true;

INSERT INTO "BankDetails" (
  id,
  "bankName",
  "accountHolder",
  "accountNumber",
  "accountType",
  "branchCode",
  "paymentReferenceFormat",
  "additionalInstructions",
  "isActive",
  "createdAt",
  "updatedAt"
) SELECT
  gen_random_uuid(),
  'FNB',
  'Funda The After School Programme',
  '63028790293',
  'Current Account',
  '',
  'Use the registration reference shown on your account',
  'A non-refundable R1,000 registration fee is required to reserve a space. Please use your registration reference as the payment reference and upload proof of payment after transfer.',
  true,
  NOW(),
  NOW()
WHERE NOT EXISTS (SELECT 1 FROM "BankDetails" WHERE "isActive" = true);
