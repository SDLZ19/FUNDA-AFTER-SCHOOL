import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';
import { assertTestDatabaseTarget } from '../../src/scripts/testDatabaseGuard';

jest.setTimeout(90_000);

const target = assertTestDatabaseTarget();
const directUrl = process.env.DIRECT_URL;
if (!directUrl) throw new Error('DIRECT_URL is required for database integrity tests.');

const prisma = new PrismaClient({ datasources: { db: { url: directUrl } } });
const rollbackMarker = 'ROLLBACK_DATABASE_INTEGRITY_FIXTURES';

async function expectRejected(
  tx: Prisma.TransactionClient,
  operation: () => Promise<unknown>,
  expectedCode?: string,
): Promise<unknown> {
  await tx.$executeRawUnsafe('SAVEPOINT integrity_constraint_check');
  let caughtError: unknown;
  try {
    await operation();
  } catch (error) {
    caughtError = error;
  }
  await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT integrity_constraint_check');
  await tx.$executeRawUnsafe('RELEASE SAVEPOINT integrity_constraint_check');

  expect(caughtError).toBeDefined();
  if (expectedCode) {
    const prismaCode = typeof caughtError === 'object' && caughtError !== null && 'code' in caughtError
      ? caughtError.code
      : undefined;
    if (prismaCode !== undefined) {
      expect(prismaCode).toBe(expectedCode);
    } else {
      expect(String(caughtError)).toContain(expectedCode);
    }
  }
  return caughtError;
}

describe('PostgreSQL integrity constraints', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it(`enforces financial, registration, and audit constraints on ${target.host}/${target.databaseName}`, async () => {
    try {
      await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { fullName: 'Integrity Test User', email: 'db-integrity-user@example.test' },
        });
        const grade = await tx.grade.create({ data: { name: 'Integrity Test Grade', sortOrder: 8 } });
        const programme = await tx.programme.create({
          data: {
            name: 'Integrity Test Programme',
            type: 'AFTER_SCHOOL',
            fee: new Prisma.Decimal('100.00'),
            academicYear: '2099',
            intakeName: 'Integrity Test Intake',
          },
        });
        const learner = await tx.learner.create({
          data: { userId: user.id, fullName: 'Integrity Test Learner', gradeId: grade.id },
        });
        const registration = await tx.registration.create({
          data: {
            referenceNumber: 'INTEGRITY-TEST-REG-1',
            learnerId: learner.id,
            programmeId: programme.id,
            academicYear: '2099',
            intakeName: 'Integrity Test Intake',
          },
        });
        const payment = await tx.payment.create({
          data: {
            registrationId: registration.id,
            amountDue: new Prisma.Decimal('25.00'),
            paymentReference: 'INTEGRITY-TEST-PAYMENT-1',
          },
        });
        const auditLog = await tx.auditLog.create({
          data: {
            performedById: user.id,
            action: 'INTEGRITY_TEST',
            entityType: 'Payment',
            entityId: payment.id,
          },
        });

        await expectRejected(
          tx,
          () => tx.user.create({
            data: { fullName: 'Duplicate User', email: ' DB-INTEGRITY-USER@EXAMPLE.TEST ' },
          }),
          'P2002',
        );
        await expectRejected(
          tx,
          () => tx.payment.create({
            data: {
              registrationId: registration.id,
              amountDue: new Prisma.Decimal('1.00'),
              paymentReference: payment.paymentReference!,
            },
          }),
          'P2002',
        );
        await expectRejected(
          tx,
          () => tx.registration.create({
            data: {
              referenceNumber: 'INTEGRITY-TEST-REG-2',
              learnerId: learner.id,
              programmeId: programme.id,
              academicYear: '2099',
              intakeName: 'Integrity Test Intake',
            },
          }),
          'P2002',
        );
        await expectRejected(
          tx,
          () => tx.payment.create({
            data: {
              registrationId: registration.id,
              amountDue: new Prisma.Decimal('-1.00'),
            },
          }),
          '23514',
        );
        await expectRejected(
          tx,
          () => tx.user.delete({ where: { id: user.id } }),
          '23001',
        );

        const updateError = await expectRejected(
          tx,
          () => tx.auditLog.update({
            where: { id: auditLog.id },
            data: { action: 'MUTATED' },
          }),
        );
        expect(String(updateError)).toContain('append-only');
        const deleteError = await expectRejected(
          tx,
          () => tx.auditLog.delete({ where: { id: auditLog.id } }),
        );
        expect(String(deleteError)).toContain('append-only');

        throw new Error(rollbackMarker);
      }, { maxWait: 10_000, timeout: 60_000 });
    } catch (error) {
      if (!(error instanceof Error) || error.message !== rollbackMarker) throw error;
    }

    await expect(
      prisma.user.findUnique({ where: { email: 'db-integrity-user@example.test' } }),
    ).resolves.toBeNull();
  });
});
