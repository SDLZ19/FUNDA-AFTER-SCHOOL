DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_enum
    JOIN pg_type ON pg_type.oid = pg_enum.enumtypid
    WHERE pg_type.typname = 'UserRole'
      AND pg_enum.enumlabel = 'CANDIDATE'
  ) THEN
    ALTER TYPE "UserRole" RENAME VALUE 'CANDIDATE' TO 'LEARNER';
  END IF;
END $$;
